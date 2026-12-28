fn main() {
    println!("cargo:rerun-if-changed=installer/explorer.cpp");
    println!("cargo:rerun-if-changed=installer/hooks.nsh");
    let out = std::path::PathBuf::from(std::env::var("OUT_DIR").unwrap());
    let dll = out
        .ancestors()
        .find(|p| p.ends_with("build"))
        .unwrap()
        .parent()
        .unwrap()
        .join("InklyExplorer.dll");
    let compiler = cc::Build::new()
        .cpp(true)
        .cargo_metadata(false)
        .get_compiler();
    let result = compiler
        .to_command()
        .current_dir(&out)
        .args([
            "/nologo",
            "/std:c++17",
            "/utf-8",
            "/EHsc",
            "/LD",
            "/MT",
            "/O2",
        ])
        .arg(
            std::env::current_dir()
                .unwrap()
                .join("installer/explorer.cpp"),
        )
        .args([
            "/link",
            "ole32.lib",
            "shlwapi.lib",
            "uuid.lib",
            "runtimeobject.lib",
        ])
        .arg(format!("/OUT:{}", dll.display()))
        .status()
        .expect("Compile Explorer commands");
    assert!(result.success(), "Explorer commands failed to build");
    tauri_build::build()
}
