use std::path::Path;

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
    .invoke_handler(tauri::generate_handler![launch_paths, read_path, open_url])
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
