<p align="center">
  <img src="app-icon.svg" width="96" alt="Inkly logo">
</p>

<h1 align="center">Inkly</h1>

<p align="center">
  A fast, private PDF and image viewer-editor for Windows.<br>
  Read, mark up, sign, reorder and convert, with no account and no network.
</p>

<p align="center">
  <img src="docs/images/hero-light.png" alt="Inkly showing a lease with a highlight, a boxed amount, a blue text note and a signature" width="900">
</p>

Inkly brings the everyday jobs people do in Apple Preview to Windows 11: sign a form, fix page order, merge two PDFs, crop an image, export a smaller file. It opens instantly, works offline and keeps every file on your PC.

## Features

**Read PDFs**
- Continuous or one-page view, zoom, fit to width, thumbnails, table of contents and text search.
- Password-protected PDFs, and several files open at once in tabs.
- **Scanned pages:** recognise the text (OCR, English) so you can search, select and copy it. The text is saved into the PDF too. It runs on your PC.
- Works with the keyboard and screen readers: menus, tabs and the page strip all have arrow-key navigation, pages are named, and Windows High Contrast is respected.

**Mark up and sign**
- Highlight and underline selected text, add text boxes, rectangles, ellipses and freehand drawing.
- Text boxes have fonts, size, bold, italic, underline, alignment and a full colour picker. Drag a box's corner to wrap the text.
- Sign by drawing with a mouse, trackpad or pen, or from a photo of your signature. Signatures are saved on this device only.
- Move, resize, recolour and delete any mark, with undo and redo.
- **Redact:** draw black boxes over private details. Saving turns those pages into pictures, so the text underneath is really gone, not just covered.

**Fill forms**
- PDFs with real form fields (text boxes, check boxes, radio buttons, drop-downs) are filled in place: click a field and type. Values are written into the saved PDF's own fields, so other apps and portals can read them.
- For a PDF with no fields, the **Type on page** tool places text wherever you click.

**Edit pages**
- Drag thumbnails to reorder. Rotate, delete, insert pages from another PDF (merge), or export just the pages you select.

**Edit images**
- Open PNG, JPG, WebP, GIF, BMP and AVIF. Adjust brightness, contrast and saturation, crop, rotate, resize, convert format, or save as PDF. The same markup tools work on images.

**Windows 11 feel**
- Light and dark themes, a menu bar with every command, keyboard shortcuts, drag and drop, and "Open with" for PDFs and images.

## Screenshots

| | |
|---|---|
| ![Text formatting](docs/images/text-formatting.png) **Text formatting** | ![Colour picker](docs/images/colour-picker.png) **Colour picker** |
| ![Signatures](docs/images/signatures.png) **Signatures** | ![Page editing](docs/images/page-editing.png) **Page editing** |
| ![Image editing](docs/images/image-editing.png) **Image editing** | ![Menu bar](docs/images/menu-tools.png) **Menu bar** |
| ![Dark theme](docs/images/hero-dark.png) **Dark theme** | ![Welcome screen](docs/images/welcome-light.png) **Welcome screen** |

## Install

**Recommended: [get Inkly PDF from the Microsoft Store](https://apps.microsoft.com/detail/9N64KWSGZW3T).** Microsoft signs Store apps, so there is no publisher warning, and the Store keeps it up to date.

**Or use the installer.** Download `Inkly_<version>_x64-setup.exe` from the Releases page and run it. It installs for the current user and does not need administrator rights. Windows 11 is the target; the installer adds the WebView2 runtime if your PC lacks it.

**Windows may warn that the publisher is unknown.** The installer is not code-signed (see [Code signing](#code-signing)). If SmartScreen appears, choose *More info*, then *Run anyway*. To check your download, compare its SHA-256 with the one listed on the release:

```powershell
Get-FileHash .\Inkly_0.1.0_x64-setup.exe -Algorithm SHA256
```

## Privacy

Inkly does not use the network. Files are opened and saved on your PC, nothing is uploaded, and there is no telemetry or account. Saved signatures, recent colours and your theme choice live in the app's local storage on this device.

## Build from source

You need Node.js 20 or newer. For the desktop app you also need Rust and the Visual Studio C++ Build Tools. Full steps are in [docs/BUILDING.md](docs/BUILDING.md).

```powershell
npm install
npm run dev          # web version at http://localhost:5173
npx tauri dev        # desktop window with hot reload
npx tauri build      # installer in src-tauri\target\release\bundle\nsis\
```

## Documentation

- [User guide](docs/USER_GUIDE.md) (also on the website as [Help and FAQ](https://inkly.sume.uk/help/)): every feature and shortcut.
- [Architecture](docs/ARCHITECTURE.md): how the code is organised and how marks are stored and exported.
- [Building and releasing](docs/BUILDING.md): toolchain, packaging, installer options.
- [Code signing policy](docs/CODE_SIGNING_POLICY.md)
- [Contributing](CONTRIBUTING.md)
- [Product notes](PRODUCT.md) and [design system](DESIGN.md)

## Known limits

- A few unusual HEIC encodings (some HDR and multi-image files) may not convert. Export those as JPG first.
- If you merge, reorder or drop pages, the form fields in the saved file are flattened into plain page content so they stay correct. With the page list unchanged, they stay fillable.
- Signature fields and push buttons in a form are not filled by Inkly.
- Marks are saved as real PDF annotations (highlights, underlines, shapes, pen strokes, text, signatures), so other PDF apps show them and can edit them, and Inkly gets them back as editable marks when you open the saved file. Another app may restyle a mark it edited, and a mark it moved or changed is shown but is no longer editable in Inkly. "Save with marks locked in" burns them into the page instead.
- Saves are copies named `-edited`; the original is never overwritten.

## Code signing

The installer on the Releases page is not code-signed. The SignPath Foundation's free programme asks for more public adoption than Inkly has yet, so we may reapply later. The [Microsoft Store version ("Inkly PDF")](https://apps.microsoft.com/detail/9N64KWSGZW3T) is signed by Microsoft, so it has no publisher warning. See the [code signing policy](docs/CODE_SIGNING_POLICY.md).

## Third-party software

Inkly is built on [PDF.js](https://github.com/mozilla/pdf.js) (Apache-2.0) for rendering, [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT, in the [@cantoo fork](https://github.com/cantoo-scribe/pdf-lib) that adds AES-256 encryption) for saving and merging, [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0, with its English language data) for text recognition, [heic-to](https://github.com/hoppergee/heic-to) (LGPL-3.0, bundling libheif) for opening HEIC photos, and [Tauri](https://tauri.app) (MIT or Apache-2.0) for the desktop shell. It uses the fonts already installed on Windows and bundles none.

## Name

"Inkly" was chosen after a web search found no live software trademark and no PDF app with the same name. That was not a legal search.

## Licence

Inkly is free software under the [GNU General Public License v3.0](LICENSE). Copyright © 2026 SuMe, [sume.uk](https://sume.uk).
