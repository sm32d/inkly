import './style.css';
import { app, activate, edit, emit, loadSigs, on, redo, saveSigs, setTool, undo } from './store';
import type { Doc, Tool } from './types';
import { $, baseName, dialog, h, saveBlob, toast } from './util';
import { ic } from './icons';
import { openColorPicker } from './colors';
import { measureText } from './annot';
import { exportFlattened, exportPdf, insertPdf, openPdf, passwordOf, searchDoc } from './pdfdoc';
import { countFields } from './forms';
import { exportImage, imageToPdf, openImage, outputSize } from './imgdoc';
import { cancelCrop, computeScale, goPage, initStage, inCrop, rebuild, refresh, refreshOcr, resetStage, revealSearch, setZoom, zoomBy } from './view';
import { canTakePages, deletePages, hooks, initSidebar, pagesToast, pastePages, rotatePages, showTab, targetUids, togglePanel } from './sidebar';
import { samplePdf, sampleImage } from './sample';
import { addRecent, forgetRecent, guardClose, handOff, isTauri, launchFiles, mountWindowControls, newWindow, openExternal, pickNative, quitApp, readPaths, recentFiles, type PathFile } from './native';
import { heicToPng, isHeicName } from './heic';
import { printDoc } from './print';
import { pagesNeedingOcr, recognisePages } from './ocr';
import { BUILT_INS, applyTheme, curTheme, exportThemeBlob, installedThemes, installThemeFile, removeTheme, savedTheme } from './themes';
import iconUrl from '../app-icon.svg?url';

/* ---------- static icons ---------- */
const put = (sel: string, icon: string, label?: string, size = 18) => {
  const el = $(sel);
  el.innerHTML = ic(icon, size) + (label ? `<span>${label}</span>` : '');
};
put('#btn-new', 'plus');
put('#btn-sidebar', 'sidebar');
put('#btn-zoom-out', 'zoomOut');
put('#btn-zoom-in', 'zoomIn');
put('#btn-rotl', 'rotL');
put('#btn-rotr', 'rotR');
put('#btn-undo', 'undo');
put('#btn-redo', 'redo');
put('#btn-markup', 'markup', 'Markup');
put('#btn-share', 'share', 'Share');
put('#btn-sign-quick', 'sign', 'Sign');
$('#btn-sign-quick').addEventListener('click', (e) => {
  if ($('#btn-markup').getAttribute('aria-pressed') !== 'true') setMarkup(true);
  signMenu(e.currentTarget as HTMLElement);
});
$('#ic-search').addEventListener('click', () => $<HTMLInputElement>('#search').focus());
put('#empty-open', 'open', 'Open a file');
$('#ic-search').innerHTML = ic('search', 16);
put('#search-prev', 'up', undefined, 16);
put('#search-next', 'down', undefined, 16);
$('#btn-export').innerHTML = `<span>Export</span>${ic('chevron', 16)}`;
$('#btn-zoom').insertAdjacentHTML('beforeend', ic('chevron', 14));

const TOOLS: Record<string, [string, string]> = {
  select: ['cursor', 'Select'],
  highlight: ['highlight', 'Highlight'],
  underline: ['underline', 'Underline'],
  text: ['text', 'Text'],
  shape: ['shape', 'Shape'],
  pen: ['pen', 'Draw'],
  sign: ['sign', 'Sign'],
  form: ['form', 'Type on page'],
};
document.querySelectorAll<HTMLElement>('.tool').forEach((b) => {
  const [icon, label] = TOOLS[b.dataset.tool!];
  b.innerHTML = `${ic(icon)}<span>${label}</span>`;
});

/* ---------- popovers ---------- */
let closePop: (() => void) | null = null;
function popover(anchor: HTMLElement, build: (close: () => void) => HTMLElement, align: 'start' | 'end' = 'start') {
  closePop?.();
  const pop = h('div', { class: 'pop', role: 'menu' });
  const close = () => {
    const hadFocus = pop.contains(document.activeElement);
    pop.remove();
    if (hadFocus) anchor.focus({ preventScroll: true }); // keep the keyboard where it was
    anchor.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', key, true);
    closePop = null;
  };
  const outside = (e: Event) => {
    if (!pop.contains(e.target as Node) && !anchor.contains(e.target as Node)) close();
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
      anchor.focus();
      return;
    }
    if (e.key === 'Tab') return close();
    const cur = document.activeElement as HTMLElement | null;
    if (!cur || !pop.contains(cur)) return;
    // Up, Down, Home and End walk the items of the menu the focus is in (submenus have their own list).
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      const box = (cur.closest('.menu') ?? pop.querySelector('.menu')) as HTMLElement;
      const list = [...box.querySelectorAll<HTMLElement>(':scope > button:not([disabled]), :scope > .msub > button')];
      if (!list.length) return;
      const i = list.indexOf(cur);
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : e.key === 'ArrowDown' ? (i + 1) % list.length : (i - 1 + list.length) % list.length;
      e.preventDefault();
      e.stopPropagation();
      list[to].focus();
      return;
    }
    // In the menu bar, Left and Right move to the neighbouring menu.
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && anchor.classList.contains('mb')) {
      if (e.key === 'ArrowRight' && cur.hasAttribute('aria-haspopup')) return; // opens its own submenu
      if (e.key === 'ArrowLeft' && cur.closest('.sub')) return; // closes its own submenu
      const mbs = [...anchor.parentElement!.querySelectorAll<HTMLElement>('.mb')];
      const next = mbs[(mbs.indexOf(anchor) + (e.key === 'ArrowRight' ? 1 : mbs.length - 1)) % mbs.length];
      e.preventDefault();
      e.stopPropagation();
      next.click();
    }
  };
  pop.append(build(close));
  document.body.append(pop);
  const r = anchor.getBoundingClientRect();
  const left = align === 'end' ? r.right - pop.offsetWidth : r.left;
  pop.style.left = `${Math.max(8, Math.min(left, innerWidth - pop.offsetWidth - 8))}px`;
  pop.style.top = `${r.bottom + 6}px`;
  anchor.setAttribute('aria-expanded', 'true');
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('keydown', key, true);
  closePop = close;
  (pop.querySelector('button:not([disabled])') as HTMLElement | null)?.focus();
}

interface MenuItem {
  label: string;
  icon?: string;
  kbd?: string;
  checked?: boolean;
  disabled?: boolean;
  sep?: boolean;
  sub?: MenuItem[];
  run?: () => void;
}
function menu(items: MenuItem[], close: () => void, cls = 'menu'): HTMLElement {
  return h(
    'div',
    { class: cls },
    ...items.map((it) => {
      if (it.sub) {
        const sub = menu(it.sub, close, 'menu sub');
        const trigger = h(
          'button',
          { type: 'button', role: 'menuitem', 'aria-haspopup': 'menu', onkeydown: (e: KeyboardEvent) => e.key === 'ArrowRight' && (sub.querySelector('button') as HTMLElement | null)?.focus() },
          h('span', { class: 'mi' }),
          h('span', { class: 'ml' }, it.label),
          h('span', { class: 'mi', html: ic('chevron', 16), style: { transform: 'rotate(-90deg)' } }),
        );
        const wrap = h('div', { class: 'msub' }, trigger, sub);
        wrap.addEventListener('pointerenter', () => {
          const r = wrap.getBoundingClientRect();
          wrap.classList.toggle('flip', r.right + 230 > innerWidth);
        });
        sub.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowLeft') {
            e.stopPropagation();
            trigger.focus();
          }
        });
        return wrap;
      }
      return it.sep
        ? h('hr')
        : h(
            'button',
            {
              type: 'button',
              role: it.checked === undefined ? 'menuitem' : 'menuitemradio',
              'aria-checked': it.checked === undefined ? undefined : String(it.checked),
              disabled: it.disabled,
              onclick: () => {
                close();
                it.run?.();
              },
            },
            h('span', { class: 'mi', html: it.checked ? ic('check', 16) : it.icon ? ic(it.icon, 16) : '' }),
            h('span', { class: 'ml' }, it.label),
            it.kbd ? h('kbd', {}, it.kbd) : null,
          );
    }),
  );
}

/* ---------- opening files ---------- */
const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

async function askPassword(name: string): Promise<string | null> {
  const inp = h('input', { type: 'password', autocomplete: 'off', 'aria-label': 'Password' }) as HTMLInputElement;
  const form = h('form', { onsubmit: (e: Event) => e.preventDefault() }, h('p', {}, `“${name}” is protected. Enter its password to open it.`), inp);
  const r = await dialog('Password needed', form, [
    { label: 'Cancel', value: 'cancel' },
    { label: 'Open', value: 'ok', primary: true },
  ]);
  return r === 'ok' ? inp.value : null;
}

/** Ask for a new password to protect a saved copy (typed twice). Returns null if cancelled. */
async function askNewPassword(): Promise<string | null> {
  const a = h('input', { type: 'password', autocomplete: 'new-password', 'aria-label': 'Password' }) as HTMLInputElement;
  const b = h('input', { type: 'password', autocomplete: 'new-password', 'aria-label': 'Type the password again' }) as HTMLInputElement;
  const msg = h('p', { class: 'hint', role: 'alert' }, '');
  const form = h(
    'form',
    { class: 'expdlg', onsubmit: (e: Event) => e.preventDefault() },
    h('p', {}, 'Anyone opening the saved copy will need this password. Inkly can’t recover it if you forget it.'),
    h('label', { class: 'fld' }, h('span', { class: 'lab' }, 'Password'), a),
    h('label', { class: 'fld' }, h('span', { class: 'lab' }, 'Type it again'), b),
    msg,
  );
  for (;;) {
    const r = await dialog('Save with a password', form, [
      { label: 'Cancel', value: 'cancel' },
      { label: 'Save…', value: 'ok', primary: true },
    ]);
    if (r !== 'ok') return null;
    if (!a.value) msg.textContent = 'Type a password.';
    else if (a.value !== b.value) msg.textContent = 'The two passwords don’t match.';
    else return a.value;
  }
}

/** Find the text on scanned pages (Tools menu). Runs on this PC; the result is saved into exported PDFs as invisible text. */
let ocrRunning = false;
async function runOcr(d: Doc) {
  if (d.kind !== 'pdf' || ocrRunning) return;
  const todo = await pagesNeedingOcr(d);
  if (!todo.length) return toast('Every page already has text, so there is nothing to recognise.');
  ocrRunning = true;
  let stop = false;
  const t = toast(`Recognising text… 0 of ${todo.length} page${todo.length === 1 ? '' : 's'}`, 'info', { sticky: true, onCancel: () => (stop = true) });
  try {
    const found = await recognisePages(d, todo, (n) => t.set(`Recognising text… ${n} of ${todo.length} page${todo.length === 1 ? '' : 's'}`), () => stop);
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
    toast(stop ? `Stopped. Recognised ${found.size} of ${todo.length} pages.` : words ? `Recognised ${words} words on ${found.size} page${found.size === 1 ? '' : 's'}. You can search and select the text now.` : 'No text found on those pages.');
  } catch (e: any) {
    console.error(e);
    toast(`Text recognition failed. ${e?.message ?? ''}`.trim(), 'error');
  } finally {
    t.close();
    ocrRunning = false;
  }
}

async function openFiles(files: File[]) {
  let last: Doc | null = null;
  for (const f of files) {
    try {
      if (isPdf(f)) last = await openPdf(new Uint8Array(await f.arrayBuffer()), f.name, () => askPassword(f.name));
      else if (isHeicName(f)) {
        toast('Converting the HEIC photo…');
        last = await openImage(await heicToPng(f), f.name);
      } else if (f.type.startsWith('image/')) last = await openImage(f, f.name);
      else {
        toast(`“${f.name}” isn’t a PDF or a supported image.`, 'error');
        continue;
      }
      app.docs.push(last);
      if ((f as PathFile).path) addRecent((f as PathFile).path!);
      if (last.kind === 'pdf') {
        const opened = last;
        void countFields(opened).then((n) => n && toast(`This PDF has ${n} fillable field${n === 1 ? '' : 's'}. Click one and type.`));
      }
    } catch (e: any) {
      if (e?.message === 'cancelled') continue;
      toast(`Couldn’t open “${f.name}”. ${isPdf(f) ? 'The PDF may be damaged.' : isHeicName(f) ? 'The HEIC photo may be damaged or use an unsupported encoding.' : 'The image format may not be supported.'}`, 'error');
      console.error(e);
    }
  }
  emit('docs');
  if (last) activate(last);
}

hooks.insertFiles = async (files, at) => {
  const d = app.active;
  if (!d || d.kind !== 'pdf') return;
  const pdfs = files.filter(isPdf);
  if (!pdfs.length) return toast('Only PDFs can be inserted.', 'error');
  d.undo.push({ pages: structuredClone(d.pages), img: undefined });
  d.redo.length = 0;
  let pos = at;
  try {
    for (const f of pdfs) {
      const pages = await insertPdf(d, new Uint8Array(await f.arrayBuffer()), f.name, pos, () => askPassword(f.name));
      pos += pages.length;
    }
    d.dirty = true;
    d.exported = false;
    emit('pages');
    emit('dirty');
    toast(`Inserted ${pos - at} page${pos - at === 1 ? '' : 's'}.`);
  } catch (e: any) {
    d.undo.pop();
    if (e?.message !== 'cancelled') toast('Couldn’t insert that PDF.', 'error');
  }
};

const fileOpen = $<HTMLInputElement>('#file-open');
const fileInsert = $<HTMLInputElement>('#file-insert');
// The desktop app uses Windows' own Open dialog so it learns each file's path for "Open recent".
const pickFiles = () => {
  if (!isTauri) return fileOpen.click();
  void pickNative()
    .then((fs) => (fs.length ? openFiles(fs) : undefined))
    .catch((e) => toast(`Couldn’t open that file. ${e?.message ?? e}`, 'error'));
};
async function openRecent(path: string) {
  try {
    await openFiles(await readPaths([path]));
  } catch {
    forgetRecent(path);
    toast('That file has moved or been deleted, so it was removed from the list.', 'error');
  }
}
fileOpen.addEventListener('change', () => {
  void openFiles(Array.from(fileOpen.files ?? []));
  fileOpen.value = '';
});
fileInsert.addEventListener('change', () => {
  const d = app.active;
  if (d) {
    const last = Math.max(-1, ...d.sel.map((u) => d.pages.findIndex((p) => p.uid === u)));
    void hooks.insertFiles(Array.from(fileInsert.files ?? []), last >= 0 ? last + 1 : d.pages.length);
  }
  fileInsert.value = '';
});
$('#btn-new').addEventListener('click', pickFiles);
$('#empty-open').addEventListener('click', pickFiles);
$('#empty-sample-pdf').addEventListener('click', async () => openFiles([new File([(await samplePdf()) as BlobPart], 'Lease, 14 Alder St.pdf', { type: 'application/pdf' })]));
$('#empty-sample-img').addEventListener('click', async () => openFiles([new File([await sampleImage()], 'Site plan.png', { type: 'image/png' })]));

let dragDepth = 0;
const veil = $('#dropveil');
window.addEventListener('dragenter', (e) => {
  if (e.dataTransfer?.types.includes('Files')) {
    dragDepth++;
    veil.hidden = false;
  }
});
window.addEventListener('dragleave', () => {
  if (--dragDepth <= 0) {
    dragDepth = 0;
    veil.hidden = true;
  }
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  veil.hidden = true;
  const all = Array.from(e.dataTransfer?.files ?? []);
  const isTheme = (f: File) => /\.json$/i.test(f.name);
  const files = all.filter((f) => !isTheme(f));
  if (all.some(isTheme)) void installThemes(all.filter(isTheme));
  if (files.length && !(e.target as HTMLElement).closest?.('.thumbs')) void openFiles(files);
});

/* ---------- tabs ---------- */
let springTimer = 0;
function clearSpring(el?: HTMLElement) {
  clearTimeout(springTimer);
  springTimer = 0;
  (el ? [el] : Array.from(document.querySelectorAll('.tab.drop-target'))).forEach((t) => t.classList.remove('drop-target'));
}
function tabDragOver(e: DragEvent, d: Doc) {
  if (!canTakePages(e, d)) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  const el = e.currentTarget as HTMLElement;
  el.classList.add('drop-target');
  // Hovering opens the tab, so pages can be dropped at an exact spot in its Pages strip.
  if (!springTimer)
    springTimer = window.setTimeout(() => {
      springTimer = 0;
      clearSpring();
      if (d !== app.active) activate(d);
    }, 700);
}

/** Keys on a tab: arrows and Home/End switch tabs, Delete closes, the Menu key (or Shift+F10) opens its menu. */
function tabKey(e: KeyboardEvent, d: Doc) {
  const i = app.docs.indexOf(d);
  const n = app.docs.length;
  let to = -1;
  if (e.key === 'ArrowRight') to = (i + 1) % n;
  else if (e.key === 'ArrowLeft') to = (i - 1 + n) % n;
  else if (e.key === 'Home') to = 0;
  else if (e.key === 'End') to = n - 1;
  else if (e.key === 'Delete') return e.preventDefault(), e.stopPropagation(), void closeDoc(d);
  else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) return e.preventDefault(), e.stopPropagation(), tabMenu(e.currentTarget as HTMLElement, d);
  if (to < 0) return;
  e.preventDefault();
  e.stopPropagation(); // the page-level Home/End/arrow keys must not also fire
  activate(app.docs[to]);
  (document.querySelector('#tabs .tab.on .tab-main') as HTMLElement | null)?.focus();
}

function renderTabs() {
  const host = $('#tabs');
  host.replaceChildren(
    ...app.docs.map((d) => {
      const on = d === app.active;
      return h(
        'div',
        {
          class: `tab${on ? ' on' : ''}`,
          role: 'presentation',
          oncontextmenu: (e: MouseEvent) => (e.preventDefault(), tabMenu(e.currentTarget as HTMLElement, d)),
          // Pages dragged from another tab: drop on this tab to add them at the end, or hover to open
          // the tab and drop between its thumbnails.
          ondragenter: (e: DragEvent) => tabDragOver(e, d),
          ondragover: (e: DragEvent) => tabDragOver(e, d),
          ondragleave: (e: DragEvent) => {
            const el = e.currentTarget as HTMLElement;
            if (e.relatedTarget && el.contains(e.relatedTarget as Node)) return;
            clearSpring(el);
          },
          ondrop: (e: DragEvent) => {
            const el = e.currentTarget as HTMLElement;
            clearSpring(el);
            if (!canTakePages(e, d)) return;
            e.preventDefault();
            const made = pastePages(d, d.pages.length);
            if (made.length) pagesToast(made.length, d.name);
          },
        },
        h(
          'button',
          {
            class: 'tab-main',
            role: 'tab',
            type: 'button',
            'aria-selected': String(on),
            tabindex: on ? 0 : -1,
            title: d.name,
            onclick: () => activate(d),
            onkeydown: (e: KeyboardEvent) => tabKey(e, d),
            onpointerdown: (e: PointerEvent) => tabDrag(e, d),
            onauxclick: (e: MouseEvent) => e.button === 1 && void closeDoc(d),
          },
          h('span', { html: ic(d.kind === 'pdf' ? 'file' : 'image', 16) }),
          h('span', { class: 'tab-name' }, d.name),
          d.dirty ? h('span', { class: 'dot', title: 'Unsaved changes', 'aria-label': 'Unsaved changes' }) : null,
        ),
        // A mouse shortcut: keyboard users close a tab with Delete or Ctrl+W, so this stays out of the tab order.
        h('button', { class: 'tab-x', type: 'button', tabindex: -1, 'aria-hidden': 'true', title: `Close ${d.name}`, html: ic('close', 14), onclick: () => void closeDoc(d) }),
      );
    }),
  );
}

async function closeDoc(d: Doc) {
  if (d.dirty) {
    const r = await dialog('Close without saving?', h('p', {}, `“${d.name}” has changes that haven’t been exported. They’ll be lost.`), [
      { label: 'Keep open', value: 'cancel', primary: true },
      { label: 'Close anyway', value: 'close', danger: true },
    ]);
    if (r !== 'close') return;
  }
  dropDoc(d);
}

function dropDoc(d: Doc) {
  const i = app.docs.indexOf(d);
  if (i < 0) return;
  app.docs.splice(i, 1);
  emit('docs');
  if (app.active === d) activate(app.docs[Math.min(i, app.docs.length - 1)] ?? null);
}

/** Send a tab to its own window. The document travels as an exported file, so marks stay editable
 *  (PDFs) and the tab only closes here once the new window has been launched. */
async function moveToNewWindow(d: Doc) {
  if (!isTauri) return toast('Moving a tab to its own window needs the Windows app.', 'error');
  try {
    let bytes: Uint8Array;
    let name = d.name;
    if (d.kind === 'image') {
      bytes = new Uint8Array(await (await exportImage(d, 'png', 1)).arrayBuffer());
      name = `${baseName(d.name)}.png`;
    } else {
      try {
        bytes = await exportPdf(d);
      } catch (e: any) {
        if (!/encrypt/i.test(String(e?.message))) throw e;
        bytes = await exportFlattened(d, 2, 0.8);
      }
    }
    await handOff(bytes, name);
    dropDoc(d);
  } catch (e: any) {
    console.error(e);
    toast(`Couldn’t open a new window. ${e?.message ?? ''}`.trim(), 'error');
  }
}

/** Drag a tab down (or off the window) to tear it out into its own window. */
function tabDrag(e: PointerEvent, d: Doc) {
  if (e.button !== 0 || !isTauri) return;
  const el = e.currentTarget as HTMLElement;
  const sx = e.clientX;
  const sy = e.clientY;
  const far = (ev: PointerEvent) => Math.abs(ev.clientY - sy) > 56 || ev.clientX < 0 || ev.clientX > innerWidth || ev.clientY < 0;
  let dragging = false;
  el.setPointerCapture(e.pointerId);
  const move = (ev: PointerEvent) => {
    if (!dragging && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8) dragging = true;
    if (dragging) el.classList.toggle('tearing', far(ev));
  };
  const up = (ev: PointerEvent) => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    el.classList.remove('tearing');
    if (!dragging) return;
    el.addEventListener('click', (c) => (c.preventDefault(), c.stopImmediatePropagation()), { capture: true, once: true });
    if (ev.type === 'pointerup' && far(ev)) void moveToNewWindow(d);
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}

function tabMenu(anchor: HTMLElement, d: Doc) {
  popover(anchor, (close) =>
    menu(
      [
        { label: 'Move to new window', disabled: !isTauri, run: () => void moveToNewWindow(d) },
        { label: 'Close tab', kbd: 'Ctrl+W', run: () => void closeDoc(d) },
      ],
      close,
    ),
  );
}

/* ---------- state sync ---------- */
function syncChrome() {
  const d = app.active;
  const has = !!d;
  $('#empty').hidden = has;
  $('#pages').hidden = !has;
  for (const id of ['btn-zoom-out', 'btn-zoom-in', 'btn-zoom', 'btn-rotl', 'btn-rotr', 'btn-markup', 'btn-sign-quick', 'btn-export', 'search'])
    ($(`#${id}`) as HTMLButtonElement).disabled = !has;
  $('#btn-undo').toggleAttribute('disabled', !d?.undo.length);
  $('#btn-redo').toggleAttribute('disabled', !d?.redo.length);
  $('#shell').classList.toggle('no-doc', !has);
  const sideless = !has;
  $('#side').hidden = sideless;
  if (!has) {
    $('#tools').hidden = true;
    $('#st-page').textContent = '';
    $('#st-zoom').textContent = '';
    $('#st-state').textContent = '';
    document.title = 'Inkly';
    return;
  }
  document.title = `${d.dirty ? '• ' : ''}${d.name} · Inkly`;
  const signed = d.pages.some((p) => p.annots.some((a) => a.type === 'sig'));
  $('#btn-export').firstElementChild!.textContent = signed ? 'Export signed copy' : 'Export';
  $('#zoom-val').textContent = `${Math.round(d.zoom * 100)}%`;
  $('#st-zoom').textContent = `${Math.round(d.zoom * 100)}%`;
  $('#st-page').textContent = d.kind === 'pdf' ? `Page ${d.cur + 1} of ${d.pages.length}` : `${outputSize(d).nw} × ${outputSize(d).nh} px`;
  $('#st-state').textContent = d.dirty ? 'Edited · not exported yet' : d.exported ? 'Exported' : 'No changes';
  $('#btn-rotl').setAttribute('title', d.kind === 'pdf' ? 'Rotate selected pages left' : 'Rotate left');
  $('#btn-rotr').setAttribute('title', d.kind === 'pdf' ? 'Rotate selected pages right' : 'Rotate right');
  $('#btn-share').hidden = !(typeof navigator.canShare === 'function' && typeof navigator.share === 'function');
  const sideBtn = $('#btn-sidebar');
  sideBtn.setAttribute('aria-pressed', String(!$('#shell').classList.contains('no-side')));
}

on('docs', renderTabs);
on('active', () => {
  setMarkup(false);
  resetStage();
  computeScale();
  rebuild();
  renderTabs();
  syncChrome();
});
on('pages', () => {
  rebuild();
  renderTabs();
  syncChrome();
});
on('view', syncChrome);
on('dirty', () => {
  renderTabs();
  syncChrome();
});
on('img', refresh);
on('annots', syncChrome);

/* ---------- markup mode & tools ---------- */
function setMarkup(v: boolean) {
  $('#btn-markup').setAttribute('aria-pressed', String(v));
  $('#tools').hidden = !v || !app.active;
  if (!v) setTool('select');
  syncChrome();
}
$('#btn-markup').addEventListener('click', () => setMarkup($('#btn-markup').getAttribute('aria-pressed') !== 'true'));

function syncTools() {
  document.querySelectorAll<HTMLElement>('.tool').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === app.tool)));
  renderStyles();
  const shapeBtn = document.querySelector<HTMLElement>('[data-tool="shape"]')!;
  shapeBtn.innerHTML = `${ic(app.shape === 'rect' ? 'shape' : 'shape')}<span>${app.shape === 'rect' ? 'Rectangle' : 'Ellipse'}</span><span class="chev" role="button" aria-label="Choose shape" title="Choose shape">${ic('chevron', 14)}</span>`;
  const signBtn = document.querySelector<HTMLElement>('[data-tool="sign"]')!;
  signBtn.innerHTML = `${ic('sign')}<span>Sign</span>${ic('chevron', 14)}`;
}
on('tool', syncTools);
on('style', syncTools);

const COLORS = ['#10211d', '#c62828', '#1d4ed8', '#17806e'];
const HLCOLORS = ['#ffe84d', '#8be28b', '#ff9ed2', '#7cc7ff'];
const NAMES: Record<string, string> = { '#10211d': 'Black', '#c62828': 'Red', '#1d4ed8': 'Blue', '#17806e': 'Green', '#ffe84d': 'Yellow', '#8be28b': 'Green highlight', '#ff9ed2': 'Pink', '#7cc7ff': 'Blue highlight' };

function renderStyles() {
  const hl = app.tool === 'highlight';
  const styles = $('#styles');
  const widths = $('#widths');
  const hasColor = ['highlight', 'underline', 'text', 'shape', 'pen', 'form'].includes(app.tool);
  styles.hidden = !hasColor;
  widths.hidden = !(app.tool === 'shape' || app.tool === 'pen');
  const list = hl ? HLCOLORS : COLORS;
  const cur = hl ? app.hlColor : app.color;
  const applyColor = (c: string) => {
    if (hl) app.hlColor = c;
    else app.color = c;
    // Also recolour the selected mark, as in Preview.
    const s = app.selAnnot;
    const d = app.active;
    const a = s && d?.pages.find((p) => p.uid === s.uid)?.annots.find((x) => x.id === s.id);
    if (d && a && a.type !== 'sig' && a.color !== c) edit(d, () => (a.color = c));
    emit('style');
  };
  const custom = !list.some((c) => c.toLowerCase() === cur.toLowerCase());
  const swatch = (c: string, name: string) =>
    h('button', { class: 'sw', type: 'button', role: 'radio', 'aria-checked': String(c.toLowerCase() === cur.toLowerCase()), 'aria-label': name, title: name, style: { background: c }, onclick: () => applyColor(c) });
  const more = h('button', { class: 'sw more', type: 'button', 'aria-label': 'More colours', title: 'More colours', onclick: () => openColorPicker(more, cur, applyColor) });
  styles.replaceChildren(...list.map((c) => swatch(c, NAMES[c])), ...(custom ? [swatch(cur, `Custom ${cur.toUpperCase()}`)] : []), more);
  widths.replaceChildren(
    ...[0.0022, 0.0035, 0.0065].map((w, i) =>
      h(
        'button',
        {
          class: 'wd',
          type: 'button',
          role: 'radio',
          'aria-checked': String(app.strokeW === w),
          'aria-label': ['Thin', 'Medium', 'Thick'][i],
          title: ['Thin', 'Medium', 'Thick'][i],
          onclick: () => {
            app.strokeW = w;
            emit('style');
          },
        },
        h('i', { style: { height: `${[1.5, 2.5, 4.5][i]}px` } }),
      ),
    ),
  );
}

document.querySelectorAll<HTMLElement>('.tool').forEach((b) => {
  b.addEventListener('click', (ev) => {
    const t = b.dataset.tool as Tool;
    if (t === 'shape') {
      // The tool itself selects on click; only the arrow opens the shape list.
      if (!(ev.target as HTMLElement).closest('.chev')) return setTool(app.tool === 'shape' ? 'select' : 'shape');
      return popover(b, (close) =>
        menu(
          [
            { label: 'Rectangle', icon: 'shape', checked: app.shape === 'rect', run: () => ((app.shape = 'rect'), setTool('shape'), emit('style')) },
            { label: 'Ellipse', icon: 'shape', checked: app.shape === 'ellipse', run: () => ((app.shape = 'ellipse'), setTool('shape'), emit('style')) },
          ],
          close,
        ),
      );
    }
    if (t === 'sign') return signMenu(b);
    setTool(app.tool === t && t !== 'select' ? 'select' : t);
  });
});

function signMenu(anchor: HTMLElement) {
  popover(anchor, (close) => {
    const sigs = loadSigs();
    const wrap = h('div', { class: 'menu sigmenu' });
    if (sigs.length) {
      wrap.append(h('p', { class: 'mh' }, 'Saved signatures'));
      sigs.forEach((s, i) =>
        wrap.append(
          h(
            'div',
            { class: 'sigrow' },
            h('button', { class: 'sigpick', type: 'button', title: 'Place this signature', onclick: () => ((app.armedSig = s), close(), setTool('sign'), (app.armedSig = s), toast('Click on the page where it should go.')) }, h('img', { src: s, alt: `Signature ${i + 1}` })),
            h('button', { class: 'ib sm', type: 'button', 'aria-label': `Delete signature ${i + 1}`, html: ic('trash', 14), onclick: () => (saveSigs(sigs.filter((_, j) => j !== i)), close(), signMenu(anchor)) }),
          ),
        ),
      );
      wrap.append(h('hr'));
    }
    wrap.append(
      h('button', { type: 'button', role: 'menuitem', onclick: async () => { close(); const s = await signatureFromPhoto(); if (s) { saveSigs([s, ...loadSigs()]); setTool('sign'); app.armedSig = s; toast('Click on the page where it should go.'); } } }, h('span', { class: 'mi', html: ic('image', 16) }), h('span', { class: 'ml' }, 'Use a photo of your signature…')),
      h('button', { type: 'button', role: 'menuitem', onclick: async () => { close(); const s = await signaturePad(); if (s) { saveSigs([s, ...loadSigs()]); setTool('sign'); app.armedSig = s; toast('Click on the page where it should go.'); } } }, h('span', { class: 'mi', html: ic('plus', 16) }), h('span', { class: 'ml' }, 'Create a signature…')),
    );
    return wrap;
  });
}

async function signaturePad(): Promise<string | null> {
  const cv = h('canvas', { class: 'sigpad', width: 1040, height: 340, 'aria-label': 'Draw your signature here' }) as HTMLCanvasElement;
  const ctx = cv.getContext('2d')!;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#14213d';
  let drawing = false;
  let any = false;
  let last: [number, number] | null = null;
  const pt = (e: PointerEvent): [number, number] => {
    const r = cv.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * cv.width, ((e.clientY - r.top) / r.height) * cv.height];
  };
  cv.addEventListener('pointerdown', (e) => {
    drawing = true;
    any = true;
    cv.setPointerCapture(e.pointerId);
    last = pt(e);
    ctx.beginPath();
    ctx.arc(last[0], last[1], 2.5, 0, 7);
    ctx.fillStyle = '#14213d';
    ctx.fill();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drawing || !last) return;
    const p = pt(e);
    ctx.beginPath();
    ctx.moveTo(last[0], last[1]);
    ctx.lineTo(p[0], p[1]);
    ctx.stroke();
    last = p;
  });
  const end = () => (drawing = false);
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  const clear = h('button', { class: 'btn', type: 'button', onclick: () => (ctx.clearRect(0, 0, cv.width, cv.height), (any = false)) }, 'Clear');
  const body = h('div', { class: 'padwrap' }, h('p', {}, 'Draw with a mouse, trackpad, pen or finger.'), h('div', { class: 'padbox' }, cv, h('span', { class: 'padline', 'aria-hidden': 'true' })), clear);
  const r = await dialog('Create a signature', body, [
    { label: 'Cancel', value: 'cancel' },
    { label: 'Use signature', value: 'ok', primary: true },
  ]);
  if (r !== 'ok' || !any) return null;
  return trimToInk(cv);
}

/** Crop a transparent canvas to its visible ink and return it as a PNG data URL. */
function trimToInk(cv: HTMLCanvasElement, pad = 8): string | null {
  const data = cv.getContext('2d')!.getImageData(0, 0, cv.width, cv.height).data;
  let x1 = cv.width, y1 = cv.height, x2 = -1, y2 = -1;
  for (let y = 0; y < cv.height; y++)
    for (let x = 0; x < cv.width; x++)
      if (data[(y * cv.width + x) * 4 + 3] > 8) {
        x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y);
      }
  if (x2 < 0) return null;
  x1 = Math.max(0, x1 - pad); y1 = Math.max(0, y1 - pad); x2 = Math.min(cv.width, x2 + pad); y2 = Math.min(cv.height, y2 + pad);
  const out = document.createElement('canvas');
  out.width = x2 - x1;
  out.height = y2 - y1;
  out.getContext('2d')!.drawImage(cv, x1, y1, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

function pickImage(): Promise<File | null> {
  return new Promise((res) => {
    const inp = h('input', { type: 'file', accept: 'image/*' }) as HTMLInputElement;
    inp.addEventListener('change', () => res(inp.files?.[0] ?? null));
    inp.addEventListener('cancel', () => res(null));
    inp.click();
  });
}

/** Turn a photo of a signature on paper into a transparent signature. */
async function signatureFromPhoto(): Promise<string | null> {
  const file = await pickImage();
  if (!file) return null;
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    toast('That image couldn’t be read.', 'error');
    return null;
  }
  const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k));
  const hh = Math.max(1, Math.round(bmp.height * k));
  const src = document.createElement('canvas');
  src.width = w;
  src.height = hh;
  const sctx = src.getContext('2d', { willReadFrequently: true })!;
  // Transparent PNGs (from signature makers) would read as solid black; lay them on white paper first.
  sctx.fillStyle = '#fff';
  sctx.fillRect(0, 0, w, hh);
  sctx.drawImage(bmp, 0, 0, w, hh);
  const px = sctx.getImageData(0, 0, w, hh).data;
  // Estimate the paper's brightness by heavy blur, so uneven phone-photo lighting doesn't matter.
  const bg = document.createElement('canvas');
  bg.width = w;
  bg.height = hh;
  const bctx = bg.getContext('2d', { willReadFrequently: true })!;
  bctx.filter = `blur(${Math.round(Math.max(w, hh) / 18)}px)`;
  bctx.drawImage(src, 0, 0);
  const bpx = bctx.getImageData(0, 0, w, hh).data;
  const lum = (d: Uint8ClampedArray, i: number) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

  const out = document.createElement('canvas');
  out.width = w;
  out.height = hh;
  const octx = out.getContext('2d')!;
  const render = (thr: number) => {
    const img = octx.createImageData(w, hh);
    for (let i = 0; i < px.length; i += 4) {
      const rel = lum(px, i) / Math.max(40, lum(bpx, i));
      const a = Math.max(0, Math.min(1, (thr - rel) / 0.14));
      img.data[i] = 0x14;
      img.data[i + 1] = 0x21;
      img.data[i + 2] = 0x3d;
      img.data[i + 3] = Math.round(a * 255);
    }
    octx.putImageData(img, 0, 0);
  };
  const slider = h('input', { type: 'range', min: 50, max: 95, value: 80, 'aria-label': 'Ink sensitivity' }) as HTMLInputElement;
  const prev = h('canvas', { class: 'photoprev', width: w, height: hh, 'aria-label': 'Signature preview' }) as HTMLCanvasElement;
  const paint = () => {
    render(Number(slider.value) / 100);
    const c = prev.getContext('2d')!;
    c.clearRect(0, 0, w, hh);
    c.drawImage(out, 0, 0);
  };
  slider.addEventListener('input', paint);
  paint();
  const body = h(
    'div',
    { class: 'padwrap' },
    h('p', {}, 'Sign on plain white paper in good light and photograph it straight on. Adjust until the ink is clean.'),
    h('div', { class: 'padbox photobox' }, prev),
    h('label', { class: 'fld' }, h('span', { class: 'lab' }, 'Ink sensitivity'), slider),
  );
  const r = await dialog('Signature from a photo', body, [
    { label: 'Cancel', value: 'cancel' },
    { label: 'Use signature', value: 'ok', primary: true },
  ]);
  if (r !== 'ok') return null;
  render(Number(slider.value) / 100);
  const data = trimToInk(out);
  if (!data) toast('No ink was found. Try raising the sensitivity.', 'error');
  return data;
}

/* ---------- zoom, view, rotate, undo ---------- */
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

function setMode(m: 'cont' | 'single') {
  const d = app.active;
  if (!d) return;
  d.mode = m;
  refresh();
  goPage(d.cur, false);
  emit('view');
}

const rotate = (dir: 1 | -1) => {
  const d = app.active;
  if (d) rotatePages(d, d.kind === 'image' ? [d.pages[0].uid] : targetUids(d), dir);
};
$('#btn-rotl').addEventListener('click', () => rotate(-1));
$('#btn-rotr').addEventListener('click', () => rotate(1));
$('#btn-undo').addEventListener('click', () => app.active && undo(app.active));
$('#btn-redo').addEventListener('click', () => app.active && redo(app.active));
$('#btn-sidebar').addEventListener('click', () => togglePanel());

/* ---------- search ---------- */
const searchEl = $<HTMLInputElement>('#search');
let searchTimer = 0;
async function runSearch() {
  const d = app.active;
  const q = searchEl.value.trim();
  if (!d || d.kind !== 'pdf') return;
  const { hits, total } = await searchDoc(d, q);
  app.search = { q, hits, i: hits.length ? 0 : -1, total };
  updateSearchUi();
  emit('search');
  revealSearch();
}
/** Move to the next or previous occurrence of the word, wrapping around, across pages. */
function stepSearch(dir: 1 | -1) {
  const s = app.search;
  if (!s.total) return;
  s.i = (s.i + dir + s.total) % s.total;
  updateSearchUi();
  emit('search');
  revealSearch();
}
function updateSearchUi() {
  const s = app.search;
  const some = s.total > 0;
  $('#search-prev').hidden = $('#search-next').hidden = !some;
  $('#search-count').textContent = !s.q ? '' : some ? `${s.i + 1} of ${s.total}` : 'No matches';
}
searchEl.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = window.setTimeout(runSearch, 220);
});
searchEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    stepSearch(e.shiftKey ? -1 : 1);
  } else if (e.key === 'Escape') {
    searchEl.value = '';
    void runSearch();
    $('#stage').focus();
  }
});
$('#search-prev').addEventListener('click', () => stepSearch(-1));
$('#search-next').addEventListener('click', () => stepSearch(1));
on('active', () => {
  searchEl.value = '';
  updateSearchUi();
});

/* ---------- export ---------- */
async function guard<T>(label: string, fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch (e: any) {
    console.error(e);
    toast(`${label} failed. ${e?.message ? e.message : ''}`.trim(), 'error');
  }
}

const markExported = (d: Doc) => {
  d.exported = true;
  d.dirty = false;
  emit('dirty');
};

async function savePdf(d: Doc, opts: { smaller?: boolean; selected?: boolean; locked?: boolean; protect?: boolean; plain?: boolean } = {}) {
  const base = baseName(d.name);
  // undefined keeps the password the file was opened with; a string sets a new one; null saves without one.
  let password: string | null | undefined = opts.plain ? null : undefined;
  if (opts.protect) {
    const pw = await askNewPassword();
    if (pw === null) return;
    password = pw;
  }
  const bytes = await guard('Exporting', async () => {
    if (d.kind === 'image') return imageToPdf(d);
    if (opts.smaller) {
      toast('Making a smaller copy. Text won’t be selectable in it.');
      const flat = await exportFlattened(d);
      const orig = d.srcs.reduce((n, s) => n + s.bytes.length, 0);
      if (flat.length >= orig * 0.9) {
        toast('This PDF is already small, so a flattened copy would be larger. Nothing was saved.', 'error');
        return undefined;
      }
      return flat;
    }
    try {
      return await exportPdf(d, opts.selected ? d.sel : undefined, { locked: opts.locked, password });
    } catch (e: any) {
      if (/encrypt/i.test(String(e?.message))) {
        toast('Couldn’t copy this protected PDF as it is, so it’s being saved as a flattened copy.');
        return exportFlattened(d, 2, 0.8);
      }
      throw e;
    }
  });
  if (!bytes) return;
  const ok = await saveBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${base}${opts.smaller ? '-smaller' : opts.selected ? '-selection' : '-edited'}.pdf`, { 'application/pdf': ['.pdf'] });
  if (ok) {
    if (!opts.selected) markExported(d);
    toast(password ? 'Saved with the new password.' : password === undefined && passwordOf(d) ? 'Saved. It keeps its password.' : 'Saved.');
  }
}

async function saveImage(d: Doc) {
  const i = d.img!;
  const fmtSel = h('select', { 'aria-label': 'Format' }, ...(['png', 'jpeg', 'webp'] as const).map((f) => h('option', { value: f, selected: i.fmt === f }, f === 'jpeg' ? 'JPEG' : f.toUpperCase()))) as HTMLSelectElement;
  const q = h('input', { type: 'range', min: 40, max: 100, value: Math.round(i.quality * 100), 'aria-label': 'Quality' }) as HTMLInputElement;
  const qOut = h('output', { class: 'readout' }, `${q.value}`);
  const qRow = h('label', { class: 'fld' }, h('span', { class: 'lab' }, 'Quality', qOut), q);
  const sync = () => (qRow.hidden = fmtSel.value === 'png');
  fmtSel.addEventListener('change', sync);
  q.addEventListener('input', () => (qOut.textContent = q.value));
  sync();
  const sz = outputSize(d);
  const body = h('div', { class: 'expdlg' }, h('label', { class: 'fld' }, h('span', { class: 'lab' }, 'Format'), fmtSel), qRow, h('p', { class: 'hint' }, `Saves at ${sz.w} × ${sz.h} px with your adjustments and marks.`));
  const r = await dialog('Save as image', body, [
    { label: 'Cancel', value: 'cancel' },
    { label: 'Save', value: 'ok', primary: true },
  ]);
  if (r !== 'ok') return;
  i.fmt = fmtSel.value as typeof i.fmt;
  i.quality = Number(q.value) / 100;
  const blob = await guard('Exporting', () => exportImage(d, i.fmt, i.quality));
  if (!blob) return;
  const ext = i.fmt === 'jpeg' ? 'jpg' : i.fmt;
  if (await saveBlob(blob, `${baseName(d.name)}-edited.${ext}`, { [`image/${i.fmt}`]: [`.${ext}`] })) {
    markExported(d);
    toast('Saved.');
  }
}

function exportMenu() {
  const d = app.active;
  if (!d) return;
  popover(
    $('#btn-export'),
    (close) =>
      menu(
        d.kind === 'pdf'
          ? [
              { label: 'Save as PDF', icon: 'file', kbd: 'Ctrl+S', run: () => void savePdf(d) },
              { label: 'Save a smaller copy (flattened)', icon: 'file', run: () => void savePdf(d, { smaller: true }) },
              { label: 'Save with a password…', icon: 'file', run: () => void savePdf(d, { protect: true }) },
              ...(passwordOf(d) ? [{ label: 'Save without the password', icon: 'file', run: () => void savePdf(d, { plain: true }) }] : []),
              { label: `Save ${d.sel.length} selected page${d.sel.length === 1 ? '' : 's'}`, icon: 'pages', disabled: !d.sel.length, run: () => void savePdf(d, { selected: true }) },
            ]
          : [
              { label: 'Save as image…', icon: 'image', kbd: 'Ctrl+S', run: () => void saveImage(d) },
              { label: 'Save as PDF', icon: 'file', run: () => void savePdf(d) },
            ],
        close,
      ),
    'end',
  );
}
$('#btn-export').addEventListener('click', exportMenu);
const quickSave = () => {
  const d = app.active;
  if (!d) return;
  if (d.kind === 'image') void saveImage(d);
  else void savePdf(d);
};

$('#btn-share').addEventListener('click', async () => {
  const d = app.active;
  if (!d) return;
  const bytes = d.kind === 'image' ? await imageToPdf(d) : await exportPdf(d);
  const file = new File([bytes as BlobPart], `${baseName(d.name)}.pdf`, { type: 'application/pdf' });
  if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch(() => {});
});

/* ---------- menu bar ---------- */
const markupOn = () => $('#btn-markup').getAttribute('aria-pressed') === 'true';
const useTool = (t: Tool) => () => {
  if (!markupOn()) setMarkup(true);
  setTool(t);
};
const themeFile = h('input', { type: 'file', accept: '.json,application/json', hidden: '' }) as HTMLInputElement;
document.body.append(themeFile);
themeFile.addEventListener('change', () => {
  void installThemes(Array.from(themeFile.files ?? []));
  themeFile.value = '';
});
async function installThemes(files: File[]) {
  for (const f of files) {
    try {
      const { theme, warnings } = await installThemeFile(f);
      applyTheme(theme.id);
      toast(`Installed theme “${theme.name}”.${warnings.length ? ' ' + warnings[0] : ''}`, 'info');
    } catch (e: any) {
      toast(`Couldn’t install ${f.name}: ${e?.message ?? e}`, 'error');
    }
  }
}
async function manageThemes() {
  const list = installedThemes();
  const body = h('div', { class: 'theme-list' });
  if (!list.length) body.append(h('p', {}, 'No custom themes installed. Use View → Themes → Install theme file…'));
  for (const t of list) {
    body.append(
      h('div', { class: 'theme-row' },
        h('span', {}, `${t.name}${t.author ? ` · ${t.author}` : ''}`),
        h('button', { class: 'btn', type: 'button', onclick: () => void saveBlob(exportThemeBlob(t), `${t.id}.json`) }, 'Export'),
        h('button', { class: 'btn danger', type: 'button', onclick: (e: Event) => { removeTheme(t.id); (e.currentTarget as HTMLElement).closest('.theme-row')?.remove(); } }, 'Remove'),
      ),
    );
  }
  await dialog('Manage themes', body, [{ label: 'Close', value: 'ok', primary: true }]);
}

async function shortcutsDialog() {
  const rows: [string, string][] = [
    ['Open a file', 'Ctrl+O'], ['New window', 'Ctrl+Shift+N'], ['Print', 'Ctrl+P'], ['Save', 'Ctrl+S'], ['Close tab', 'Ctrl+W'], ['Find in document', 'Ctrl+F'],
    ['Undo / Redo', 'Ctrl+Z / Ctrl+Y'], ['Zoom in / out', 'Ctrl+= / Ctrl+−'], ['Fit width', 'Ctrl+0'],
    ['Next / previous page', 'PgDn / PgUp'], ['Delete selected mark or page', 'Del'], ['Deselect, leave tool', 'Esc'],
    ['Bold / Italic / Underline (editing text)', 'Ctrl+B / I / U'], ['Finish editing text', 'Ctrl+Enter'],
  ];
  await dialog('Keyboard shortcuts', h('table', { class: 'keys' }, ...rows.map(([a, k]) => h('tr', {}, h('td', {}, a), h('td', {}, h('kbd', {}, k))))), [{ label: 'Close', value: 'ok', primary: true }]);
}

const REPO = 'https://github.com/sm32d/inkly';

async function aboutDialog() {
  const link = (label: string, url: string) =>
    h('a', { href: url, class: 'about-link', onclick: (e: Event) => { e.preventDefault(); void openExternal(url); } }, label);
  const check = h('span', { class: 'about-check', 'aria-hidden': 'true' });
  check.innerHTML = '<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 10.5l3.5 3.5 7.5-8"/></svg>';
  const dlg = h(
    'dialog',
    { class: 'dlg about', 'aria-label': 'About Inkly' },
    h('div', { class: 'about-brand' }, h('img', { src: iconUrl, alt: '', width: 112, height: 112 })),
    h(
      'div',
      { class: 'about-main' },
      h('h2', {}, 'Inkly'),
      h('p', { class: 'about-ver' }, h('span', { class: 'mono-num' }, `Version ${__APP_VERSION__} (64-bit)`), ' · ', link('What’s new', `${REPO}/releases`), ' · ', link('Help', `${REPO}/blob/main/docs/USER_GUIDE.md`)),
      h('div', { class: 'about-status' }, check, h('div', {}, h('b', {}, 'Everything stays on this PC.'), h('p', {}, 'Inkly never connects to the internet, so it doesn’t check for updates. New versions are on the releases page.'))),
      h('p', { class: 'about-text' }, 'A fast, private PDF and image viewer and editor for Windows. Designed and built by ', link('SuMe', 'https://sume.uk'), ', and released as free software under the GNU General Public License v3. Inkly is built on PDF.js, pdf-lib and Tauri.'),
      h(
        'p',
        { class: 'about-links' },
        link('Website', 'https://inkly.sume.uk'),
        link('Source code', REPO),
        link('Report a bug', `${REPO}/issues`),
        link('Licence', `${REPO}/blob/main/LICENSE`),
        link('Third-party software', `${REPO}/blob/main/README.md#third-party-software`),
      ),
      h(
        'div',
        { class: 'about-foot' },
        h('span', {}, 'Copyright © 2026 SuMe. Inkly comes with no warranty.'),
        h('button', { class: 'btn pri', type: 'button', onclick: () => dlg.close() }, 'Close'),
      ),
    ),
  );
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  (dlg.querySelector('.btn.pri') as HTMLElement).focus();
}


function menuTops(): { label: string; items: MenuItem[] }[] {
  const d = app.active;
  const pdf = d?.kind === 'pdf';
  const sel = d?.sel.length ?? 0;
  const hasMark = !!app.selAnnot;
  return [
    {
      label: 'File',
      items: [
        { label: 'Open…', icon: 'open', kbd: 'Ctrl+O', run: pickFiles },
        {
          label: 'Open recent',
          disabled: !recentFiles().length,
          sub: recentFiles().length
            ? [
                ...recentFiles().map((r) => ({ label: r.name, run: () => void openRecent(r.path) })),
                { label: '', sep: true },
                { label: 'Clear recent files', run: () => forgetRecent() },
              ]
            : undefined,
        },
        { label: 'Open sample PDF', icon: 'file', run: () => $('#empty-sample-pdf').click() },
        { label: 'New window', kbd: 'Ctrl+Shift+N', run: () => void newWindow() },
        { label: '', sep: true },
        { label: pdf || !d ? 'Save as PDF' : 'Save as image…', icon: 'file', kbd: 'Ctrl+S', disabled: !d, run: quickSave },
        ...(d?.kind === 'image' ? [{ label: 'Save as PDF', icon: 'file', run: () => void savePdf(d) }] : []),
        { label: 'Save a smaller copy (flattened)', disabled: !pdf, run: () => d && void savePdf(d, { smaller: true }) },
        { label: 'Save with a password…', disabled: !pdf, run: () => d && void savePdf(d, { protect: true }) },
        ...(d && pdf && passwordOf(d) ? [{ label: 'Save without the password', run: () => void savePdf(d, { plain: true }) }] : []),
        { label: `Save ${sel || ''} selected page${sel === 1 ? '' : 's'}`.replace('  ', ' '), disabled: !pdf || !sel, run: () => d && void savePdf(d, { selected: true }) },
        { label: 'Print…', kbd: 'Ctrl+P', disabled: !d, run: () => d && void printDoc(d) },
        { label: '', sep: true },
        { label: 'Move tab to new window', disabled: !d || !isTauri, run: () => d && void moveToNewWindow(d) },
        { label: 'Close tab', kbd: 'Ctrl+W', disabled: !d, run: () => d && void closeDoc(d) },
        { label: 'Exit', run: () => void quitApp() },
      ],
    },
    {
      label: 'Edit',
      items: [
        { label: 'Undo', icon: 'undo', kbd: 'Ctrl+Z', disabled: !d?.undo.length, run: () => d && undo(d) },
        { label: 'Redo', icon: 'redo', kbd: 'Ctrl+Y', disabled: !d?.redo.length, run: () => d && redo(d) },
        { label: '', sep: true },
        {
          label: 'Delete selected mark',
          kbd: 'Del',
          disabled: !hasMark,
          run: () => {
            const s = app.selAnnot;
            const p = d?.pages.find((x) => x.uid === s?.uid);
            if (d && p && s) {
              edit(d, () => (p.annots = p.annots.filter((a) => a.id !== s.id)));
              app.selAnnot = null;
              emit('annots');
            }
          },
        },
        { label: 'Select all pages', disabled: !pdf, run: () => d && ((d.sel = d.pages.map((p) => p.uid)), emit('sel')) },
        { label: '', sep: true },
        { label: 'Find…', icon: 'search', kbd: 'Ctrl+F', disabled: !d, run: () => (searchEl.focus(), searchEl.select()) },
      ],
    },
    {
      label: 'View',
      items: [
        { label: 'Show sidebar', checked: !$('#shell').classList.contains('no-side'), disabled: !d, run: () => togglePanel() },
        { label: 'Pages', disabled: !pdf, run: () => showTab('pages') },
        { label: 'Contents', disabled: !pdf, run: () => showTab('contents') },
        { label: 'Marks', disabled: !pdf, run: () => showTab('marks') },
        { label: '', sep: true },
        { label: 'Zoom in', icon: 'zoomIn', kbd: 'Ctrl+=', disabled: !d, run: () => zoomBy(1.2) },
        { label: 'Zoom out', icon: 'zoomOut', kbd: 'Ctrl+−', disabled: !d, run: () => zoomBy(1 / 1.2) },
        { label: 'Actual size', disabled: !d, run: () => setZoom(1) },
        { label: 'Fit width', kbd: 'Ctrl+0', disabled: !d, run: () => setZoom('fit') },
        { label: '', sep: true },
        { label: 'Continuous scroll', checked: d?.mode === 'cont', disabled: !pdf, run: () => setMode('cont') },
        { label: 'One page at a time', checked: d?.mode === 'single', disabled: !pdf, run: () => setMode('single') },
        { label: '', sep: true },
        {
          label: 'Theme',
          sub: [
            ...BUILT_INS.map((b) => ({ label: b.label, checked: curTheme() === b.id, run: () => applyTheme(b.id) })),
            ...(installedThemes().length ? [{ label: '', sep: true }] : []),
            ...installedThemes().map((t) => ({ label: t.name, checked: curTheme() === t.id, run: () => applyTheme(t.id) })),
            { label: '', sep: true },
            { label: 'Install theme file…', run: () => themeFile.click() },
            { label: 'Manage themes…', run: () => void manageThemes() },
          ],
        },
      ],
    },
    {
      label: 'Page',
      items: [
        { label: pdf ? 'Rotate left' : 'Rotate image left', icon: 'rotL', disabled: !d, run: () => rotate(-1) },
        { label: pdf ? 'Rotate right' : 'Rotate image right', icon: 'rotR', disabled: !d, run: () => rotate(1) },
        { label: 'Delete selected pages', disabled: !pdf || !sel, kbd: 'Del', run: () => d && deletePages(d, d.sel) },
        { label: 'Insert pages from a PDF…', icon: 'pages', disabled: !pdf, run: () => fileInsert.click() },
        { label: '', sep: true },
        { label: 'First page', kbd: 'Home', disabled: !pdf, run: () => goPage(0) },
        { label: 'Previous page', kbd: 'PgUp', disabled: !pdf, run: () => d && goPage(d.cur - 1) },
        { label: 'Next page', kbd: 'PgDn', disabled: !pdf, run: () => d && goPage(d.cur + 1) },
        { label: 'Last page', kbd: 'End', disabled: !pdf, run: () => d && goPage(d.pages.length - 1) },
      ],
    },
    {
      label: 'Tools',
      items: [
        { label: 'Markup toolbar', checked: markupOn(), disabled: !d, run: () => setMarkup(!markupOn()) },
        { label: '', sep: true },
        { label: 'Select', icon: 'cursor', checked: markupOn() && app.tool === 'select', disabled: !d, run: useTool('select') },
        { label: 'Highlight', icon: 'highlight', disabled: !pdf, run: useTool('highlight') },
        { label: 'Underline', icon: 'underline', disabled: !pdf, run: useTool('underline') },
        { label: 'Text box', icon: 'text', disabled: !d, run: useTool('text') },
        { label: 'Rectangle', icon: 'shape', disabled: !d, run: () => ((app.shape = 'rect'), useTool('shape')(), emit('style')) },
        { label: 'Ellipse', icon: 'shape', disabled: !d, run: () => ((app.shape = 'ellipse'), useTool('shape')(), emit('style')) },
        { label: 'Draw', icon: 'pen', disabled: !d, run: useTool('pen') },
        { label: 'Type on page', icon: 'form', disabled: !pdf, run: useTool('form') },
        { label: 'Sign…', icon: 'sign', disabled: !d, run: () => $('#btn-sign-quick').click() },
        { label: '', sep: true },
        { label: 'Recognise text in scans (OCR)', icon: 'search', disabled: !pdf, run: () => d && void runOcr(d) },
      ],
    },
    {
      label: 'Help',
      items: [
        { label: 'Keyboard shortcuts', run: () => void shortcutsDialog() },
        { label: 'About Inkly', run: () => void aboutDialog() },
      ],
    },
  ];
}

(function mountMenubar() {
  const barEl = $('#menubar');
  const labels = ['File', 'Edit', 'View', 'Page', 'Tools', 'Help'];
  const open = (btn: HTMLElement) => {
    const top = menuTops().find((t) => t.label === btn.textContent)!;
    popover(btn, (close) => menu(top.items, close));
  };
  for (const l of labels) {
    const b = h('button', { class: 'mb', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, l);
    b.addEventListener('click', () => (b.getAttribute('aria-expanded') === 'true' ? closePop?.() : open(b)));
    b.addEventListener('pointerenter', () => {
      if (barEl.querySelector('[aria-expanded="true"]') && b.getAttribute('aria-expanded') !== 'true') open(b);
    });
    barEl.append(b);
  }
  // Closed menu bar: arrows move between the menus, Down opens one.
  barEl.addEventListener('keydown', (e) => {
    const cur = document.activeElement as HTMLElement;
    const mbs = [...barEl.querySelectorAll<HTMLElement>('.mb')];
    const i = mbs.indexOf(cur);
    if (i < 0) return;
    if (e.key === 'ArrowDown') return e.preventDefault(), cur.click();
    const to = e.key === 'ArrowRight' ? (i + 1) % mbs.length : e.key === 'ArrowLeft' ? (i - 1 + mbs.length) % mbs.length : e.key === 'Home' ? 0 : e.key === 'End' ? mbs.length - 1 : -1;
    if (to >= 0) (e.preventDefault(), mbs[to].focus());
  });
})();
applyTheme(savedTheme());

/* ---------- keyboard ---------- */
document.addEventListener('keydown', (e) => {
  const d = app.active;
  const t = e.target as HTMLElement;
  const typing = t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement;
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (document.querySelector('dialog[open]')) return;
  if (mod && k === 'o') return e.preventDefault(), pickFiles();
  if (mod && e.shiftKey && k === 'n') return e.preventDefault(), void newWindow();
  if (!d) return;
  if (mod && k === 'p') return e.preventDefault(), void printDoc(d);
  if (mod && k === 's') return e.preventDefault(), quickSave();
  if (k === 'f3') return e.preventDefault(), stepSearch(e.shiftKey ? -1 : 1);
  if (mod && k === 'f') return e.preventDefault(), searchEl.focus(), searchEl.select();
  if (mod && k === 'w') return e.preventDefault(), void closeDoc(d);
  if (typing) return;
  if (mod && k === 'z') return e.preventDefault(), e.shiftKey ? redo(d) : undo(d);
  if (mod && k === 'y') return e.preventDefault(), redo(d);
  if (mod && (k === '=' || k === '+')) return e.preventDefault(), zoomBy(1.2);
  if (mod && k === '-') return e.preventDefault(), zoomBy(1 / 1.2);
  if (mod && k === '0') return e.preventDefault(), setZoom('fit');
  if (mod && k === 'a' && d.kind === 'pdf' && t.closest('#side')) return e.preventDefault(), ((d.sel = d.pages.map((p) => p.uid)), emit('sel'));
  if (e.key === 'Escape') {
    if (inCrop()) return cancelCrop();
    if (app.selAnnot) return (app.selAnnot = null), emit('annots');
    if (app.tool !== 'select') return setTool('select');
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (app.selAnnot) {
      const sel = app.selAnnot;
      const p = d.pages.find((x) => x.uid === sel.uid);
      if (p) edit(d, () => (p.annots = p.annots.filter((a) => a.id !== sel.id)));
      app.selAnnot = null;
      return e.preventDefault();
    }
    if (t.closest('#side') && d.kind === 'pdf' && d.sel.length) return e.preventDefault(), deletePages(d, d.sel);
  }
  if (!mod && d.kind === 'pdf' && !t.closest('#side')) {
    if (e.key === 'PageDown' || (d.mode === 'single' && e.key === 'ArrowRight')) return e.preventDefault(), goPage(d.cur + 1);
    if (e.key === 'PageUp' || (d.mode === 'single' && e.key === 'ArrowLeft')) return e.preventDefault(), goPage(d.cur - 1);
    if (e.key === 'Home') return e.preventDefault(), goPage(0);
    if (e.key === 'End') return e.preventDefault(), goPage(d.pages.length - 1);
  }
});

window.addEventListener('beforeunload', (e) => {
  if (app.docs.some((d) => d.dirty)) e.preventDefault();
});

/* ---------- boot ---------- */
initStage();
initSidebar();
syncTools();
renderTabs();
syncChrome();
if (matchMedia('(max-width: 900px)').matches) togglePanel(false);
// Small hook for demos, screenshots and tests.
(window as any).__inkly = { app, openFiles, edit, emit, setTool, setMarkup, measureText, exportPdf };

// Desktop shell: confirm before closing with unexported edits.
void guardClose(async () => {
  const dirty = app.docs.filter((d) => d.dirty);
  if (!dirty.length) return true;
  const names = dirty.map((d) => `“${d.name}”`).join(', ');
  const r = await dialog(
    'Quit without saving?',
    h('p', {}, `${names} ${dirty.length === 1 ? 'has' : 'have'} changes that haven’t been exported. They’ll be lost.`),
    [
      { label: 'Keep open', value: 'cancel', primary: true },
      { label: 'Quit anyway', value: 'quit', danger: true },
    ],
  );
  return r === 'quit';
}).catch(() => {});

// Desktop shell: caption buttons and files passed at launch.
void mountWindowControls($('#titlebar'));
void launchFiles().then((fs) => { if (fs.length) void openFiles(fs); }).catch((e) => toast(`Couldn’t open the launch file: ${e?.message ?? e}`, 'error'));

// ?sample=pdf or ?sample=image opens a built-in sample, handy for demos and screenshots.
const qs = new URLSearchParams(location.search);
const sample = qs.get('sample') ?? '';
if (qs.get('theme') === 'light' || sample.endsWith('-light')) document.documentElement.dataset.theme = 'light';
else if (qs.get('theme') === 'black' || sample.endsWith('-black')) document.documentElement.dataset.theme = 'black';
if (sample.startsWith('pdf')) $('#empty-sample-pdf').click();
else if (sample.startsWith('image')) $('#empty-sample-img').click();
