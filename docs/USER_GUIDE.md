# Inkly user guide

Inkly opens PDFs and images, lets you mark them up, sign them and edit their pages, and saves the result as a new file. Everything happens on your PC.

## Contents

- [Opening files](#opening-files)
- [Reading a PDF](#reading-a-pdf)
- [Marking up](#marking-up)
- [Right-click menus](#right-click-menus)
- [Redacting](#redacting)
- [Text boxes](#text-boxes)
- [Colours](#colours)
- [Filling in forms](#filling-in-forms)
- [Signing](#signing)
- [Combining PDFs and photos](#combining-pdfs-and-photos)
- [Editing pages](#editing-pages)
- [Working with images](#working-with-images)
- [Saving and exporting](#saving-and-exporting)
- [Scanned pages (OCR)](#scanned-pages-ocr)
- [Using Inkly with the keyboard or a screen reader](#using-inkly-with-the-keyboard-or-a-screen-reader)
- [Menus](#menus)
- [Keyboard and mouse shortcuts](#keyboard-and-mouse-shortcuts)
- [Themes](#themes)
- [Limits and FAQ](#limits-and-faq)

## Opening files

- **File → Open…**, the **+** button in the tab bar, or **Ctrl+O**.
- Drag a file anywhere onto the window.
- In File Explorer, right-click a PDF or image and choose **Open with → Inkly**. You can also make Inkly the default app in Windows Settings.
- **File → Open recent** lists the last ten files you opened with the Open dialog, from File Explorer or by "Open with" (desktop app only; drag and drop doesn't add to it). **Clear recent files** empties the list.
- Open puts each file in its own tab. Drop several files on the document area to choose **Open separately** or **Combine**. A dot on a tab means it has changes you haven't exported.

Supported files: PDF, PNG, JPG, WebP, GIF, BMP, AVIF and HEIC/HEIF photos from iPhones and many Android phones. HEIC photos are converted on your PC when opened. Password-protected PDFs ask for the password when opened and keep it when saved.

### Several windows

- **File → New window** (**Ctrl+Shift+N**) opens a second Inkly window.
- To move a tab into its own window, drag it down or off the window, right-click it and choose **Move to new window**, or use **File → Move tab to new window**. Your marks come with it and stay editable. The tab closes in the first window once the new one has opened. Undo history doesn't travel, and an image's marks and adjustments are baked into the picture (saved as PNG). This works in the desktop app only.

![Welcome screen](../site/assets/img/welcome-light.png)

## Reading a PDF

The sidebar on the left has three tabs:

- **Pages**: thumbnails of every page. Click one to jump to it.
- **Contents**: the PDF's own table of contents, if it has one.
- **Marks**: the marks you've added, grouped by page. Click one to jump to it and select it.

Use the toolbar and the **View** menu to change how the page is shown:

- **Zoom in / out** buttons, or **Ctrl+=** and **Ctrl+−**. **Ctrl+0** fits the page to the window width. The zoom menu also offers 50%, 75%, 100%, 150% and 200%.
- **Continuous scroll** shows all pages in one long column. **One page at a time** shows a single page; use the arrow keys or PgUp and PgDn to turn it.
- **Search** with **Ctrl+F**. Only the words you typed are highlighted, and the current match is darker orange. The box shows where you are, for example "3 of 33". Press **Enter** (or **F3**) for the next match and **Shift+Enter** (or **Shift+F3**) for the previous one, or use the arrows beside the box. This steps through every match, including several on one page, and wraps around at the end.

## Marking up

Click **Markup** in the toolbar to show the markup tools. Click **Markup** again to hide them.

| Tool | What it does |
|---|---|
| **Select** | Click a mark to select it. Drag to move it. Drag its corner handle to resize it. Press **Delete** to remove it. |
| **Highlight** | Select text in the PDF, or drag across it, and it is highlighted. |
| **Underline** | The same, with a line under the text. |
| **Strike** | The same, with a line through the text. |
| **Text** | Click the page and type. See [Text boxes](#text-boxes). |
| **Rectangle / Ellipse / Line / Arrow** | Drag on the page. Hold **Shift** for a perfect square or circle, or to snap a line or arrow to 45° steps. Click the small arrow beside the tool to switch shape. Lines and arrows can be moved but not resized: delete and draw again, or drag from the other end. |
| **Draw** | Freehand drawing with a mouse, trackpad or pen. |
| **Sign** | Place a saved signature. See [Signing](#signing). |
| **Note** | Click where the comment belongs, write it and choose **Save note**. A small yellow note appears; select it to read it, double-click it to edit. In other PDF apps it shows up as an ordinary comment. Not available for images. |
| **Stamp** | Pick **Approved**, **Rejected**, **Draft**, **Confidential**, **Reviewed**, **Final**, **Void** or **Today's date**, then click the page. Drag the stamp to move it and its corner to resize it; the colour picker recolours it. |
| **Redact** | Drag over anything private to black it out. See [Redacting](#redacting). |
| **Type on page** | Type text anywhere, such as on the lines of a form that has no fillable fields. This places text on the page. |

Pick a colour (and a line thickness for shapes and drawing) from the swatches at the right of the tool row. If a mark is selected, choosing a colour recolours it. **Ctrl+Z** undoes and **Ctrl+Y** redoes, as many steps as you need.

The pointer changes to show what you can do: a hand over a mark you can move, a closed hand while dragging, and a diagonal arrow over a resize handle.

![Markup on a lease](../site/assets/img/hero-light.png)

## Right-click menus

Right-click changes with what is under the pointer:

- **A mark**: Edit text (text boxes and notes), Duplicate, Bring to front, Send to back, Delete.
- **Selected text**: Copy, Highlight, Underline, Strikethrough.
- **The page, or the gap beside it**: Sign…, Add today's date, zoom, Rotate, Find, Find a feature.
- **A page thumbnail**: Rotate, Delete pages, Select all pages, Extract pages, Split into several files, Insert files here, Copy to document, Move tab to new window. Ctrl+click or Shift+click thumbnails first to act on several pages; right-clicking a page that isn't selected selects just that page.
- **A tab**: Move to new window and Close.
- **Text fields**: the usual Cut, Copy and Paste.

With nothing open, right-click offers Open and Open sample PDF. **Shift+F10** or the Menu key opens the same menu from the keyboard.

## Redacting

Choose **Redact** and drag over names, numbers or anything else that must not be shared. You can draw several boxes in a row. While you work, a redaction is a dark see-through box so you can check what it covers; you can still move, resize or delete it, and undo works.

![Redacting two lines of a lease](../site/assets/img/redact.png)

When you save, every page that has a redaction is saved as a picture with the boxes solid black. The text and objects under them are **not hidden, they are removed**, so they can't be selected, searched or recovered by other apps. The trade-offs:

- Text on a redacted page is no longer selectable or searchable (other pages are untouched). Run **Recognise text in scans** on the saved copy if you need that back.
- Form fields on a redacted page are flattened.
- Your original file is never changed. Check the saved copy before you send it, and remember that redaction only covers what you boxed, so look at every page.
- Printing and **Save a smaller copy** also black the boxes out for good.

## Text boxes

Choose **Text**, click where you want the text and type. A formatting bar appears above the box:

- **Font**: Segoe UI, Georgia, Cascadia Mono or Segoe Script.
- **Size** in points. Use the **−** and **+** buttons or type a number.
- **Bold**, **italic** and **underline**.
- **Alignment**: left, centre or right.
- **Colour**: six quick colours and a button for the full picker.

To finish, click outside the box or press **Ctrl+Enter**. **Esc** cancels. While typing, **Ctrl+B**, **Ctrl+I** and **Ctrl+U** toggle bold, italic and underline.

To change a box later, select it (the same bar appears) or **double-click** it to edit its text. To make the text wrap, select the box and **drag its corner handle**: the width you drag to becomes the width of the box, and the text wraps inside it. Change the font size from the bar.

New text boxes start with the font, size and colour you used last.

![Text formatting](../site/assets/img/text-formatting.png)

## Colours

The rainbow button opens the colour picker:

- **Theme colours**: a grid of greys and ten hues in five shades each.
- **Standard colours**: ten ready-made colours.
- **Recent**: the colours you picked last.
- **Hex field**: type any colour such as `#1D4ED8` and press **Apply**.

![Colour picker](../site/assets/img/colour-picker.png)

## Filling in forms

When a PDF has fillable fields, Inkly tells you how many it found and shows each one with a pale green fill.

- **Text fields**: click and type. Multi-line fields take several lines.
- **Check boxes and radio buttons**: click to tick or choose.
- **Drop-down lists**: pick an entry.
- The fields work while the **Select** tool is active. Choose another tool to mark over a field instead.
- Tab moves from one field to the next.

Export as usual. The values are written into the PDF's own fields, so other PDF apps and online portals can read them. If you changed the page list (merged, reordered or deleted pages, or exported a selection), the fields are flattened into plain page content instead. Edits to fields are not part of Undo; clear a field by deleting its text.

A PDF with no fillable fields, such as a scan, can still be filled with the **Type on page** tool.

## Signing

Open **Sign** in the toolbar. From there you can:

- **Create a signature…**: draw it in the box with a mouse, trackpad, pen or finger, then choose **Use signature**.
- **Use a photo of your signature…**: sign on plain white paper in good light and photograph it straight on. Pick the photo, then adjust **Ink sensitivity** until the preview shows clean ink on a transparent background.
- **Type your name…**: type it and pick one of four handwriting styles; it becomes a signature like any other.
- **Initials**: **Create initials…** or **Type your initials…** keep a separate saved set, placed smaller than a signature, for initialling each page.
- **Add today's date**: click the page and today's date is written there as text you can move, restyle or edit.
- **Saved signatures**: click one to arm it, then click on the page where it should go. Drag it to move it and drag the corner to resize it. The bin button deletes a saved signature.

Signatures are saved on this device only. When a page has a signature, the Export button reads **Export signed copy** and the page's thumbnail gets a **Signed** stamp.

![Signatures](../site/assets/img/signatures.png)

## Combining PDFs and photos

In File Explorer, select PDFs and images together, right-click and choose **Inkly → Combine into PDF**. For a single image, choose **Inkly → Convert to PDF**. Look under **App extensions** or **Show more options** if Inkly isn’t visible. The quick action follows Explorer's file order. It saves beside the originals and adds a number if the name is taken. If the sources are in different folders or the folder isn't writable, choose a destination. After a quick merge, choose **Rearrange pages** to change the order and save another copy. **Open** and **Show in folder** are also available.

To put Inkly on the main right-click menu on supported Windows 11 versions, choose **File Explorer actions** on the welcome screen or in **File**, then **Open Windows settings**. Move Inkly to the main menu under **App extensions**. Windows controls which placement options are available.

To check the order first or add files to a single PDF, choose **Inkly → Combine and arrange…** in Explorer or **File → Merge PDFs and images…** in Inkly.

1. Drop files in the list, choose **Add files**, or use **Add open tab** to include unsaved edits.
2. Drag a row by its grip. Hold near the top or bottom to scroll, or use the wheel while dragging. With the row focused, **Alt+Up/Down** moves it. **Sort by name** orders the list by filename.
3. Click a thumbnail to preview it. **Show pages** separates a PDF into rows so you can move, rotate or remove individual pages. **Ctrl+Z** undoes the last list change.
4. Keep photo proportions or fit one photo per A4 or Letter sheet. Choose **Open as new PDF** to keep editing or **Save combined PDF** to write a copy.

![Arranging PDFs and photos](../site/assets/img/combine.png)

The first protected input's password applies to the combined PDF. Combining can flatten fields and invalidate digital signatures. Keep the originals. If a file fails to open or you cancel a password prompt, the entire batch stays out of the list.

## Editing pages

In the **Pages** tab:

- **Reorder** by dragging a thumbnail to a new position.
- **Select** pages by clicking. **Ctrl+click** adds or removes a page, **Shift+click** selects a range, and **Ctrl+A** selects all.
- **Rotate** and **delete** with the small buttons on a thumbnail, or use the **Page** menu and the rotate buttons in the toolbar for the selected pages. **Delete** removes the selected pages.
- **Insert files here…** adds PDFs and images after the last selected page, or at the end when nothing is selected. You can also drop files between thumbnails. Undo removes the whole insertion.
- **Page → Copy to document…** sends selected pages to another open PDF at the position you choose. With no selection it copies the current page.
- **Copy pages to another open PDF** by dragging their thumbnails onto that PDF's tab. They are added at the end. To choose the spot, keep the thumbnails over the tab for a moment: the tab opens, and you can drop them between its thumbnails. The original pages stay where they are, and marks, rotation and typed form values come along. **Ctrl+Z** in the receiving tab undoes it.
- **Export only some pages**: select them, then **File → Extract pages**.
- **Split a PDF into several files**: **Page → Split into several files…** (also in the **File** and **Export** menus). Choose **Every N pages**, **Page ranges** (type the pages for each file, for example `1-3, 4-6, 7`, which makes three files) or **One file per page**. The box shows how many files you will get. Then choose a folder: each part is saved there as `Name-pages-1-3.pdf`, and a file that already has that name is never overwritten. Page numbers follow the order you see in the sidebar, and each part keeps your marks, rotation and typed form values. Pages with redactions are saved as pictures, as in any save. A password-protected PDF can't be split; save a copy without the password first. The most files one split makes is 500.

  ![The Split PDF dialog](../site/assets/img/split.png)

Thumbnails show **Marked** or **Signed** stamps when a page has marks. Marks follow the page when you rotate or reorder it.

![Page editing](../site/assets/img/page-editing.png)

## Working with images

Open a PNG, JPG, WebP, GIF, BMP or AVIF image. The sidebar shows:

- **Adjust**: sliders for brightness, contrast and saturation. The fill grows from the centre, so an unchanged slider reads empty. **Reset adjustments** puts them back.
- **Size**: width and height in pixels, with the aspect ratio locked.
- **Crop**: click **Crop image**, drag the frame's edges and corners, then apply it, or choose **Cancel** (or press **Esc**).

Rotate with the toolbar buttons. All the markup tools and signing work on images too.

To save, use **Export → Save as image…** to choose PNG, JPEG or WebP (and quality for JPEG and WebP), or **Save as PDF** to put the image on a PDF page.

![Image editing](../site/assets/img/image-editing.png)

## Saving and exporting

Inkly never overwrites the original. **Ctrl+S** or **Export** saves a copy named `<name>-edited`.

For PDFs, the **Export** menu offers:

- **Save as PDF**: your pages are kept as they were. Marks are saved as real PDF annotations, so other PDF apps can edit them, and Inkly lets you edit them again when you reopen the file.
- **Save with marks locked in**: burns the marks into the page as a picture so nobody can move or remove them. Use it for a signed copy you send out.
- **Save a smaller copy (flattened)**: turns each page into an image to shrink the file. It only helps scanned or image-heavy PDFs, the text is no longer selectable, and Inkly refuses and tells you if the result wouldn't be smaller.
- **Save with a password…**: asks for a password (twice) and saves a copy that needs it to open. It uses AES-256 encryption. Inkly can't recover a forgotten password.
- **Extract pages…**: exports only the pages selected in the sidebar.

A PDF you opened with a password keeps it when you save: Inkly encrypts the copy with the same password. Choose **Remove password…** (it appears in the menu for such files) to save an unprotected copy.

### If Inkly closes unexpectedly

While you have unsaved changes, Inkly quietly keeps a recovery copy on this PC a few seconds after each edit. If Inkly crashes or Windows restarts, the next time you start Inkly it asks **Restore unsaved work?** Choose **Restore** to get the files back with your marks and page changes still editable, or **Discard** to throw them away. The copy is deleted when you save or close the file, or when you choose **Quit anyway**.

### Printing

**File → Print…** (**Ctrl+P**) opens the standard Windows Print dialog. Choose a printer, the number of copies and, if you like, a page range such as 1-3, 5. Inkly then prints those pages with their marks and any form values you typed. Each page is scaled to fit the paper, and landscape pages switch the printer to landscape. Any printer works, including "Microsoft Print to PDF" and "Microsoft XPS Document Writer", which ask where to save the file.

If the dialog shows a printer error and **Print** is greyed out, that printer's Windows setup is damaged. Pick another printer, or reinstall "Microsoft Print to PDF" under Settings → System → Optional features → More Windows features.

If you close a tab or quit with changes that haven't been exported, Inkly asks first.

## Scanned pages (OCR)

A scanned page is just a picture, so you can't search or select its text. Choose **Tools → Recognise text in scans (OCR)** and Inkly reads every page that has no text of its own. A small message shows the progress and has a **Cancel** button; pages already done are kept.

When it finishes you can search the document, see matches highlighted on the scan, and select and copy the words. The text also goes into the PDF you save, invisibly under the picture, so other apps can search it too. Recognition covers English, runs entirely on your PC, and can be undone with **Ctrl+Z**. Pages that already have text are left alone, and images (as opposed to PDFs) are not recognised.

Accuracy is best on clean, straight scans. Photos of curved or shadowed pages, handwriting and very small print give poorer results.

## Menus

| Menu | Contents |
|---|---|
| **File** | Open, open recent, merge PDFs and images, sample PDF, new window, save as PDF or image, smaller copy, save with a password, selected pages, split into several files, print, move tab to new window, close tab, exit. |
| **Edit** | Undo, redo, delete the selected mark, select all pages, find. |
| **View** | Sidebar and its tabs, zoom, actual size, fit width, scroll mode, theme. |
| **Page** | Rotate, delete selected pages, insert files, copy to document, split into several files, first / previous / next / last page. |
| **Tools** | The markup toolbar and every tool, including **Sign…**, and **Recognise text in scans (OCR)**. |
| **Help** | **Find a feature…** (**Ctrl+K**): type what you want to do in your own words, such as "hide a name" or "split a PDF", and pick the command from the list. It matches on your device and never goes online. **Help and FAQ** (**F1**) opens this guide on the Inkly website in your browser; this is the only time Inkly opens the web, and only when you choose it. Also Keyboard shortcuts and About. |

![The File menu with Open recent](../site/assets/img/menu-file.png)

![The Tools menu](../site/assets/img/menu-tools.png)

## Keyboard and mouse shortcuts

| Action | Shortcut |
|---|---|
| Open a file | Ctrl+O |
| New window | Ctrl+Shift+N |
| Print | Ctrl+P |
| Save | Ctrl+S |
| Close the tab | Ctrl+W |
| Find in the document | Ctrl+F |
| Next / previous match | F3 / Shift+F3 (or Enter / Shift+Enter in the search box) |
| Help and FAQ (opens the website) | F1 |
| Find a feature (search the commands) | Ctrl+K |
| Undo / redo | Ctrl+Z / Ctrl+Y |
| Zoom in / out | Ctrl+= / Ctrl+− or Ctrl+mouse wheel |
| Fit width | Ctrl+0 |
| Next / previous page | PgDn / PgUp |
| First / last page | Home / End |
| Delete the selected mark or pages | Delete |
| Deselect, or leave the current tool | Esc |
| Select all pages (in the sidebar) | Ctrl+A |
| Bold / italic / underline (while typing) | Ctrl+B / Ctrl+I / Ctrl+U |
| Finish a text box | Ctrl+Enter |
| Square or circle while drawing a shape | Hold Shift |

## Using Inkly with the keyboard or a screen reader

Everything can be done without a mouse, except placing marks, which needs a pointer.

- **Skip link:** the first Tab stop is *Skip to the document*.
- **Menus:** Tab to the menu bar, then use **Left/Right** to move between menus and **Down** to open one. In an open menu, **Up/Down/Home/End** move between items, **Right/Left** open and close submenus, **Enter** chooses, and **Esc** closes and returns you to the menu bar.
- **Tabs:** the open files form one tab list. **Left/Right/Home/End** switch files, **Delete** closes the tab, and the **Menu key** (or **Shift+F10**) opens the tab's menu.
- **Sidebar:** **Left/Right** switch between Pages, Contents and Marks. In the page strip, **Up/Down/Home/End** move between pages, **Shift+Up/Down** extends the selection, **Enter** or **Space** selects, **Alt+Up/Down** moves the selected pages, and **Delete** removes them.
- **The document:** it is a tab stop too, so the arrow keys and **PgUp/PgDn** scroll it. Each page is named (for example *Page 3 of 12*), and the text of a PDF is available to screen readers.
- **Search:** the match count (for example *3 of 33*) is announced as you move with **Enter** or **F3**.
- **Dialogs:** **Enter** in a text box confirms, **Esc** cancels.
- **Windows High Contrast** and the reduced-motion setting are respected.

## Themes

Inkly follows your Windows light or dark setting. To force one, use **View → Theme**: Light, Dark, or **Pure black** (true black panels for OLED screens; the document page keeps its paper colour). The choice is remembered.

To add community themes, choose **View → Install theme file…** or drag a theme `.json` onto the window. Remove or export themes with **View → Manage themes…**. To make your own, see [Making and installing themes](THEMES.md).

![Dark theme](../site/assets/img/hero-dark.png)

## Limits and FAQ

**Is anything sent over the internet?** No. Files stay on your PC and Inkly has no account, telemetry or cloud features. Text recognition included: its engine and English data are part of the app.

**Can I edit my marks after saving?** Yes. Save as PDF stores them as real annotations. Reopen the file in Inkly and they are editable again, and other PDF apps can edit them too. If another app moved or changed a mark, Inkly shows it but treats it as part of the page. Text outside the standard Latin fonts is saved as a picture in the annotation (still editable in Inkly), and other apps may restyle fonts a little. Use "Save with marks locked in" when nobody should be able to change them.

**Can I edit text that's already in the PDF?** No. Inkly adds marks on top of pages; it doesn't rewrite the PDF's own text.

**Can I fill in a form?** Yes. If the PDF has fillable fields, Inkly shows them with a pale green fill when you open it and tells you how many there are. Click a field and type, tick a box, pick a radio button or choose from a list. The values are saved into the exported PDF's own fields, so they can be read by other apps and websites.

**My form's fields turned into plain text after export.** If you merge, reorder or delete pages, or export only selected pages, Inkly flattens the fields so every value stays in the right place. Export without changing the pages to keep them fillable.

**The tool doesn't fill my form.** Some forms have no real fields (for example a scanned form). Use **Type on page** to type onto the lines. Signature fields are not filled; use **Sign** instead.

**My HEIC photo won't open.** Most HEIC/HEIF photos open directly. A few use encodings the converter can't read (for example some multi-image or HDR files). Export them as JPG from the phone's share sheet, then open the JPG.

**I reopened a PDF I saved with a password and my marks aren't editable.** A protected file hides its contents from other apps, and Inkly's marks are inside it, so on reopening they show on the page but are treated as part of it. Keep an unprotected copy if you want to keep editing.

**Is a redacted PDF really safe to share?** The saved copy has no text or hidden content under the boxes on redacted pages, and it carries none of the original file's title, author or bookmarks. Anything you did not box, on any page, is still there. Open the saved copy and try to select or search for the covered words to be sure.

**Does Inkly keep copies of my unsaved work?** Only as a safety net. While a file has unsaved changes, a recovery copy is kept in Inkly's local storage on this PC and is removed when you save, close or quit without saving. It is never uploaded. If storage is cleared the copy is lost.

**Where are my saved signatures?** In the app's local storage on this device. They aren't uploaded or synced, and they are lost if the app's storage is cleared.
