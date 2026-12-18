// Commands that more than one place can trigger (toolbar button, menu item, keyboard): zoom and view mode, rotate,
// undo, deleting a mark, selecting pages and text recognition. Each lives here once so the menus and shortcuts share it.
import { app, edit, emit, redo, undo } from '../store';
import type { Doc } from '../types';
import { $, plural, toast } from '../util';
import { goPage, refresh, refreshOcr, setZoom, zoomBy } from '../view';
import { rotatePages, targetUids, togglePanel } from '../sidebar';
import { pagesNeedingOcr, recognisePages } from '../ocr';
import { menu, popover } from './popover';
import { runSearch } from './search';

export function setMode(m: 'cont' | 'single') {
  const d = app.active;
  if (!d) return;
  d.mode = m;
  refresh();
  goPage(d.cur, false);
  emit('view');
}

export const rotate = (dir: 1 | -1) => {
  const d = app.active;
  if (d) rotatePages(d, d.kind === 'image' ? [d.pages[0].uid] : targetUids(d), dir);
};

/** Delete the selected mark, if there is one. Returns whether something was deleted. */
export function deleteSelectedMark(d: Doc | null): boolean {
  const s = app.selAnnot;
  const p = d?.pages.find((x) => x.uid === s?.uid);
  if (!d || !p || !s) return false;
  edit(d, () => (p.annots = p.annots.filter((a) => a.id !== s.id)));
  app.selAnnot = null;
  emit('annots');
  return true;
}

export function selectAllPages(d: Doc | null) {
  if (!d) return;
  d.sel = d.pages.map((p) => p.uid);
  emit('sel');
}

/** Find the text on scanned pages (Tools menu). Runs on this PC; the result is saved into exported PDFs as invisible text. */
let ocrRunning = false;
export async function runOcr(d: Doc) {
  if (d.kind !== 'pdf' || ocrRunning) return;
  const todo = await pagesNeedingOcr(d);
  if (!todo.length) return toast('Every page already has text, so there is nothing to recognise.');
  ocrRunning = true;
  let stop = false;
  const progress = (n: number) => `Recognising text… ${n} of ${plural(todo.length, 'page')}`;
  const t = toast(progress(0), 'info', { sticky: true, onCancel: () => (stop = true) });
  try {
    const found = await recognisePages(d, todo, (n) => t.set(progress(n)), () => stop);
    if (found.size) {
      edit(d, () => {
        for (const p of d.pages) {
          const w = found.get(p.uid);
          if (w) p.ocr = w;
        }
      });
      refreshOcr();
      if (app.search.q) void runSearch();
    }
    const words = [...found.values()].reduce((n, w) => n + w.length, 0);
    toast(stop ? `Stopped. Recognised ${found.size} of ${todo.length} pages.` : words ? `Recognised ${words} words on ${plural(found.size, 'page')}. You can search and select the text now.` : 'No text found on those pages.');
  } catch (e: any) {
    console.error(e);
    toast(`Text recognition failed. ${e?.message ?? ''}`.trim(), 'error');
  } finally {
    t.close();
    ocrRunning = false;
  }
}

/** Wire the zoom, rotate, undo and sidebar buttons. */
export function initCommands() {
  $('#btn-zoom-out').addEventListener('click', () => zoomBy(1 / 1.2));
  $('#btn-zoom-in').addEventListener('click', () => zoomBy(1.2));
  $('#btn-zoom').addEventListener('click', (e) => {
    const d = app.active;
    if (!d) return;
    popover(e.currentTarget as HTMLElement, (close) =>
      menu(
        [
          { label: 'Fit width', checked: d.fit, kbd: 'Ctrl+0', run: () => setZoom('fit') },
          ...[0.5, 0.75, 1, 1.5, 2].map((z) => ({ label: `${z * 100}%`, checked: !d.fit && Math.abs(d.zoom - z) < 0.005, run: () => setZoom(z) })),
          { label: '', sep: true },
          { label: 'Continuous scroll', checked: d.mode === 'cont', run: () => setMode('cont') },
          { label: 'One page at a time', checked: d.mode === 'single', run: () => setMode('single') },
        ],
        close,
      ),
    );
  });
  $('#btn-rotl').addEventListener('click', () => rotate(-1));
  $('#btn-rotr').addEventListener('click', () => rotate(1));
  $('#btn-undo').addEventListener('click', () => app.active && undo(app.active));
  $('#btn-redo').addEventListener('click', () => app.active && redo(app.active));
  $('#btn-sidebar').addEventListener('click', () => togglePanel());
}
