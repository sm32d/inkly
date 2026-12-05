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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .invoke_handler(tauri::generate_handler![launch_paths, read_path])
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
