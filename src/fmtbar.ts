// Floating text-format bar shown while editing a text box or when one is selected.
import { FONTS } from './annot';
import { openColorPicker } from './colors';
import type { Fmt, FontId } from './types';
import { h } from './util';

export type FmtState = Fmt & { color: string };

export interface FmtTarget {
  get(): FmtState;
  set(patch: Partial<FmtState>): void;
  /** Points per 1.0 of the size fraction (the page width in pt). */
  pt: number;
  /** Return focus to the text box after a control that takes it. */
  refocus?(): void;
}

const COLORS: [string, string][] = [
  ['#10211d', 'Black'],
  ['#c62828', 'Red'],
  ['#1d4ed8', 'Blue'],
  ['#17806e', 'Green'],
  ['#8a6d00', 'Amber'],
  ['#6b7280', 'Grey'],
];
const STEPS = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 64, 72, 96];

const ALIGN_PATH = {
  left: 'M3 4h12M3 8h8M3 12h10M3 16h6',
  center: 'M3 4h12M5 8h8M4 12h10M6 16h6',
  right: 'M3 4h12M7 8h8M5 12h10M9 16h6',
};
const lines = (kind: 'left' | 'center' | 'right') =>
  `<svg width="16" height="16" viewBox="0 0 18 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="${ALIGN_PATH[kind]}"/></svg>`;

export function createFmtBar(t: FmtTarget) {
  const el = h('div', { class: 'fmtbar', role: 'toolbar', 'aria-label': 'Text formatting' });
  // Keep the text box focused when pressing buttons.
  el.addEventListener('pointerdown', (e) => {
    if (!(e.target as HTMLElement).closest('select,input')) e.preventDefault();
  });

  const font = h(
    'select',
    { class: 'fb-font', 'aria-label': 'Font' },
    ...(Object.keys(FONTS) as FontId[]).map((k) => h('option', { value: k }, FONTS[k].label)),
  ) as HTMLSelectElement;
  font.addEventListener('change', () => {
    t.set({ font: font.value as FontId });
    t.refocus?.();
  });

  const pt = () => Math.round(t.get().size * t.pt);
  const setPt = (v: number) => {
    t.set({ size: Math.min(300, Math.max(4, v)) / t.pt });
    sync();
  };
  const size = h('input', { class: 'fb-size', type: 'number', min: 4, max: 300, 'aria-label': 'Font size in points' }) as HTMLInputElement;
  size.addEventListener('change', () => {
    setPt(Number(size.value) || pt());
    t.refocus?.();
  });
  size.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      size.dispatchEvent(new Event('change'));
    }
  });
  const step = (dir: 1 | -1) => {
    const cur = pt();
    const next = dir === 1 ? STEPS.find((s) => s > cur) : [...STEPS].reverse().find((s) => s < cur);
    setPt(next ?? cur + dir);
  };

  const btn = (label: string, inner: string, run: () => void, cls = '') => {
    const b = h('button', { class: `fb-btn ${cls}`, type: 'button', title: label, 'aria-label': label, html: inner });
    b.addEventListener('click', run);
    return b;
  };
  const toggle = (k: 'bold' | 'italic' | 'ul') => () => {
    t.set({ [k]: !t.get()[k] });
    sync();
  };
  const bB = btn('Bold (Ctrl+B)', '<b>B</b>', toggle('bold'), 'tg');
  const bI = btn('Italic (Ctrl+I)', '<i>I</i>', toggle('italic'), 'tg');
  const bU = btn('Underline (Ctrl+U)', '<u>U</u>', toggle('ul'), 'tg');
  const al = (['left', 'center', 'right'] as const).map((k) =>
    btn(`Align ${k}`, lines(k), () => {
      t.set({ align: k });
      sync();
    }, 'tg'),
  );
  const sw = COLORS.map(([c, n]) =>
    btn(n, '', () => {
      t.set({ color: c });
      sync();
    }, 'fb-sw'),
  );
  sw.forEach((b, i) => (b.style.background = COLORS[i][0]));
  const more: HTMLButtonElement = btn(
    'More colours',
    '',
    () =>
      openColorPicker(more, t.get().color, (c) => {
        t.set({ color: c });
        sync();
        t.refocus?.();
      }),
    'fb-sw more',
  );
  sw.push(more);

  const sep = () => h('span', { class: 'fb-sep', 'aria-hidden': 'true' });
  el.append(
    font,
    btn('Smaller', '−', () => step(-1)),
    size,
    btn('Larger', '+', () => step(1)),
    sep(),
    bB,
    bI,
    bU,
    sep(),
    ...al,
    sep(),
    ...sw,
  );

  function sync() {
    const s = t.get();
    font.value = s.font;
    if (document.activeElement !== size) size.value = String(pt());
    bB.setAttribute('aria-pressed', String(s.bold));
    bI.setAttribute('aria-pressed', String(s.italic));
    bU.setAttribute('aria-pressed', String(s.ul));
    (['left', 'center', 'right'] as const).forEach((k, i) => al[i].setAttribute('aria-pressed', String(s.align === k)));
    const known = COLORS.some(([c]) => c.toLowerCase() === s.color.toLowerCase());
    sw.forEach((b, i) => b.setAttribute('aria-pressed', String(i < COLORS.length ? COLORS[i][0].toLowerCase() === s.color.toLowerCase() : !known)));
    more.title = known ? 'More colours' : `More colours (current ${s.color.toUpperCase()})`;
  }
  sync();
  return { el, sync, toggle };
}
