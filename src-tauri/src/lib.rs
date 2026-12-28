use std::path::Path;

mod print;
mod combine;

/// Show the Windows Print dialog and start a job. Returns the pages to print, or null if cancelled.
/// Sync on purpose: it must run on the main thread, which owns the window and the dialog.
#[tauri::command]
fn print_begin(window: tauri::WebviewWindow, title: String, pages: u32) -> Result<Option<print::Plan>, String> {
  let hwnd = window.hwnd().map_err(|e| e.to_string())?;
  print::begin(hwnd, &title, pages)
}

/// Print one page; the body is the page as JPEG bytes.
#[tauri::command]
fn print_page(request: tauri::ipc::Request<'_>) -> Result<(), String> {
  let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
    return Err("No page image was sent.".into());
  };
  print::page(bytes)
}

#[tauri::command]
fn print_end(abort: bool) {
  print::end(abort);
}

/// Files passed on the command line (file associations, "Open with", drag onto the exe).
#[tauri::command]
fn launch_paths() -> Vec<String> {
  std::env::args()
    .skip(1)
    .filter(|a| !a.starts_with('-') && Path::new(a).is_file())
    .collect()
}

#[tauri::command]
fn read_path(path: String) -> Result<tauri::ipc::Response, String> {
  std::fs::read(&path)
    .map(tauri::ipc::Response::new)
    .map_err(|e| e.to_string())
}

/// Start another Inkly window (a new process), optionally opening one file in it.
#[tauri::command]
fn new_window(path: Option<String>) -> Result<(), String> {
  let exe = std::env::current_exe().map_err(|e| e.to_string())?;
  let mut cmd = std::process::Command::new(exe);
  if let Some(p) = path {
    if !Path::new(&p).is_file() {
      return Err("That file no longer exists.".into());
    }
    cmd.arg(p);
  }
  cmd.spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// Save bytes under the temp folder so a new window can open them. The file name comes from the
/// `x-name` header and is reduced to a plain name; returns the full path written.
#[tauri::command]
fn write_temp(request: tauri::ipc::Request<'_>) -> Result<String, String> {
  let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
    return Err("No file data was sent.".into());
  };
  let raw = request
    .headers()
    .get("x-name")
    .and_then(|v| v.to_str().ok())
    .map(|s| s.to_string())
    .unwrap_or_default();
  let raw = urlencoding_decode(&raw);
  let name: String = Path::new(&raw)
    .file_name()
    .map(|n| n.to_string_lossy().to_string())
    .unwrap_or_else(|| "document".into())
    .chars()
    .map(|c| if "<>:\"/\\|?*".contains(c) || c.is_control() { '_' } else { c })
    .collect();
  let root = std::env::temp_dir().join("inkly-handoff");
  // Tidy hand-off folders left over from earlier windows (older than a day).
  if let Ok(rd) = std::fs::read_dir(&root) {
    for e in rd.flatten() {
      let old = e
        .metadata()
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.elapsed().ok())
        .is_some_and(|d| d.as_secs() > 86_400);
      if old {
        let _ = std::fs::remove_dir_all(e.path());
      }
    }
  }
  let stamp = std::time::SystemTime::now()
    .duration_since(std::time::UNIX_EPOCH)
    .map(|d| d.as_millis())
    .unwrap_or(0);
  let dir = root.join(stamp.to_string());
  std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
  let file = dir.join(name);
  std::fs::write(&file, bytes).map_err(|e| e.to_string())?;
  Ok(file.to_string_lossy().to_string())
}

/// Minimal percent-decoder for the file name header.
fn urlencoding_decode(s: &str) -> String {
  let b = s.as_bytes();
  let mut out = Vec::with_capacity(b.len());
  let mut i = 0;
  while i < b.len() {
    if b[i] == b'%' && i + 2 < b.len() {
      let hex = |c: u8| (c as char).to_digit(16);
      if let (Some(hi), Some(lo)) = (hex(b[i + 1]), hex(b[i + 2])) {
        out.push((hi * 16 + lo) as u8);
        i += 3;
        continue;
      }
    }
    out.push(b[i]);
    i += 1;
  }
  String::from_utf8_lossy(&out).to_string()
}

/// Open one of Inkly's own web pages in the default browser. Anything else is refused.
#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
  const ALLOWED: [&str; 3] = [
    "https://inkly.sume.uk",
    "https://sume.uk",
    "https://github.com/sm32d/inkly",
  ];
  let ok = ALLOWED.iter().any(|p| url == *p || url.starts_with(&format!("{p}/")))
    && url.chars().all(|c| c.is_ascii_graphic());
  if !ok {
    return Err("That address can't be opened from Inkly.".into());
  }
  std::process::Command::new("rundll32")
    .args(["url.dll,FileProtocolHandler", &url])
    .spawn()
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    .invoke_handler(tauri::generate_handler![combine::explorer_menu_settings, combine::explorer_actions, combine::explorer_job, combine::save_combined, combine::reveal_combined, launch_paths, read_path, open_url, new_window, write_temp, print_begin, print_page, print_end])
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
