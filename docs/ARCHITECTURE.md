# Architecture

Inkly is a TypeScript web app, bundled with Vite, running inside a small Tauri shell. All document work happens in the web layer; Rust provides desktop integration and file access.

```
index.html            static shell: title bar, menu bar, toolbars, sidebar, stage, status bar
src/
  main.ts             start-up only: wires the pieces in ui/ together and listens for state changes
  ui/                 the interface around the document, one file per concern (see below)
  store.ts            app state, event bus, undo and redo
  types.ts            Annot, PageRef, Doc, ImgState
  view.ts             page rendering, overlay canvas, every tool interaction, zoom
  annot.ts            drawing, hit testing, moving, resizing, text layout for marks
  fmtbar.ts           floating text-format bar
forms.ts           fillable PDF fields: read widgets, values, flattened drawing
pdfannots.ts       marks <-> real PDF annotations (write, and restore on open)
  colors.ts           colour picker
  sidebar.ts          thumbnails, contents, marks list, image adjust panel, page drag and drop
  combine.ts          ordered, all-or-nothing input preparation and document assembly
  transfer.ts         copyPages: copy pages between open PDFs (sources, marks, form values); unit-tested
  splitrules.ts      page ranges for Split (by range, every N pages), file names; unit-tested
  serialize.ts        a document to file bytes (new window, recovery copies); marks stay editable
  recoveryrules.ts    which recovery snapshots belong to a dead window; unit-tested
  pdfdoc.ts           PDF open, search, outline, export and merge
  ocr.ts, ocrmath.ts  text recognition for scanned pages (Tesseract.js, loaded on demand) and the word-box maths; unit-tested
  searchmatch.ts      find-in-document helpers (find all, locate the Nth match); matches are painted with the CSS Highlight API; unit-tested
  imgdoc.ts           image open, adjust, crop, export
  native.ts           desktop-only code (window buttons, launch files, Open dialog, recent files, new window, close guard)
  heic.ts             HEIC/HEIF to PNG, loaded on demand
  print.ts            Ctrl+P: pages drawn to canvases; desktop sends JPEGs to Rust, browser uses #print-root + window.print()
  util.ts, icons.ts   DOM helper, dialogs, toasts, save helper, drawn icon set
  sample.ts           built-in sample PDF and image
  style.css           design tokens and all styles
src-tauri/            Rust shell, installer settings and icons
```

### The interface (`src/ui/`)

| File | Owns |
|---|---|
| `popover.ts` | The one-at-a-time popover and the `menu()` builder with keyboard handling, used by the menu bar, toolbar buttons, tab menus and the Sign menu. |
| `menubar.ts` | What each top menu contains. It only composes commands defined elsewhere. |
| `commands.ts` | Commands several places trigger (view mode, rotate, delete the selected mark, select all pages, text recognition), so a menu item, a button and a shortcut share one implementation. |
| `keyboard.ts` | Global shortcuts and the quit guard. |
| `contextmenu.ts` | Inkly's own right-click menus for marks, selected text, the page, thumbnails and the empty state; the browser's menu never shows except in text fields. Which menu to show is decided in `ctxrules.ts` (unit-tested). |
| `toolbar.ts` | Static icons, the Markup toggle, the tool buttons, colour and width pickers. |
| `files.ts` | Open, recent files, drag and drop, sample files, inserting pages. |
| `arrange.ts`, `mergeIO.ts` | Arrange files and pages, snapshot open tabs, fit photos, check sensitive inputs, verify and save a combined PDF. |
| `dragScroll.ts` | Track insertion slots and scroll the merge list and Pages sidebar while dragging. |
| `export.ts` | Saving. `saveItems()` is the single list of save commands, used by both the Export button and the File menu. |
| `split.ts` | Split a PDF into several files: the dialog and writing each part. The range rules are in `splitrules.ts` (unit-tested). |
| `tabs.ts` | Tab strip, closing, page drops onto tabs, tearing a tab into its own window. |
| `search.ts` | The find box and match stepping. |
| `signature.ts` | Draw, type or photograph a signature or initials, the Sign menu, and the date shortcut. |
| `stamp.ts`, `note.ts` | The stamp library menu (`stamps.ts` holds the stamp list and date text) and the sticky note's text dialog. |
| `finder.ts` | Help → Find a feature: lists every menu command and runs the chosen one. The plain-word matching is in `findrules.ts` (unit-tested, local, no network). |
| `dialogs.ts` | Password prompts, shortcuts, About, theme manager. |
| `chrome.ts` | Syncs toolbar state, status bar and window title with the active document. |
| `recovery.ts` | Crash recovery (below). |

Modules never import `main.ts`. Each exposes an `init…` function that `main.ts` calls once, which keeps start-up order in one place and avoids import cycles.

### Crash recovery

While a document has unsaved edits, `recovery.ts` writes it to IndexedDB about 8 seconds after a change, using `serializeDoc` (the same bytes as a saved file, so marks stay editable). Saving or closing the document, or choosing "Quit anyway", deletes the copy. Each window holds a Web Lock named `inkly-window:<id>` for its whole life; the browser releases it if the window dies. At start-up a snapshot whose window no longer holds its lock is an orphan, and Inkly offers to restore or discard it. Other open windows' work is never offered, because their locks are still held. Nothing is sent anywhere.

## Libraries

| Library | Use |
|---|---|
| [PDF.js](https://github.com/mozilla/pdf.js) (`pdfjs-dist`) | Rendering pages, the selectable text layer, search, outline. |
| [pdf-lib](https://github.com/Hopding/pdf-lib), as the `@cantoo/pdf-lib` fork (installed under the name `pdf-lib`) | Building the exported PDF: copying pages, rotating, merging, embedding mark overlays. The fork reads encrypted files and writes AES-256 ones. |
| [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0) | Text recognition. The worker, WebAssembly core and English data are copied to `public/ocr` by `scripts/copy-ocr.mjs` and loaded from there, never from a CDN. |
| [heic-to](https://github.com/hoppergee/heic-to) (libheif, LGPL-3.0) | Decoding HEIC photos. Loaded only when one is opened (a separate ~3 MB chunk). |
| [windows](https://github.com/microsoft/windows-rs) and [image](https://github.com/image-rs/image) (Rust) | The Print dialog and GDI printing; JPEG decoding of the pages sent to the printer. |
| [cc](https://github.com/rust-lang/cc-rs) (build only) | Locate the Windows compiler for the Explorer DLL. |
| [Tauri 2](https://tauri.app) | Native window, installer, file associations. |

There is no UI framework. The DOM is built with a small `h()` helper in `util.ts`.

## Data model

A `Doc` is one open file (one tab). It holds the source files (`srcs`), an ordered list of `PageRef`s, view settings and undo history.

- A **`PageRef`** points at a page in a source (`src`, `num`) and carries its own rotation and its marks (`annots`). Reordering or deleting pages only changes this list; source bytes are never modified until export. Merging adds another source and refs into it.
- An **`Annot`** is one mark: highlight, underline, strikethrough, text, rectangle, ellipse, line, arrow, pen stroke, signature, sticky note or stamp. **Geometry is stored as fractions (0 to 1) of the page as displayed**, and stroke width and font size are fractions of page width. That makes marks independent of zoom, device pixel ratio and the page's size in points.
- **Rotation** remaps every mark on the page (`rotateCW` in `annot.ts`), so marks stay attached to the content.
- **Image documents** reuse the same model: one `PageRef` whose "page" is the bitmap. Brightness, contrast and saturation live in `ImgState`. Cropping bakes a new bitmap and remaps the marks.
- **Text marks** carry their formatting (`font`, `bold`, `italic`, `ul`, `align`). With `wrap: true`, `w` is a fixed width the text wraps inside; otherwise `w` is measured from the text.

## State and events

`store.ts` holds one `app` object (open docs, active doc, current tool, colours, selection, text defaults) and a tiny event bus (`emit` and `on`). Views subscribe to events such as `pages`, `annots`, `tool`, `style` and `dirty`.

Every undoable change goes through `edit(doc, fn)`, which snapshots the pages, runs the change, marks the doc dirty and emits an event. Undo and redo restore those snapshots.

## Rendering

`view.ts` creates one `PageView` per page. Each has three layers stacked in a `.pagewrap`: the page canvas (PDF.js output, or the image), the PDF.js text layer (selection and search), and an overlay canvas where marks are drawn by `drawAnnots`. Pages render lazily when they scroll near the viewport (an `IntersectionObserver`) and free their canvases when they leave it.

Form fields come from pdf.js widget annotations and are drawn as real inputs in a layer above the page (PageView.buildForms). Typed values live in Doc.form (keyed by source index and field name) and are written into the PDF's own fields by pdf-lib on export; they are flattened if pages were merged, reordered or dropped.

Text editing uses a real `<textarea>` placed over the page, styled to match the mark; the format bar is a floating element in the same page wrapper. Committing an edit measures the text (`measureText`) and stores the box size.

## Export

`pdfdoc.ts` builds the output with pdf-lib:

1. Copy each `PageRef`'s source page into a new document, in order, applying rotation.
2. For pages with marks, draw them (`drawAnnots`) onto an offscreen canvas at 3 pixels per point, **un-rotated back to the page's native orientation**, and embed it as a PNG overlay on top of the page.

The result keeps the original page content as vector data. Marks are written by pdfannots.ts as real annotations (Highlight, Underline, StrikeOut, Square, Circle, Line, Ink, FreeText, Text for notes, Stamp) with appearance streams, each tagged with an /InklyMark entry holding the original mark; opening a file strips the tagged annotations (pdf.js would draw them twice) and restores them as editable marks, unless another app moved or edited them. "Locked in" export rasterises marks onto the page instead. Files are saved without object streams so the tag stays findable. A "smaller copy" instead rasterises whole pages to JPEG and is refused when it would not be smaller. A PDF opened with a password remembers it on its `Src` (`password`), so export can read it and then re-encrypt the output with the same password (AES-256, random owner password); "Save with a password…" sets a new one and "Save without the password" clears it. Marks inside a protected file can't be found on reopening, so they stay part of the page.

A **redaction** (`Annot` type `redact`) is drawn see-through in the editing view (`drawAnnots` with `preview`) and solid black everywhere else. On export, `exportPdf` replaces any page that has one with a picture of the page (`addBurnedPage`: rendered at about 200 dpi with all its marks and form values burned in), so no text or object survives under the box. Callers that only move the document (`serializeDoc`, for a new window or a recovery copy) pass `keepRedactions` so the boxes stay editable; they are then written as black Square annotations and restored on open.

Recognised text (`PageRef.ocr`) is stored as word boxes in fractions of the unrotated page. In the viewer the words become invisible spans in pdf.js's text layer (which pdf.js already turns with the page), so selection and search work; on export they are drawn as fully transparent Helvetica text under the marks.

`imgdoc.ts` exports images through a canvas (PNG, JPEG or WebP), and can wrap the result in a one-page PDF.

## Desktop shell

`src-tauri/` is a Tauri 2 app with the following additions.

- **Explorer**: `installer/explorer.cpp` implements a named Inkly menu with the executable icon. Its IEnumExplorerCommand lists the quick action and the arrange action. A single PDF only offers arrangement. MSIX registers a surrogate COM class and NSIS registers a per-user shell verb. The handler launches one process with the ordered paths in a private environment block. `combine.rs` validates the job and publishes verified temporary files with a no-replace move. See [packaging](BUILDING.md#explorer-commands).

- **Window**: no native frame (`decorations: false`). The web layer draws the title bar, tabs and caption buttons (`native.ts`) and marks the bar `data-tauri-drag-region`. `dragDropEnabled` is off so the page receives file drops itself.
- **Commands** (`src-tauri/src/lib.rs`): `launch_paths` returns files passed on the command line (file associations and "Open with"), and `read_path` returns a file's bytes. The web layer calls them once at start-up.
- **Windows and recents**: `new_window` starts another Inkly process, optionally on a file. `write_temp` writes bytes to `%TEMP%\inkly-handoff\<stamp>\<name>` (file name reduced to a plain name; folders older than a day are removed) so a tab can be handed to a new window as an exported file. The Open dialog comes from `tauri-plugin-dialog` (`dialog:allow-open`); the paths it returns feed the recent list in localStorage.
- **Printing** (`src-tauri/src/print.rs`): WebView2's print preview hangs in this app, so the desktop build doesn't use `window.print()`. `print_begin` shows the Windows Print dialog (`PrintDlgExW`) and starts a GDI document, returning the page numbers the user chose; the web layer then draws each page at 216 dpi, JPEG-encodes it and calls `print_page`, which fits it on the sheet with `StretchDIBits` (flipping the printer's orientation per page); `print_end` finishes or aborts. These commands are synchronous so they run on the main thread that owns the device context. The browser build still uses `window.print()`.
- **Close guard**: `native.ts` listens for the window's close request, shows an "unsaved changes" dialog if any tab is dirty, and calls `destroy()` once confirmed. Permissions are listed in `src-tauri/capabilities/default.json`.

When the same code runs in a plain browser, `isTauri` is false and all of this is skipped.

## Design system

Colours, type and spacing are CSS custom properties at the top of `style.css`, with light and dark sets. The rules behind them, such as using green only for the active layer, are in [DESIGN.md](../DESIGN.md).

## Debug hook

`window.__inkly` exposes `app`, `openFiles`, `edit`, `emit`, `setTool`, `setMarkup` and `measureText`. It exists for demos, screenshots and tests; the images in `docs/images` were captured by driving it.
