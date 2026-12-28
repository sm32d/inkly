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

Open `http://localhost:5173/?sample=pdf` or `?sample=image` to start with a built-in sample. Add `-light` (for example `?sample=pdf-light`) or `?theme=light` to force the light theme. `-black` and `?theme=black` force pure black.

## Checks

```powershell
npm test            # unit tests (Vitest): mark rotation and the PDF annotation round-trip
npm run build       # type-check (tsc --noEmit) and production bundle into dist/
```

`npm test` runs the Vitest unit tests; CI runs them and the same build. `npm run dev` and `npm run build` first copy the text-recognition engine (Tesseract worker, WebAssembly core and English data, about 7 MB) from `node_modules` into `public/ocr` with `scripts/copy-ocr.mjs`. That folder is git-ignored, and the files ship inside the installer, so recognition never touches the network.

## Publishing the website

Open [Actions → Deploy website](https://github.com/sm32d/inkly/actions/workflows/deploy-site.yml), select **Run workflow**, leave **main** selected and run it. The workflow advances `site-production` to the main commit selected at dispatch. It refuses divergent history and skips an unchanged commit. Reserve this branch for the workflow. A direct push to it also publishes.

Vercel's `inkly-site` project builds `site/` from `site-production`. Check the [production deployment](https://vercel.com/sm32ds-projects/inkly-site/deployments) after the branch update. Retry failed builds there. Pushes to main still run CI, while `site/vercel.json` disables Vercel builds for main. Other branches retain previews.

## Explorer commands

Build x64 with the Visual Studio C++ tools and Windows SDK. Cargo builds `InklyExplorer.dll` next to the executable. Package both from the same build. The Store script stages both files and MakeAppx validates the manifest. NSIS uses `src-tauri/installer/hooks.nsh` for registration and cleanup.

Before release, use clean Windows test accounts for each installer. Check [the Explorer workflows](USER_GUIDE.md#combining-pdfs-and-photos) with a single image, then 2, 20 and 200 mixed files including long Unicode names. Repeat with Inkly open. Verify one job in Explorer order, record the menu location, then check hiding, restoring, upgrading and uninstalling. Confirm default apps remain unchanged. A successful package build alone does not verify Explorer activation.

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

The Rust package is named `inkly`. For local builds, version numbers live in three places: `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`. Tagged CI releases override all three (and `src-tauri/Cargo.lock`) from the git tag automatically.

## Microsoft Store package

The Store takes an MSIX, which Microsoft signs itself, so it is uploaded unsigned. Tauri only makes NSIS and MSI installers, so `scripts/build-msix.ps1` wraps the compiled `inkly.exe` in an MSIX using `src-tauri/msix/AppxManifest.xml.template`. It needs the Windows SDK (`makeappx.exe`), which comes with the Visual Studio C++ Build Tools.

```powershell
.\scripts\build-msix.ps1              # builds src-tauri\target\msix\Inkly_<version>.0_x64.msix
.\scripts\build-msix.ps1 -SelfSign    # also signs a throwaway copy with a test certificate
```

The package icons (transparent, in every size Windows asks for) live in `src-tauri/msix/Assets` and are indexed into `resources.pri` by the script. They are rendered from `app-icon.svg` by `scripts/make-msix-assets.ps1`; rerun that only when the artwork changes. The script's defaults are Inkly's Partner Center identity (package name, publisher ID, display name "Inkly PDF"). The Store version is the app version plus a `.0` revision, and must go up on every submission. To test-install the self-signed copy, trust its `.cer` in an elevated PowerShell as the script prints, then `Add-AppxPackage` it, and remove it afterwards with `Get-AppxPackage *Inkly* | Remove-AppxPackage`. Never upload the self-signed copy. Copy for the Store listing is in [STORE_LISTING.md](STORE_LISTING.md).

## Releasing

Pushing a tag such as `v0.1.0` runs `.github/workflows/release.yml`, which builds the installer on a Windows runner, writes its SHA-256, and attaches both to a GitHub release. The installer is not code-signed (see the [signing policy](CODE_SIGNING_POLICY.md)). The same run also builds the Microsoft Store package and keeps it as a workflow artifact.

Before tagging:

1. Run `npm test` and `npm run build` and, ideally, `npx tauri build`, then install the result and open a PDF and an image.
2. Update the screenshots in `site/assets/img` if the interface changed.
3. Run `npm run site:help` so the website's Help and FAQ page matches the guide, and commit the result.

Tagged releases take the app version from the tag (`vX.Y.Z`) inside the GitHub Actions runner; see [RELEASING.md](RELEASING.md).

## Regenerating the icon

The source artwork is `app-icon.svg`. To rebuild every icon size:

```powershell
npx tauri icon app-icon.svg
```
