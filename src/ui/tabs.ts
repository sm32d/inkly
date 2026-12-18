// The tab strip: rendering, keyboard, closing, dragging pages onto a tab, and tearing a tab out into its own window.
import { app, activate, emit } from '../store';
import type { Doc } from '../types';
import { $, dialog, h, toast } from '../util';
import { ic } from '../icons';
import { canTakePages, pagesToast, pastePages } from '../sidebar';
import { handOff, isTauri } from '../native';
import { serializeDoc } from '../serialize';
import { menu, popover } from './popover';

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

export function renderTabs() {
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

export async function closeDoc(d: Doc) {
  if (d.dirty) {
    const r = await dialog('Close without saving?', h('p', {}, `“${d.name}” has changes that haven’t been exported. They’ll be lost.`), [
      { label: 'Keep open', value: 'cancel', primary: true },
      { label: 'Close anyway', value: 'close', danger: true },
    ]);
    if (r !== 'close') return;
  }
  dropDoc(d);
}

export function dropDoc(d: Doc) {
  const i = app.docs.indexOf(d);
  if (i < 0) return;
  app.docs.splice(i, 1);
  emit('docs');
  if (app.active === d) activate(app.docs[Math.min(i, app.docs.length - 1)] ?? null);
}

/** Send a tab to its own window. The document travels as an exported file, so marks stay editable
 *  (PDFs) and the tab only closes here once the new window has been launched. */
export async function moveToNewWindow(d: Doc) {
  if (!isTauri) return toast('Moving a tab to its own window needs the Windows app.', 'error');
  try {
    const { bytes, name } = await serializeDoc(d);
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
