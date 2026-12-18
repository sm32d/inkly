import { app, clonePages, edit, emit, on } from './store';
import type { Annot, Doc, PageRef } from './types';
import { $, h, toast } from './util';
import { ic } from './icons';
import { dispPts, outlineOf, totalRot, type Outline } from './pdfdoc';
import { drawImageDoc, outputSize } from './imgdoc';
import { goPage, goUid, startCrop, inCrop } from './view';
import { rotateAnnots } from './annot';
import { copyPages } from './transfer';

export const hooks = { insertFiles: (_files: File[], _at: number) => {} };

export type Tab = 'pages' | 'contents' | 'marks';
let tab: Tab = 'pages';
let side: HTMLElement;
let io: IntersectionObserver;
const thumbKey = new WeakMap<HTMLCanvasElement, string>();
let dragUids: string[] = [];
/** Pages being dragged, and the document they came from (so another tab can accept them). */
let dragSource: { doc: Doc; uids: string[] } | null = null;
export const PAGES_MIME = 'application/x-inkly-pages';
let outlineFor = '';
let outlineData: Outline[] = [];

const TW = 104;

export function initSidebar() {
  side = $('#side');
  io = new IntersectionObserver(
    (es) => es.forEach((e) => e.isIntersecting && void paintThumb(e.target as HTMLElement)),
    { root: side, rootMargin: '300px 0px' },
  );
  on('active', render);
  on('pages', render);
  on('view', updateState);
  on('annots', () => {
    updateState();
    if (tab === 'marks') render();
  });
  on('sel', updateState);
  on('dirty', updateState);
  // A drag that ends anywhere (dropped, cancelled) forgets its pages. Runs after the drop handlers.
  const forget = () => setTimeout(() => ((dragSource = null), (dragUids = [])), 0);
  document.addEventListener('drop', forget, true);
  document.addEventListener('dragend', forget, true);
}

/** The pages currently being dragged out of a PDF, if a drag from the Pages strip is under way. */
export const draggingPages = () => dragSource;

/** Is this drag a set of Inkly pages that `target` could take from another document? */
export function canTakePages(e: DragEvent, target: Doc) {
  return !!dragSource && dragSource.doc !== target && target.kind === 'pdf' && !!e.dataTransfer?.types.includes(PAGES_MIME);
}

/** Copy the dragged pages into `target` at `at` (one undo step). Returns the new pages. */
export function pastePages(target: Doc, at: number): PageRef[] {
  const src = dragSource;
  dragSource = null;
  dragUids = [];
  if (!src || src.doc === target || target.kind !== 'pdf') return [];
  let made: PageRef[] = [];
  edit(target, () => (made = copyPages(src.doc, target, src.uids, at)), true);
  if (!made.length) target.undo.pop();
  else target.sel = made.map((p) => p.uid);
  return made;
}

export const pagesToast = (n: number, name: string) => toast(`Copied ${n === 1 ? '1 page' : `${n} pages`} to “${name}”. Ctrl+Z there to undo.`);

export function showTab(t: Tab) {
  tab = t;
  togglePanel(true);
  render();
}

export function togglePanel(force?: boolean) {
  const shell = $('#shell');
  const open = force ?? shell.classList.contains('no-side');
  shell.classList.toggle('no-side', !open);
  $('#btn-sidebar').setAttribute('aria-pressed', String(open));
}

function render() {
  const d = app.active;
  side.replaceChildren();
  if (!d) return;
  if (d.kind === 'image') return renderAdjust(d);
  const seg = h(
    'div',
    { class: 'seg', role: 'tablist' },
    ...(['pages', 'contents', 'marks'] as Tab[]).map((t) =>
      h(
        'button',
        {
          class: tab === t ? 'on' : '',
          role: 'tab',
          'aria-selected': String(tab === t),
          tabindex: tab === t ? 0 : -1,
          type: 'button',
          onclick: () => ((tab = t), render()),
          onkeydown: (e: KeyboardEvent) => sideTabKey(e, t),
        },
        { pages: 'Pages', contents: 'Contents', marks: 'Marks' }[t],
      ),
    ),
  );
  const body = h('div', { class: 'side-body', role: 'tabpanel', 'aria-label': { pages: 'Pages', contents: 'Contents', marks: 'Marks' }[tab] });
  side.append(seg, body);
  if (tab === 'pages') renderPages(d, body);
  else if (tab === 'contents') void renderContents(d, body);
  else renderMarks(d, body);
}

/** Left and Right switch between the sidebar's Pages, Contents and Marks tabs. */
function sideTabKey(e: KeyboardEvent, t: Tab) {
  const order: Tab[] = ['pages', 'contents', 'marks'];
  const i = order.indexOf(t);
  const to = e.key === 'ArrowRight' ? (i + 1) % 3 : e.key === 'ArrowLeft' ? (i + 2) % 3 : e.key === 'Home' ? 0 : e.key === 'End' ? 2 : -1;
  if (to < 0) return;
  e.preventDefault();
  e.stopPropagation();
  tab = order[to];
  render();
  side.querySelector<HTMLElement>('.seg [aria-selected="true"]')?.focus();
}

function renderPages(d: Doc, body: HTMLElement) {
  const list = h('div', { class: 'thumbs', role: 'listbox', 'aria-label': 'Pages', 'aria-multiselectable': 'true' });
  d.pages.forEach((p, i) => list.append(thumb(d, p, i)));
  list.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = canTakePages(e, d) ? 'copy' : 'move';
    const el = (e.target as HTMLElement).closest('.th') as HTMLElement | null;
    list.querySelectorAll('.drop-before,.drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after'));
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.classList.add(e.clientY < r.top + r.height / 2 ? 'drop-before' : 'drop-after');
  });
  list.addEventListener('focusin', (e) => {
    const th = (e.target as HTMLElement).closest('.th');
    if (!th) return;
    list.querySelectorAll<HTMLElement>('.th').forEach((x) => (x.tabIndex = x === th ? 0 : -1));
  });
  list.addEventListener('dragleave', (e) => {
    if (e.relatedTarget && list.contains(e.relatedTarget as Node)) return;
    list.querySelectorAll('.drop-before,.drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after'));
  });
  list.addEventListener('drop', (e) => {
    e.preventDefault();
    const el = (e.target as HTMLElement).closest('.th') as HTMLElement | null;
    list.querySelectorAll('.drop-before,.drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after'));
    let at = d.pages.length;
    if (el) {
      const i = d.pages.findIndex((p) => p.uid === el.dataset.uid);
      const r = el.getBoundingClientRect();
      at = e.clientY < r.top + r.height / 2 ? i : i + 1;
    }
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (files.length) return hooks.insertFiles(files, at);
    if (canTakePages(e, d)) {
      const made = pastePages(d, at);
      if (made.length) pagesToast(made.length, d.name);
      return;
    }
    if (dragUids.length) reorder(d, dragUids, at);
    dragUids = [];
  });
  body.append(
    list,
    h(
      'button',
      { class: 'btn wide', type: 'button', onclick: () => $('#file-insert').click() },
      h('span', { html: ic('merge') }),
      'Insert pages from a PDF…',
    ),
  );
  updateState();
}

/**
 * Keys on a page thumbnail. Up/Down/Home/End move between pages (with Shift they extend the selection),
 * Enter or Space selects, Alt+Up/Down moves the selected pages one place (the keyboard way to reorder),
 * and Delete (handled in main.ts) removes them.
 */
function thumbKeys(e: KeyboardEvent, d: Doc, p: PageRef) {
  const i = d.pages.indexOf(p);
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    return select(d, p, i, e as unknown as MouseEvent);
  }
  const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
  if (step && e.altKey) {
    e.preventDefault();
    e.stopPropagation();
    const uids = d.sel.includes(p.uid) ? d.sel : [p.uid];
    const idx = d.pages.map((x, n) => (uids.includes(x.uid) ? n : -1)).filter((n) => n >= 0);
    const at = step < 0 ? idx[0] - 1 : idx[idx.length - 1] + 2;
    if (at < 0 || at > d.pages.length + 1 || (step > 0 && idx[idx.length - 1] >= d.pages.length - 1)) return;
    reorder(d, uids, at);
    side.querySelector<HTMLElement>(`.th[data-uid="${p.uid}"]`)?.focus();
    toast(`Moved to page ${d.pages.indexOf(p) + 1} of ${d.pages.length}.`);
    return;
  }
  const to = step ? i + step : e.key === 'Home' ? 0 : e.key === 'End' ? d.pages.length - 1 : -1;
  if (to < 0 || to >= d.pages.length) return;
  e.preventDefault();
  e.stopPropagation();
  if (e.shiftKey) select(d, d.pages[to], to, e as unknown as MouseEvent);
  side.querySelector<HTMLElement>(`.th[data-uid="${d.pages[to].uid}"]`)?.focus();
}

function thumb(d: Doc, p: PageRef, i: number) {
  const dp = dispPts(p);
  const k = TW / dp.w;
  const cv = h('canvas', { class: 'tc' });
  cv.style.width = `${TW}px`;
  cv.style.height = `${Math.round(dp.h * k)}px`;
  const el = h(
    'div',
    {
      class: 'th',
      role: 'option',
      tabindex: -1,
      draggable: 'true',
      dataset: { uid: p.uid },
      onclick: (e: MouseEvent) => select(d, p, i, e),
      onkeydown: (e: KeyboardEvent) => thumbKeys(e, d, p),
      ondragstart: (e: DragEvent) => {
        if (!d.sel.includes(p.uid)) {
          d.sel = [p.uid];
          updateState();
        }
        dragUids = d.pages.filter((x) => d.sel.includes(x.uid)).map((x) => x.uid);
        dragSource = { doc: d, uids: dragUids };
        e.dataTransfer?.setData('text/plain', 'inkly-pages');
        e.dataTransfer?.setData(PAGES_MIME, String(dragUids.length));
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copyMove';
      },
    },
    h('div', { class: 'mini' }, cv, h('span', { class: 'stamp' })),
    h('span', { class: 'num' }, String(i + 1)),
    h(
      'div',
      // Mouse shortcuts. For the keyboard: Delete removes the page, the toolbar and Page menu rotate it.
      { class: 'th-act', 'aria-hidden': 'true' },
      h('span', { class: 'ib', title: 'Rotate left', 'aria-label': `Rotate page ${i + 1} left`, html: ic('rotL', 16), onclick: (e: Event) => (e.stopPropagation(), rotatePages(d, [p.uid], -1)) }),
      h('span', { class: 'ib', title: 'Rotate right', 'aria-label': `Rotate page ${i + 1} right`, html: ic('rotR', 16), onclick: (e: Event) => (e.stopPropagation(), rotatePages(d, [p.uid], 1)) }),
      h('span', { class: 'ib', title: 'Delete page', 'aria-label': `Delete page ${i + 1}`, html: ic('trash', 16), onclick: (e: Event) => (e.stopPropagation(), deletePages(d, [p.uid])) }),
    ),
  );
  io.observe(el);
  return el;
}

async function paintThumb(el: HTMLElement) {
  const d = app.active;
  const p = d?.pages.find((x) => x.uid === el.dataset.uid);
  const cv = el.querySelector('canvas') as HTMLCanvasElement | null;
  if (!d || !p || !cv) return;
  const key = `${p.uid}|${totalRot(p)}|${d.img ? `${d.img.bright},${d.img.contrast},${d.img.sat},${d.img.bmp.width}` : ''}`;
  if (thumbKey.get(cv) === key) return;
  thumbKey.set(cv, key);
  const dp = dispPts(p);
  const k = (TW / dp.w) * 2;
  const W = Math.round(dp.w * k);
  const H = Math.round(dp.h * k);
  try {
    if (d.kind === 'image') {
      cv.width = W;
      cv.height = H;
      drawImageDoc(d, cv.getContext('2d')!, W, H);
      return;
    }
    const page = await d.srcs[p.src].pdf.getPage(p.num);
    const vp = page.getViewport({ scale: k, rotation: totalRot(p) });
    const buf = document.createElement('canvas');
    buf.width = Math.round(vp.width);
    buf.height = Math.round(vp.height);
    await page.render({ canvasContext: buf.getContext('2d')!, viewport: vp }).promise;
    cv.width = buf.width;
    cv.height = buf.height;
    cv.getContext('2d')!.drawImage(buf, 0, 0);
  } catch {
    thumbKey.delete(cv);
  }
}

function select(d: Doc, p: PageRef, i: number, e: MouseEvent) {
  if (e.shiftKey && d.sel.length) {
    const a = d.pages.findIndex((x) => x.uid === d.sel[d.sel.length - 1]);
    const [lo, hi] = [Math.min(a, i), Math.max(a, i)];
    d.sel = d.pages.slice(lo, hi + 1).map((x) => x.uid);
  } else if (e.ctrlKey || e.metaKey) {
    d.sel = d.sel.includes(p.uid) ? d.sel.filter((u) => u !== p.uid) : [...d.sel, p.uid];
  } else {
    d.sel = [p.uid];
  }
  goPage(i);
  emit('sel');
}

function updateState() {
  const d = app.active;
  if (!d) return;
  side.querySelectorAll<HTMLElement>('.th').forEach((el) => {
    const i = d.pages.findIndex((p) => p.uid === el.dataset.uid);
    const p = d.pages[i];
    if (!p) return;
    const on = d.sel.includes(p.uid);
    el.classList.toggle('sel', on);
    el.classList.toggle('cur', i === d.cur);
    el.setAttribute('aria-selected', String(on));
    el.querySelector('.num')!.textContent = String(i + 1);
    const st = el.querySelector('.stamp') as HTMLElement;
    const label = d.exported ? 'Exported' : p.annots.some((a) => a.type === 'redact') ? 'Redacted' : p.annots.some((a) => a.type === 'sig') ? 'Signed' : p.annots.length ? 'Marked' : '';
    el.setAttribute('aria-label', `Page ${i + 1} of ${d.pages.length}${label ? `, ${label.toLowerCase()}` : ''}`);
    // One tab stop for the whole strip: the current page (or the focused one while it has focus).
    if (!side.contains(document.activeElement) || !document.activeElement?.classList.contains('th')) el.tabIndex = i === d.cur ? 0 : -1;
    if (st.textContent !== label && label) {
      st.classList.remove('land');
      void st.offsetWidth;
      st.classList.add('land');
    }
    st.textContent = label;
    st.hidden = !label;
  });
  const cur = side.querySelector<HTMLElement>('.th.cur');
  if (cur && tab === 'pages') {
    const r = cur.getBoundingClientRect();
    const sr = side.getBoundingClientRect();
    if (r.top < sr.top + 40 || r.bottom > sr.bottom - 40) cur.scrollIntoView({ block: 'nearest' });
  }
}

export function targetUids(d: Doc) {
  return d.sel.length ? d.sel : d.pages[d.cur] ? [d.pages[d.cur].uid] : [];
}

export function rotatePages(d: Doc, uids: string[], dir: 1 | -1) {
  edit(
    d,
    () => {
      for (const p of d.pages) {
        if (!uids.includes(p.uid)) continue;
        const dp = dispPts(p);
        rotateAnnots(p.annots, dir, dp.w / dp.h);
        p.rot = (p.rot + dir * 90 + 360) % 360;
      }
    },
    true,
  );
  if (app.selAnnot) app.selAnnot = null;
}

export function deletePages(d: Doc, uids: string[]) {
  if (d.kind === 'image' || uids.length >= d.pages.length) {
    toast('A document needs at least one page. Close the tab instead.', 'error');
    return;
  }
  edit(
    d,
    () => {
      d.pages = d.pages.filter((p) => !uids.includes(p.uid));
      d.sel = d.sel.filter((u) => !uids.includes(u));
      d.cur = Math.min(d.cur, d.pages.length - 1);
    },
    true,
  );
  toast(`${uids.length === 1 ? 'Page' : `${uids.length} pages`} deleted. Ctrl+Z to undo.`);
}

function reorder(d: Doc, uids: string[], at: number) {
  const moving = d.pages.filter((p) => uids.includes(p.uid));
  const before = d.pages.slice(0, at).filter((p) => !uids.includes(p.uid)).length;
  const rest = d.pages.filter((p) => !uids.includes(p.uid));
  const next = [...rest.slice(0, before), ...moving, ...rest.slice(before)];
  if (next.every((p, i) => p === d.pages[i])) return;
  edit(d, () => (d.pages = next), true);
}

async function renderContents(d: Doc, body: HTMLElement) {
  if (outlineFor !== d.id) {
    outlineFor = d.id;
    outlineData = await outlineOf(d);
  }
  if (app.active !== d || tab !== 'contents') return;
  if (!outlineData.length) {
    body.append(h('p', { class: 'hint' }, 'This document has no contents list.'));
    return;
  }
  const build = (items: Outline[]): HTMLElement =>
    h(
      'ul',
      { class: 'tree' },
      ...items.map((it) =>
        h(
          'li',
          {},
          h('button', { class: 'row', type: 'button', disabled: !it.uid, onclick: () => it.uid && goUid(it.uid) }, it.title),
          it.items.length ? build(it.items) : null,
        ),
      ),
    );
  body.append(build(outlineData));
}

const LABEL: Record<Annot['type'], string> = { hl: 'Highlight', ul: 'Underline', st: 'Strikethrough', line: 'Line', arrow: 'Arrow', note: 'Note', stamp: 'Stamp', text: 'Text', rect: 'Rectangle', ellipse: 'Ellipse', pen: 'Drawing', sig: 'Signature', redact: 'Redaction' };

function renderMarks(d: Doc, body: HTMLElement) {
  const groups = d.pages.map((p, i) => ({ p, i })).filter(({ p }) => p.annots.length);
  if (!groups.length) {
    body.append(h('p', { class: 'hint' }, 'No marks yet. Choose Markup in the toolbar to highlight, write, draw or sign.'));
    return;
  }
  for (const { p, i } of groups) {
    body.append(
      h(
        'section',
        { class: 'mk' },
        h('h3', {}, `Page ${i + 1}`),
        ...p.annots.map((a) =>
          h(
            'button',
            {
              class: 'row',
              type: 'button',
              onclick: () => {
                goPage(i);
                app.selAnnot = { uid: p.uid, id: a.id };
                emit('annots');
              },
            },
            a.type === 'text' || a.type === 'note' ? `${LABEL[a.type]}: ${(a.text ?? '').slice(0, 28)}` : a.type === 'stamp' ? `Stamp: ${a.text ?? ''}` : LABEL[a.type],
          ),
        ),
      ),
    );
  }
}

function renderAdjust(d: Doc) {
  const i = d.img!;
  const slider = (label: string, key: 'bright' | 'contrast' | 'sat') => {
    const out = h('output', { class: 'readout' }, String(i[key]));
    const inp = h('input', { type: 'range', min: -100, max: 100, step: 1, value: i[key], 'aria-label': label }) as HTMLInputElement;
    const fill = () => {
      const p = (Number(inp.value) + 100) / 2;
      inp.style.setProperty('--lo', `${Math.min(50, p)}%`);
      inp.style.setProperty('--hi', `${Math.max(50, p)}%`);
    };
    fill();
    inp.addEventListener('input', fill);
    let gesture = false;
    inp.addEventListener('input', () => {
      if (!gesture) {
        gesture = true;
        d.undo.push({ pages: clonePages(d.pages), img: { ...i } });
        d.redo.length = 0;
      }
      i[key] = Number(inp.value);
      out.textContent = String(i[key]);
      d.dirty = true;
      d.exported = false;
      emit('img');
      emit('dirty');
    });
    inp.addEventListener('change', () => (gesture = false));
    return h('label', { class: 'fld' }, h('span', { class: 'lab' }, label, out), inp);
  };
  const sz = outputSize(d);
  const wIn = h('input', { type: 'number', min: 1, max: 20000, value: sz.w, 'aria-label': 'Width in pixels' }) as HTMLInputElement;
  const hIn = h('input', { type: 'number', min: 1, max: 20000, value: sz.h, 'aria-label': 'Height in pixels' }) as HTMLInputElement;
  wIn.addEventListener('change', () => {
    const w = Math.max(1, Math.min(20000, Math.round(Number(wIn.value))));
    edit(d, () => (i.outW = w));
    hIn.value = String(outputSize(d).h);
  });
  hIn.addEventListener('change', () => {
    const w = Math.max(1, Math.min(20000, Math.round((Number(hIn.value) * sz.nw) / sz.nh)));
    edit(d, () => (i.outW = w));
    wIn.value = String(w);
  });
  side.append(
    h(
      'div',
      { class: 'adjust' },
      h('h2', { class: 'sh' }, 'Adjust'),
      slider('Brightness', 'bright'),
      slider('Contrast', 'contrast'),
      slider('Saturation', 'sat'),
      h(
        'button',
        {
          class: 'btn wide',
          type: 'button',
          onclick: () => {
            edit(d, () => Object.assign(i, { bright: 0, contrast: 0, sat: 0 }), true);
          },
        },
        'Reset adjustments',
      ),
      h('h2', { class: 'sh' }, 'Size'),
      h('div', { class: 'dims' }, wIn, h('span', { 'aria-hidden': 'true' }, '×'), hIn, h('span', { class: 'unit' }, 'px')),
      h('p', { class: 'hint' }, `Original ${sz.nw} × ${sz.nh} px. Aspect ratio stays locked.`),
      h('h2', { class: 'sh' }, 'Crop'),
      h('button', { class: 'btn wide', type: 'button', onclick: () => !inCrop() && startCrop() }, h('span', { html: ic('crop') }), 'Crop image'),
    ),
  );
}
