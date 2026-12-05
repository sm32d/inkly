---
version: 1
slug: "main-window"
primary_target: "main-window"
related_targets: []
---

# Main window (document viewer and editor)

Mode: Operate. Surface: the one Inkly window for PDFs and images. Audience, job and constraints are in PRODUCT.md.

## Direction contract

THESIS: A document tool should feel like something worth signing. Pages sit on a faint security-print line tint, and the shell stays an ordinary Windows 11 app. It refuses the grey-and-blue Acrobat/Fluent default and any costume of a bank.

OWN-WORLD: Cheque and banknote security printing, translated to Windows 11. Palette: security green #17806e as the single active-layer color (signature, markup, selection), pale green tint #e1f1ec, deep ink green-black #10211d, Mica ground #dfe9e6, panel #f3f8f6, page #fbfdfc. Faint guilloche line tint (repeating radial lines, about 8% opacity) on page, thumbnail and signature box, plus a 1px inset border on the page. Type: Segoe UI Variable for the interface; Cascadia Mono with letter-spacing for page numbers and status readouts. Standard Windows 11 controls throughout.

STORY: The visitor opens a file and sees the document first. They can tell at a glance which page they are on and what is selected, because green appears only on the active layer. They sign, mark up, reorder or export in two actions or fewer, and every state change (signed, flattened, exported) stamps itself onto the thumbnail.

FIRST VIEWPORT: 1440 x 900 window. Top: title bar with file tabs, then command bar (sidebar, zoom, rotate, Markup toggle, search, Share, Export primary). Second row, visible in Markup mode: Highlight, Underline, Text, Shape, Pen, Sign (active), Fill form. Left 236px sidebar with Pages / Contents / Marks segments and draggable thumbnails; the current page is framed in green. Centre: the page at 86%, signature box in the lower third holding the signed name, with the line tint behind it. Status bar: mono page count, zoom, "Saved on this PC". Primary action: Sign and Export.

FORM: Chosen from the roll's assigned grounded candidate 7; seed: seed:90ef838ec2201f59. Chosen sketch: .impeccable/mocks/decision/assigned.html.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
