// The toolbars: static icons, the Markup toggle, the markup tools and their colour and width pickers.
import { app, edit, emit, on, setTool } from '../store';
import type { ShapeKind, Tool } from '../types';
import { $, h } from '../util';
import { ic } from '../icons';
import { openColorPicker } from '../colors';
import { menu, popover } from './popover';
import { signMenu } from './signature';
import { stampMenu } from './stamp';
import { syncChrome } from './chrome';

/** Draw the icons into the buttons that index.html leaves empty. */
function paintIcons() {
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
    strike: ['strike', 'Strike'],
    text: ['text', 'Text'],
    shape: ['shape', 'Shape'],
    pen: ['pen', 'Draw'],
    sign: ['sign', 'Sign'],
    form: ['form', 'Type on page'],
    redact: ['redact', 'Redact'],
    note: ['note', 'Note'],
    stamp: ['stamp', 'Stamp'],
  };
  document.querySelectorAll<HTMLElement>('.tool').forEach((b) => {
    const [icon, label] = TOOLS[b.dataset.tool!];
    b.innerHTML = `${ic(icon)}<span>${label}</span>`;
    b.title = label;
    b.setAttribute('aria-label', label);
  });
}

/* ---------- markup mode & tools ---------- */
export function setMarkup(v: boolean) {
  $('#btn-markup').setAttribute('aria-pressed', String(v));
  $('#tools').hidden = !v || !app.active;
  if (!v) setTool('select');
  syncChrome();
}

export function syncTools() {
  document.querySelectorAll<HTMLElement>('.tool').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === app.tool)));
  renderStyles();
  const shapeBtn = document.querySelector<HTMLElement>('[data-tool="shape"]')!;
  shapeBtn.innerHTML = `${ic(SHAPES[app.shape].icon)}<span>${SHAPES[app.shape].label}</span><span class="chev" role="button" aria-label="Choose shape" title="Choose shape">${ic('chevron', 14)}</span>`;
  const signBtn = document.querySelector<HTMLElement>('[data-tool="sign"]')!;
  signBtn.innerHTML = `${ic('sign')}<span>Sign</span>${ic('chevron', 14)}`;
  const stampBtn = document.querySelector<HTMLElement>('[data-tool="stamp"]')!;
  stampBtn.innerHTML = `${ic('stamp')}<span>Stamp</span>${ic('chevron', 14)}`;
}
/** The shapes the Shape tool can draw, as listed in its menu. */
export const SHAPES: Record<ShapeKind, { label: string; icon: string }> = {
  rect: { label: 'Rectangle', icon: 'rectangle' },
  ellipse: { label: 'Ellipse', icon: 'ellipse' },
  line: { label: 'Line', icon: 'line' },
  arrow: { label: 'Arrow', icon: 'arrowUpRight' },
};
const COLORS = ['#10211d', '#c62828', '#1d4ed8', '#17806e'];
const HLCOLORS = ['#ffe84d', '#8be28b', '#ff9ed2', '#7cc7ff'];
const NAMES: Record<string, string> = { '#10211d': 'Black', '#c62828': 'Red', '#1d4ed8': 'Blue', '#17806e': 'Green', '#ffe84d': 'Yellow', '#8be28b': 'Green highlight', '#ff9ed2': 'Pink', '#7cc7ff': 'Blue highlight' };

function renderStyles() {
  const hl = app.tool === 'highlight';
  const styles = $('#styles');
  const widths = $('#widths');
  const hasColor = ['highlight', 'underline', 'strike', 'text', 'shape', 'pen', 'form'].includes(app.tool);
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
    if (d && a && a.type !== 'sig' && a.type !== 'redact' && a.type !== 'note' && a.color !== c) edit(d, () => (a.color = c));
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

export const markupOn = () => $('#btn-markup').getAttribute('aria-pressed') === 'true';

/** Returns a command that switches the markup bar on and picks a tool (for menu items). */
export const useTool = (t: Tool) => () => {
  if (!markupOn()) setMarkup(true);
  setTool(t);
};

function bindTools() {
  document.querySelectorAll<HTMLElement>('.tool').forEach((b) => {
    b.addEventListener('click', (ev) => {
      const t = b.dataset.tool as Tool;
      if (t === 'shape') {
        // The tool itself selects on click; only the arrow opens the shape list.
        if (!(ev.target as HTMLElement).closest('.chev')) return setTool(app.tool === 'shape' ? 'select' : 'shape');
        return popover(b, (close) =>
          menu(
            (Object.keys(SHAPES) as ShapeKind[]).map((k) => ({ label: SHAPES[k].label, icon: SHAPES[k].icon, checked: app.shape === k, run: useShape(k) })),
            close,
          ),
        );
      }
      if (t === 'sign') return signMenu(b);
      if (t === 'stamp') return stampMenu(b);
      setTool(app.tool === t && t !== 'select' ? 'select' : t);
    });
  });
}

/** Returns a command that picks the rectangle or ellipse tool (for menu items). */
export const useShape = (shape: ShapeKind) => () => {
  app.shape = shape;
  useTool('shape')();
  emit('style');
};

export function initToolbar() {
  paintIcons();
  $('#btn-sign-quick').addEventListener('click', (e) => {
    if (!markupOn()) setMarkup(true);
    signMenu(e.currentTarget as HTMLElement);
  });
  $('#btn-markup').addEventListener('click', () => setMarkup(!markupOn()));
  bindTools();
  on('tool', syncTools);
  on('style', syncTools);
  syncTools();
}
