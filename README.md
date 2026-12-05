# Inkly

A fast, private PDF and image viewer-editor for Windows, built around Apple Preview's workflow with a Windows 11 look.

Status: the full interface runs as a web app today. The Windows desktop wrapper (Tauri) still needs Rust installed, see below.

## Run it

```powershell
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check and production build into dist/
```

Open `http://localhost:5173/?sample=pdf` or `?sample=image` to start with a built-in sample.

## What works

- **PDFs:** continuous or single-page view, zoom, page thumbnails, contents list, text search, password-protected files, multiple files in tabs.
- **Markup:** highlight and underline selected text, text boxes, rectangles and ellipses, freehand drawing, saved signatures (stored on this device), form-style text placement. Select, move, resize, delete, undo and redo.
- **Page editing:** drag thumbnails to reorder, rotate and delete pages, insert pages from another PDF (merge), export selected pages.
- **Export:** original pages are kept as vector content with marks flattened on top. A "smaller copy" option rasterises pages and only helps scanned or image-heavy PDFs.
- **Images:** PNG, JPG, WebP, GIF, BMP, AVIF. Brightness, contrast, saturation, crop, rotate, resize, convert to PNG/JPEG/WebP, save as PDF, and the same markup tools.

## Known limits

- HEIC images are not supported in the browser build.
- "Fill form" places typed text on the page. It does not edit PDF form fields.
- Marks are flattened as an image layer on export, so they are not editable in other PDF apps.
- Files are saved as copies (`-edited`), not over the original.

## Next: the Windows app (Tauri)

Tauri needs two things this machine does not have yet:

1. **Rust:** install from https://rustup.rs (choose the default MSVC toolchain).
2. **Visual Studio Build Tools** with the "Desktop development with C++" workload.
   WebView2 is already present on Windows 11.

Then:

```powershell
npm install -D @tauri-apps/cli@^2
npx tauri init     # app name: Inkly, dev URL: http://localhost:5173, dist: ../dist
npx tauri icon path\to\logo.png
npx tauri dev
```

After that, wire file associations (PDF and images), "Open with" arguments, native save dialogs and the Windows share sheet.

## Design

Product facts live in `PRODUCT.md`. The visual direction is "Security Paper": pages sit on a faint line tint like security printing, the shell stays standard Windows 11, and green marks only your active layer (selection, signature, markup). The design contract is in `.impeccable/surfaces/main-window.md`.

## Name

"Inkly" was picked after a web check found no live software trademark and no same-name PDF app. That check was not a legal search: confirm it in the USPTO database, the Microsoft Store and GitHub, and with a trademark attorney before launch.
