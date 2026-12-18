---
name: Inkly
description: A Windows 11 viewer-editor for PDFs and images whose pages sit on security-print line tint, with green marking only the active layer.
colors:
  security-green: "#17806e"
  security-green-ink: "#0b4f43"
  on-security-green: "#ffffff"
  green-tint: "#e1f1ec"
  ink: "#10211d"
  muted-ink: "#4b5e58"
  mica: "#dfe9e6"
  panel: "#f3f8f6"
  pop: "#fbfdfc"
  page: "#fbfdfc"
  hover: "#e6efec"
  line: "#c3d4cf"
  danger: "#b3261e"
  security-green-dark: "#3fbfa8"
  security-green-ink-dark: "#8fe3d1"
  on-security-green-dark: "#04201a"
  green-tint-dark: "#1b3a33"
  ink-dark: "#e5f1ed"
  muted-ink-dark: "#9db3ac"
  mica-dark: "#0e1815"
  panel-dark: "#15221e"
  pop-dark: "#1a2a25"
  hover-dark: "#1f322c"
  line-dark: "#2b3f39"
  danger-dark: "#ff8a80"
typography:
  display:
    fontFamily: "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "-0.01em"
  title:
    fontFamily: "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
  control:
    fontFamily: "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.4
  readout:
    fontFamily: "'Cascadia Mono', Consolas, 'SFMono-Regular', monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0.08em"
    fontFeature: "tnum"
rounded:
  xs: "2px"
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  panel: "14px"
  round: "50%"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  page-pad: "28px"
components:
  button-default:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "32px"
    padding: "0 12px"
  button-default-hover:
    backgroundColor: "{colors.hover}"
  button-primary:
    backgroundColor: "{colors.security-green}"
    textColor: "{colors.on-security-green}"
    rounded: "{rounded.md}"
    height: "32px"
    padding: "0 12px"
  button-toggle-on:
    backgroundColor: "{colors.green-tint}"
    textColor: "{colors.security-green-ink}"
    rounded: "{rounded.md}"
  tool:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "34px"
    padding: "0 11px"
  tool-active:
    backgroundColor: "{colors.green-tint}"
    textColor: "{colors.security-green-ink}"
  search-field:
    backgroundColor: "{colors.pop}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "32px"
    width: "280px"
  thumbnail-current:
    backgroundColor: "{colors.green-tint}"
    textColor: "{colors.security-green-ink}"
    rounded: "{rounded.lg}"
    padding: "8px 8px 6px"
  stamp-chip:
    backgroundColor: "#fbfdfc"
    textColor: "#10211d"
    rounded: "{rounded.xs}"
    padding: "1px 6px"
  popover:
    backgroundColor: "{colors.pop}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "4px"
  dialog:
    backgroundColor: "{colors.pop}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
  toast:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.mica}"
    rounded: "{rounded.lg}"
    padding: "9px 14px"
---

# Design System: Inkly

## Overview

**Creative North Star: "The Security Paper"**

Inkly is an ordinary Windows 11 app wrapped around a document that looks like it was printed to be trusted. The shell is Mica-tinted, quiet and standard (32px controls, 6px corners, Segoe UI Variable). The page, the thumbnails and the signature box carry a faint guilloche line tint, the wavy-line engraving of cheques and banknotes, and a hairline inset border. The system borrows the printing, not the bank: no seals, no ornament, no serif lettering.

One green does all the signalling. Security green marks the active layer: the current page, the active tool, the selection, focus, the primary action and slider fills. Everything else is a green-leaning neutral, so a glance at the window answers "where am I and what is selected". Light and dark follow the OS; in dark the chrome inverts but the page stays paper-light, so the document keeps its identity.

Typography is two voices: Segoe UI Variable for everything a person reads, and Cascadia Mono, widely tracked, for numbers that behave like instruments (page numbers, zoom, dimensions, readouts, stamps).

**Key Characteristics:**
- Green-tinted neutrals (Mica, panel, pop) with a single green accent reserved for the active layer.
- Guilloche tile on page, thumbnails, signature pad and empty state; absent on photos.
- Tracked Cascadia Mono readouts with tabular numerals.
- Drawn icon family: 20px grid, 1.5px stroke, round caps.
- Flat chrome; depth only for floating things and the page itself.
- State changes stamp onto the thumbnail as a small rotated mono chip.

## Colors

A cool, green-leaning neutral field with one security-green accent; light set and prefers-color-scheme dark set share the same roles.

### Primary
- **Security Green** (#17806e; dark #3fbfa8): the active-layer color. Focus ring, selected thumbnail frame, active tool outline, primary button fill, slider fill and thumb, drop indicators, dashed text-edit and drop-veil borders, signature ink default. Its guilloche tint uses this hue at low opacity.
- **Deep Security Green** (#0b4f43; dark #8fe3d1): text and icon color on green-tint surfaces (active tool, current thumbnail, pressed toggle, checked menu item).
- **On Green** (#ffffff; dark #04201a): label color on a solid green fill.

### Secondary
- **Green Tint** (#e1f1ec; dark #1b3a33): the filled background of anything active or selected, always paired with a green outline or deep-green text.

### Neutral
- **Mica** (#dfe9e6; dark #0e1815): window ground, title bar, stage behind the pages, segmented-control well.
- **Panel** (#f3f8f6; dark #15221e): command bar, tool row, sidebar, status bar, active tab.
- **Pop** (#fbfdfc; dark #1a2a25): popovers, dialogs, inputs, search field, raised segment.
- **Page** (#fbfdfc, unchanged in dark): the paper itself. It does not darken with the theme.
- **Ink** (#10211d; dark #e5f1ed): text and icons; the toast fill.
- **Muted Ink** (#4b5e58; dark #9db3ac): secondary text, inactive tabs, hints, readouts.
- **Hover** (#e6efec; dark #1f322c): hover wash on buttons, rows and thumbnails.
- **Line** (#c3d4cf; dark #2b3f39): hairlines, field borders, slider track.
- **Danger** (#b3261e; dark #ff8a80): destructive labels and error toasts only.

### Named Rules
**The Active Layer Rule.** Green appears only on what is active or selected right now: current page, current tool, focus, the primary action, a live value. Never on decoration, idle icons or section headings.

**The Paper Stays Paper Rule.** The page color and its guilloche tint do not change with the theme; only the chrome around it does.

**The Fill Plus Outline Rule.** Active state is green-tint fill plus a 2px green outline or deep-green text, never color alone.

## Typography

**Interface Font:** Segoe UI Variable Text (with Segoe UI, system-ui, sans-serif)
**Readout Font:** Cascadia Mono (with Consolas, SFMono-Regular, monospace)

**Character:** The native Windows 11 voice for controls and copy, with a mono instrument voice for numerals. Hierarchy comes from size and weight, not from extra families.

### Hierarchy
- **Display** (600, 28px, 1.4, -0.01em): empty-state heading only.
- **Title** (600, 18px): dialog headings.
- **Body** (400, 14px, 1.4): document-adjacent copy and dialog paragraphs, in Muted Ink.
- **Control** (400, 13px): buttons, tabs, menu items, tool labels, fields. Primary buttons go 600.
- **Label** (600, 12px, Muted Ink): sidebar section headings and sub-headers; 12px regular for hints and status text.
- **Readout** (Cascadia Mono 12px, +0.08em tracking, tabular numerals): zoom value, dimension inputs, slider values. Thumbnail page numbers track wider (+0.2em); stamp chips use 11px uppercase at +0.14em.

### Named Rules
**The Instrument Rule.** Numbers that change (page, zoom, size, counts) are set in tracked Cascadia Mono with tabular numerals; prose is never mono.

## Layout

An app shell, top to bottom: 40px title bar with tabs, 52px command bar, optional 48px markup tool row, then the working area, then a 28px status bar. The working area is a 236px sidebar (Pages, Contents, Marks segments) beside the stage. Pages sit centered in a single column with 16px gaps and 20px/28px/48px stage padding on a Mica ground. Spacing runs on a 4/8/12/16/24 rhythm, with 32px control height and 4px gaps between toolbar items. The first screen is the document, not a landing page.

Below 900px the sidebar becomes an overlay and tool labels collapse to icons; below 640px secondary zoom, rotate and undo controls hide and search collapses to an icon that expands on focus.

## Elevation & Depth

Flat by default, with tonal layering (Mica, then Panel, then Pop) carrying structure and 1px Line borders carrying separation. Shadow is reserved for things that float or for paper.

### Shadow Vocabulary
- **Float** (`0 8px 28px rgba(8,30,25,0.18), 0 1px 3px rgba(8,30,25,0.12)`; deeper black in dark): popovers, dialogs, toasts, crop bar, thumbnail action pill, narrow-window sidebar.
- **Paper** (`0 2px 14px rgba(8,30,25,0.22), 0 0 0 1px rgba(8,30,25,0.06)`): the page on the stage.
- **Thumb** (`0 1px 3px rgba(0,0,0,0.18)`): mini page thumbnails.
- **Raised segment** (`0 1px 2px rgba(0,0,0,0.15)`): selected segmented-control button.

### Named Rules
**The Floating Only Rule.** Chrome never casts a shadow at rest. Shadow means "above the document" or "is the document".

## Shapes

Standard Windows 11 softness: 6px for controls and fields, 8px for thumbnails, popovers, tabs (top corners only) and toasts, 12px dialogs, 14px for the empty-state frame and drop veil, 4px for keyboard caps and focus rings, 2px for stamps. Swatches and slider thumbs are circles. Pages and signature box are square-cornered paper (the signature box takes 8px). Dashed 1.5px or 2px green borders mean "drop here / editing here". A 1px green hairline inset 9px from the page edge (about 22% opacity) is the page's security border.

## Components

### Buttons
- **Shape:** 6px corners, 32px high, 13px text, 7px icon gap.
- **Default:** transparent, Ink text; hover fills Hover. Bordered variants (dialog actions, wide menu button) use a Line border on Pop.
- **Primary:** Security Green fill, On Green text at weight 600; hover mixes 12% black into the fill.
- **Toggle on:** Green Tint fill, Deep Green text, 1px green border.
- **Icon button:** 32px square (26px small). Disabled drops to 42% opacity.

### Markup tools
34px high, 11px side padding. Pressed state is Green Tint fill with a 2px inset green outline and Deep Green text. Color swatches are 22px circles, selected with a 2px green outline offset 2px. Width choices are 30x28 cells with a 3px-radius bar. Below 1260px wide only the selected tool keeps its text label (the others are icon-only with a tooltip) so twelve tools never overflow.

### Inputs / Fields
- **Style:** 32px high, 1px Line border, 6px radius, Pop fill; numeric inputs in tracked mono. Multi-line text areas in dialogs (the sticky note) use the same border, radius and fill.
- **Focus:** search field takes a green border plus 1px green outline; everything else gets the global 2px green focus-visible ring, 2px offset.
- **Sliders:** 4px track, 16px round thumb with 2px green border; fill runs from the center tick so zero reads empty.

### Navigation (tabs and sidebar)
Tabs are 34px high with 8px top corners; the active tab takes Panel fill and Ink text, inactive Muted Ink. The sidebar uses a segmented control (Mica well, Pop raised segment) over a scroll body. Menu rows are 13px, 5px radius, Hover wash, checked items in Deep Green.

### Page Thumbnail (signature component)
A column of 8px-radius cells holding a mini page (guilloche tile at 34% opacity, Line border, Thumb shadow) over a tracked mono page number. Current: Green Tint fill, 2px solid green outline, Deep Green number. Multi-selected: 2px dashed green outline. Drop target: a 3px green bar before or after. Hover reveals a small floating action pill.

### Stamp Chip
A 2px-radius chip pinned to a thumbnail corner, rotated -5 degrees, 11px uppercase tracked mono, 1px Ink border, fixed paper fill and ink text in both themes. It lands with a 0.38s scale-down on the expressive ease. Stamps record state changes (signed, flattened, exported).

### Popovers, Dialogs, Toasts
Popovers: Pop fill, Line border, 8px radius, Float shadow, 0.16s rise. Dialogs: 12px radius, up to 560px wide, 24px side padding, 50% dark backdrop. Toasts: Ink fill with Mica text at bottom center (Danger fill for errors).

### Icons
Drawn in-house on a 20px grid with a 1.5px stroke and round caps, inheriting the current text color. No glyph or emoji icons.

### Motion
Short and functional: 0.12s background and border transitions, 0.16s popover rise, 0.25s toast rise, 0.38s stamp landing, all on `cubic-bezier(0.16, 1, 0.3, 1)` where eased. Reduced-motion collapses all durations to near zero.

## Do's and Don'ts

### Do:
- **Do** reserve Security Green (#17806e light, #3fbfa8 dark) for the active layer, and pair every green fill with an outline or text change.
- **Do** put the guilloche tile on page, thumbnail, signature box and empty state, and keep it faint (about 9% on page, 34% on the 48px thumbnail tile).
- **Do** set changing numbers in Cascadia Mono at +0.08em with tabular numerals.
- **Do** draw new icons on the 20px grid at 1.5px stroke with round caps.
- **Do** keep the page light in dark mode; theme only the chrome.
- **Do** keep controls at standard Windows 11 sizes: 32px buttons, 6px radius, 13px text.

### Don't:
- **Don't** use green for decoration, idle icons or headings.
- **Don't** print the guilloche tile on photographs; images show bare.
- **Don't** add shadows to resting chrome; use tonal steps and Line borders.
- **Don't** dress the app as a bank: no seals, rosettes, serif display type or ornamental borders beyond the hairline page inset.
- **Don't** fall back to the grey-and-blue Acrobat/Fluent default for accents.
- **Don't** use glyph or emoji icons, or a system display face for headings.

## Landing page (site/)

The marketing page for inkly.sume.uk lives in `site/` as plain HTML, CSS and JS. It reuses the colour tokens, the guilloche paper and the readout rules above, and adds a few things the app does not need.

- **Display face:** Bricolage Grotesque (self-hosted, variable, 200-800) for headings and job names. The app keeps Segoe UI Variable. Body text on the site uses the same Segoe stack with system fallbacks. Readouts use Cascadia Code, self-hosted, as the closest web version of Cascadia Mono.
- **The ledger:** the page's signature device is a ruled paper sheet. A row is a job name in Bricolage on the left and a tracked tabular readout on the right; the open row plays a small demo and a stopwatch runs. Readouts time the on-page demos only and the page says so. The long sheet below the fold and the privacy rows reuse the same ruled-row grammar. The paper keeps its light colours in both themes.
- **Markup on the page:** a yellow highlight, a blue underline and a red ring are drawn over headings and screenshots as the app's own markup would be, once per element when it scrolls into view. These marks use the app's markup ink colours (yellow `#ffe45c`, blue `#1f5fbf`, red `#c4372c`), not Security Green.
- **Green:** still marks only the active row, focus and the primary action. The privacy band is the one drenched field, `#0b4f43`.
- **Screenshots:** shown as paper exhibits, and as art-directed crops of the relevant panel rather than repeats of the whole window.

### Raster provenance (site/assets/img)

All pictures are screenshots of Inkly itself, captured from the built app by the author. This folder is the only copy: the user guide, README and Help page link to these files. Used on the landing page: `hero-light.png`, `hero-dark.png`, `page-editing.png`, `signatures.png`, `text-formatting.png`, `image-editing.png`; the rest illustrate the guide. `sample-picture.png` is a crop of the sample image inside `image-editing.png`. `icon.svg` and `favicon.svg` are the app icon (`app-icon.svg`). No stock imagery or generated imagery is used.
