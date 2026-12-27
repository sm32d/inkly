use std::{
    env,
    fs::{self, OpenOptions},
    io::{self, Write},
    path::{Path, PathBuf},
};

#[tauri::command]
pub fn explorer_menu_settings() -> Result<(), String> {
    std::process::Command::new("explorer.exe")
        .arg("ms-settings:personalization-contextmenu")
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn explorer_actions(enabled: Option<bool>) -> Result<bool, String> {
    let dir = PathBuf::from(env::var_os("LOCALAPPDATA").ok_or("Missing local data directory")?)
        .join("app.inkly.desktop");
    let flag = dir.join("hide-explorer-actions");
    match enabled {
        Some(false) => {
            fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
            if !flag.exists() {
                OpenOptions::new()
                    .write(true)
                    .create_new(true)
                    .open(&flag)
                    .map_err(|e| e.to_string())?;
            }
        }
        Some(true) if flag.is_file() => fs::remove_file(&flag).map_err(|e| e.to_string())?,
        _ => {}
    }
    Ok(!flag.exists())
}

#[tauri::command]
pub fn explorer_job() -> Result<Option<(String, Vec<String>)>, String> {
    let action = match env::args().nth(1).as_deref() {
        Some("--inkly-arrange") => "arrange",
        Some("--inkly-combine") => "combine",
        _ => return Ok(None),
    };
    let n: usize = env::var("INKLY_INPUT_COUNT")
        .ok()
        .and_then(|s| s.parse().ok())
        .filter(|n| (1..=10000).contains(n))
        .ok_or("Invalid selection size.")?;
    let mut paths = Vec::new();
    for i in 0..n {
        let path = env::var(format!("INKLY_INPUT_{i}")).map_err(|_| "Incomplete selection.")?;
        if !Path::new(&path).is_absolute() || !Path::new(&path).is_file() {
            return Err(format!("Cannot read {path}"));
        }
        paths.push(path);
    }
    Ok(Some((action.into(), paths)))
}

// MoveFileW on the same volume never replaces an existing file.
fn publish(source: &Path, dest: &Path) -> io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn MoveFileW(from: *const u16, to: *const u16) -> i32;
    }
    let wide = |p: &Path| p.as_os_str().encode_wide().chain([0]).collect::<Vec<_>>();
    if unsafe { MoveFileW(wide(source).as_ptr(), wide(dest).as_ptr()) } == 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}

fn write_copy(dir: &Path, stem: &str, bytes: &[u8]) -> io::Result<PathBuf> {
    let dir = dir.canonicalize()?;
    let tmp = dir.join(format!(
        ".inkly-{}-{}.tmp",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos()
    ));
    let mut file = OpenOptions::new().write(true).create_new(true).open(&tmp)?;
    let result = (|| {
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        if fs::read(&tmp)? != bytes {
            return Err(io::Error::other("Could not verify the saved copy."));
        }
        for i in 1..=10000 {
            let name = if i == 1 {
                format!("{stem}.pdf")
            } else {
                format!("{stem} ({i}).pdf")
            };
            let dest = dir.join(name);
            match publish(&tmp, &dest) {
                Ok(()) => return Ok(dest),
                Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
                Err(e) => return Err(e),
            }
        }
        Err(io::Error::other("Choose another output folder."))
    })();
    if result.is_err() {
        let _ = fs::remove_file(tmp);
    }
    result
}

#[tauri::command]
pub fn save_combined(request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Missing PDF".into());
    };
    if !bytes.starts_with(b"%PDF-") {
        return Err("Invalid PDF".into());
    }
    let header = |key: &str| {
        request
            .headers()
            .get(key)
            .and_then(|v| v.to_str().ok())
            .map(super::urlencoding_decode)
            .unwrap_or_default()
    };
    let dir = header("x-folder");
    let name = header("x-stem");
    if !Path::new(&dir).is_absolute() || name.is_empty() || name.contains(['/', '\\', ':', '\0']) {
        return Err("Invalid destination".into());
    }
    write_copy(Path::new(&dir), &name, bytes)
        .map(|p| {
            let path = p.to_string_lossy();
            if let Some(unc) = path.strip_prefix(r"\\?\UNC\") {
                format!(r"\\{unc}")
            } else {
                path.trim_start_matches(r"\\?\").to_owned()
            }
        })
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn reveal_combined(path: String) -> Result<(), String> {
    if !Path::new(&path).is_absolute() || !Path::new(&path).is_file() || !path.ends_with(".pdf") {
        return Err("Missing PDF".into());
    }
    std::process::Command::new("explorer.exe")
        .arg(format!("/select,{path}"))
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[test]
fn preserves_existing_output() {
    let dir = env::temp_dir().join(format!("inkly-test-{}", std::process::id()));
    fs::create_dir(&dir).unwrap();
    let a = write_copy(&dir, "Résumé", b"first").unwrap();
    let b = write_copy(&dir, "Résumé", b"second").unwrap();
    assert!(b.ends_with("Résumé (2).pdf"));
    assert_eq!(fs::read(&a).unwrap(), b"first");
    assert_eq!(fs::read(&b).unwrap(), b"second");
    fs::remove_file(a).unwrap();
    fs::remove_file(b).unwrap();
    fs::remove_dir(dir).unwrap();
}
