# Building and releasing

## Requirements

| For | You need |
|---|---|
| The web version | Node.js 20 or newer and npm. |
| The desktop app | The above, plus **Rust** (MSVC toolchain) and the **Visual Studio C++ Build Tools**. WebView2 ships with Windows 11. |

### Installing the toolchain on Windows

1. **C++ Build Tools.** Download *Build Tools for Visual Studio 2022* from <https://visualstudio.microsoft.com/downloads/> (under "Tools for Visual Studio"), run it, and tick **Desktop development with C++**. This is a few GB.
2. **Rust.** Install from <https://rustup.rs>, or with Scoop:
   ```powershell
   scoop install rustup-msvc
   rustup default stable-x86_64-pc-windows-msvc
   ```
3. Open a **new** terminal so `cargo` is on the PATH, then check:
   ```powershell
   cargo --version
   rustc --version
   ```

## Running

```powershell
npm install

npm run dev         # web version with hot reload, http://localhost:5173
npx tauri dev       # desktop window with hot reload (starts the dev server for you)
```

Open `http://localhost:5173/?sample=pdf` or `?sample=image` to start with a built-in sample. Add `-light` (for example `?sample=pdf-light`) or `?theme=light` to force the light theme.

## Checks

```powershell
npm run build       # type-check (tsc --noEmit) and production bundle into dist/
```

There is no separate test runner yet. CI runs the same build.

## Building the installer

```powershell
npx tauri build
```

The first build compiles all the Rust dependencies and takes several minutes; later builds take about a minute. The output is:

```
src-tauri\target\release\bundle\nsis\Inkly_<version>_x64-setup.exe
```

To build only the executable, without the installer, use `npx tauri build --no-bundle`. It is written to `src-tauri\target\release\inkly.exe`.

If the build fails with "Access is denied" on `inkly.exe`, an Inkly window is still running. Close it and build again. A second "Access is denied" while writing the installer is usually antivirus scanning the new file; retrying fixes it.

### Installer settings

Everything about the installer is in `src-tauri/tauri.conf.json` under `bundle`:

| Setting | Value |
|---|---|
| Format | NSIS only (`targets`) |
| Install scope | Current user, no administrator rights (`installMode`) |
| Publisher, copyright, homepage | Set in `bundle` |
| License page | `../LICENSE` |
| Wizard artwork | `src-tauri/installer/sidebar.bmp` (164×314) and `header.bmp` (150×57) |
| File associations | PDF, PNG, JPG, JPEG, WebP, GIF, BMP |

The Rust package is named `inkly`. Version numbers live in three places and should be changed together: `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`.

## Releasing

Pushing a tag such as `v0.1.0` runs `.github/workflows/release.yml`, which builds the installer on a Windows runner, writes its SHA-256, and attaches both to a draft GitHub release. If code signing is configured (see the [signing policy](CODE_SIGNING_POLICY.md)), the installer is signed between the build and the upload. Review the draft, then publish it.

Before tagging:

1. Update the version in the three files above.
2. Run `npm run build` and, ideally, `npx tauri build`, then install the result and open a PDF and an image.
3. Update the screenshots in `docs/images` if the interface changed.

## Regenerating the icon

The source artwork is `app-icon.svg`. To rebuild every icon size:

```powershell
npx tauri icon app-icon.svg
```
