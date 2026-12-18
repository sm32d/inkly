// Inkly's own right-click menu. What it offers depends on what was clicked (see ctxrules.ts); the browser's own
// menu (Back, Refresh, Save as…) is never shown, except in text fields.
import { app, edit, emit } from '../store';
import type { Annot, Doc, PageRef } from '../types';
import { moveBy } from '../annot';
import { contextKind, type ClickInfo } from '../ctxrules';
import { deletePages, rotatePages, targetUids } from '../sidebar';
import { isTauri } from '../native';
import { pageHit, selectionToMarks, setZoom, zoomBy } from '../view';
import { $, toast, uid } from '../util';
import { menu, popoverAt, type MenuItem } from './popover';
import { deleteSelectedMark, rotate, selectAllPages } from './commands';
import { focusSearch } from './search';
import { armDate } from './signature';
import { moveToNewWindow } from './tabs';
import { pickFiles, pickInsertFiles } from './files';
import { savePdf } from './export';
import { splitPdf } from './split';
import { findFeature } from './menubar';

function duplicate(d: Doc, p: PageRef, a: Annot) {
  const copy: Annot = JSON.parse(JSON.stringify(a));
  copy.id = uid('a');
  // Nudge the copy down and right so it shows, or up and left when the original is at the page edge.
  moveBy(copy, a.x + a.w + 0.02 <= 1 ? 0.02 : -0.02, a.y + a.h + 0.02 <= 1 ? 0.02 : -0.02);
  edit(d, () => p.annots.push(copy));
  app.selAnnot = { uid: p.uid, id: copy.id };
  emit('annots');
}

/** Bring a mark to the front or send it to the back of the page's marks (one undo step). */
function reorder(d: Doc, p: PageRef, a: Annot, front: boolean) {
  edit(d, () => {
    p.annots = p.annots.filter((x) => x.id !== a.id);
    front ? p.annots.push(a) : p.annots.unshift(a);
  });
}

async function copySelection() {
  const t = String(getSelection() ?? '');
  if (!t) return;
  try {
    await navigator.clipboard.writeText(t);
  } catch {
    document.execCommand('copy');
  }
  toast('Copied.');
}

const SEP: MenuItem = { label: '', sep: true };

function markItems(d: Doc, p: PageRef, a: Annot, view: { editMark(a: Annot): void }): MenuItem[] {
  const editable = a.type === 'text' || a.type === 'note';
  return [
    ...(editable ? [{ label: a.type === 'note' ? 'Edit note…' : 'Edit text', icon: 'pencil', run: () => view.editMark(a) }] : []),
    { label: 'Duplicate', icon: 'copy', run: () => duplicate(d, p, a) },
    { label: 'Bring to front', icon: 'toFront', disabled: p.annots[p.annots.length - 1] === a, run: () => reorder(d, p, a, true) },
    { label: 'Send to back', icon: 'toBack', disabled: p.annots[0] === a, run: () => reorder(d, p, a, false) },
    SEP,
    { label: 'Delete', icon: 'trash', kbd: 'Del', run: () => void deleteSelectedMark(d) },
  ];
}

function pageItems(d: Doc): MenuItem[] {
  const pdf = d.kind === 'pdf';
  return [
    { label: 'Sign…', icon: 'sign', run: () => $('#btn-sign-quick').click() },
    { label: 'Add today’s date', icon: 'calendar', run: armDate },
    SEP,
    { label: 'Zoom in', icon: 'zoomIn', run: () => zoomBy(1.2) },
    { label: 'Zoom out', icon: 'zoomOut', run: () => zoomBy(1 / 1.2) },
    { label: 'Fit width', icon: 'fitwidth', run: () => setZoom('fit') },
    SEP,
    { label: pdf ? 'Rotate page right' : 'Rotate image right', icon: 'rotR', run: () => rotate(1) },
    { label: 'Find in document…', icon: 'search', kbd: 'Ctrl+F', run: focusSearch },
    { label: 'Find a feature…', icon: 'search', kbd: 'Ctrl+K', run: findFeature },
  ];
}

function selectionItems(): MenuItem[] {
  return [
    { label: 'Copy', icon: 'copy', kbd: 'Ctrl+C', run: () => void copySelection() },
    SEP,
    { label: 'Highlight', icon: 'highlight', run: () => selectionToMarks('highlight') },
    { label: 'Underline', icon: 'underline', run: () => selectionToMarks('underline') },
    { label: 'Strikethrough', icon: 'strike', run: () => selectionToMarks('strike') },
  ];
}

function thumbItems(d: Doc): MenuItem[] {
  const pdf = d.kind === 'pdf';
  return [
    { label: 'Rotate left', icon: 'rotL', run: () => rotatePages(d, targetUids(d), -1) },
    { label: 'Rotate right', icon: 'rotR', run: () => rotatePages(d, targetUids(d), 1) },
    { label: 'Delete pages', icon: 'trash', kbd: 'Del', disabled: !pdf, run: () => deletePages(d, targetUids(d)) },
    SEP,
    { label: 'Select all pages', icon: 'pages', kbd: 'Ctrl+A', run: () => selectAllPages(d) },
    SEP,
    { label: d.sel.length > 1 ? `Save ${d.sel.length} selected pages…` : 'Save this page…', icon: 'savePages', disabled: !pdf, run: () => void savePdf(d, { selected: true }) },
    { label: 'Split into several files…', icon: 'split', disabled: !pdf, run: () => void splitPdf(d) },
    SEP,
    { label: 'Insert pages from a PDF…', icon: 'pages', disabled: !pdf, run: pickInsertFiles },
    { label: 'Move tab to new window', icon: 'tabOut', disabled: !isTauri, run: () => void moveToNewWindow(d) },
  ];
}

const emptyItems = (): MenuItem[] => [
  { label: 'Open…', icon: 'open', kbd: 'Ctrl+O', run: pickFiles },
  { label: 'Open sample PDF', icon: 'sample', run: () => $('#empty-sample-pdf').click() },
];

/** Where the text selection was when the right button went down. Some systems clear it before the menu event, so it is restored if the click was on it. */
let heldSelection: Range | null = null;

export function initContextMenu() {
  document.addEventListener(
    'pointerdown',
    (e) => {
      const s = getSelection();
      heldSelection = e.button === 2 && s && !s.isCollapsed && s.rangeCount ? s.getRangeAt(0).cloneRange() : null;
    },
    true,
  );
  document.addEventListener('contextmenu', (e) => {
    const t = e.target as HTMLElement;
    const d = app.active;
    const hitPage = d ? pageHit(e) : null;
    const thumb = t.closest<HTMLElement>('.th[data-uid]');
    const info: ClickInfo = {
      editable: !!t.closest('input, textarea, select, [contenteditable="true"], .fmtbar'),
      handled: e.defaultPrevented,
      hasDoc: !!d,
      onThumb: !!thumb,
      onPage: !!hitPage,
      onMark: !!hitPage?.mark,
      selection: !(getSelection()?.isCollapsed ?? true),
    };
    if (heldSelection && getSelection()?.isCollapsed) {
      const on = [...heldSelection.getClientRects()].some((r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
      if (on) {
        getSelection()!.removeAllRanges();
        getSelection()!.addRange(heldSelection);
        info.selection = true;
      }
    }
    const kind = contextKind(info);
    if (kind === 'native') return;
    e.preventDefault();
    if (kind === 'none' || document.querySelector('dialog[open]')) return;
    let items: MenuItem[] = [];
    if (kind === 'empty') items = emptyItems();
    else if (kind === 'thumb' && d) {
      // Right-clicking a page that is not selected selects just that page, as a click would.
      if (!d.sel.includes(thumb!.dataset.uid!)) {
        d.sel = [thumb!.dataset.uid!];
        emit('sel');
      }
      items = thumbItems(d);
    } else if (kind === 'mark' && d && hitPage?.mark) {
      app.selAnnot = { uid: hitPage.page.uid, id: hitPage.mark.id };
      emit('annots');
      items = markItems(d, hitPage.page, hitPage.mark, hitPage.view);
    } else if (kind === 'selection') items = selectionItems();
    else if (d) items = pageItems(d);
    popoverAt(e.clientX, e.clientY, (close) => menu(items, close));
  });
}
