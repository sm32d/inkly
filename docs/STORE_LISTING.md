# Microsoft Store listing text (English, US)

Copy each block into the matching field in Partner Center, under the submission's Store listing.

## Description

Inkly is a fast, private PDF and image viewer-editor for Windows. Read, mark up, sign, reorder and convert files without an account and without a network connection. Everything stays on your PC.

Read PDFs with continuous or single-page view, zoom, thumbnails, a table of contents and text search. Open password-protected files, save a copy with a password, and keep several documents open in tabs, or in separate windows.

Mark up and sign: highlight, underline and strike through text, add text boxes, shapes, lines, arrows, sticky notes, stamps such as Approved, Draft and today's date, and freehand drawing. Sign by drawing with a mouse, trackpad or pen, by typing your name, or from a photo of your signature, with saved initials and a one-click date. Redact private details so the covered text is removed from the saved file. Fill in PDF forms in place, and type on pages that have no form fields.

Edit pages: combine PDFs and photos into one PDF straight from File Explorer or inside the app with the Arrange view, drag thumbnails to reorder, rotate or delete pages, copy pages between open PDFs, insert PDFs or images into any PDF, extract only the pages you select, or split a PDF into several files.

Scans and photos: recognise the text on scanned pages (English, done on your PC) so you can search and copy it, and open HEIC photos from your phone. Print through the standard Windows Print dialog.

Built to be used with the keyboard and screen readers, with Windows High Contrast support. Press Ctrl+K and describe what you want to do, and Inkly finds the command. Right-click any mark, selected text, page, thumbnail or tab for quick actions.

Edit images: open PNG, JPG, WebP, GIF, BMP and AVIF files, adjust brightness, contrast and saturation, crop, rotate, resize, convert formats, or save an image as a PDF.

Inkly has no ads, no tracking and no telemetry. It is free and open source under the GNU GPL v3.

## Product features (one per line)

- Read PDFs with zoom, thumbnails, outline and text search
- Redact private details so the text underneath is truly removed
- Highlight, underline, strike through, add text, shapes, lines, arrows, sticky notes, stamps and freehand drawing
- Sign by drawing, typing your name or a photo; saved initials and today's date
- Find any feature by describing it in plain words
- Fill in real PDF form fields in place
- Combine PDFs and photos from File Explorer or in the Arrange view
- Reorder, rotate, delete, insert, split and extract pages, or copy pages between open PDFs
- Right-click menus for marks, selected text, pages, thumbnails and tabs
- Recognise text in scanned pages (OCR) to search and copy it
- Save copies protected with an AES-256 password
- Print natively; open HEIC photos
- Keyboard and screen reader friendly
- Edit images: adjust, crop, rotate, resize and convert
- Light, dark and pure black themes, plus installable community themes, with keyboard shortcuts
- Works fully offline; no account, ads or telemetry

## What's new in this version

- Combine PDFs and photos into one PDF straight from File Explorer (Inkly -> Combine into PDF), or convert a single image to PDF (Inkly -> Convert to PDF).
- New Arrange view (File -> Merge PDFs and images, Explorer, or multi-file drop) with drag-and-drop reordering, auto-scroll, per-page editing, open-tab support, and A4, Letter or original photo sizes.
- Insert PDFs and images into any open PDF, and copy selected pages to another open document.
- New right-click menus for marks, selected text, pages, thumbnails, tabs and the empty window.
- Clearer menu names: Save selected pages is now Extract pages, and Save without the password is now Remove password.

## Search terms (up to 7)

pdf, pdf editor, sign pdf, fill pdf form, merge pdf, image editor, annotate

## Copyright and trademark info

Copyright (C) 2026 SuMe

## Website / support

- Developer website: https://sume.uk
- Support contact: https://github.com/sm32d/inkly/issues
- Privacy policy: https://inkly.sume.uk/#privacy

## Notes for certification (restricted capability runFullTrust)

Inkly is a standard Win32 desktop app built with Tauri (Rust with a WebView2 front end), so it needs the runFullTrust capability. It makes no network connections and collects no data. The source is public at https://github.com/sm32d/inkly.

## Images

- Screenshots: `site/assets/img/hero-light.png`, `hero-dark.png`, `combine.png`, `text-formatting.png`, `signatures.png`, `page-editing.png`, `image-editing.png`. The Store asks for a minimum size for PC screenshots; the current files are 1282x822.
- Store logo, 1:1 box art (exactly 1080x1080): `src-tauri/msix/store-box-art-1080.png`, rendered from `app-icon.svg`. Optional 16:9 super hero art (1920x1080, no title text): `src-tauri/msix/store-hero-art-1920x1080.png`. The 9:16 poster art is only needed for Xbox, so skip it.
