// Office-style colour picker: theme grid, standard colours, recents, and a hex field.
import { h } from './util';

const hsl = (hh: number, s: number, l: number) => {
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + hh / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * c)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
};

const GREYS = [100, 92, 80, 65, 50, 38, 28, 18, 10, 0].map((l) => hsl(0, 0, l));
const HUES = [0, 28, 48, 95, 150, 178, 205, 225, 265, 320];
const SHADES: [number, number][] = [
  [92, 85],
  [80, 78],
  [64, 72],
  [48, 74],
  [32, 78],
];
export const THEME_GRID: string[][] = [GREYS, ...SHADES.map(([l, s]) => HUES.map((hu) => hsl(hu, s, l)))];
export const STANDARD = ['#8b0000', '#e11d1d', '#f59e0b', '#ffe84d', '#7bd35c', '#16a34a', '#38bdf8', '#2563eb', '#1e3a8a', '#7c3aed'];

const RECENT_KEY = 'inkly.recentColors';
export const recentColors = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
  } catch {
    return [];
  }
};
const remember = (c: string) => {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([c, ...recentColors().filter((x) => x !== c)].slice(0, 10)));
  } catch {
    /* storage may be unavailable */
  }
};

const HEX = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;
export function normHex(v: string): string | null {
  const m = HEX.exec(v.trim());
  if (!m) return null;
  let x = m[1].toLowerCase();
  if (x.length === 3) x = [...x].map((c) => c + c).join('');
  return `#${x}`;
}

let closeCurrent: (() => void) | null = null;

/** Open the picker under `anchor`. Clicks inside never steal focus from a text box being edited. */
export function openColorPicker(anchor: HTMLElement, current: string, onPick: (c: string) => void) {
  closeCurrent?.();
  const pop = h('div', { class: 'colorpop', role: 'dialog', 'aria-label': 'Colours' });
  const close = () => {
    pop.remove();
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', key, true);
    closeCurrent = null;
  };
  const pick = (c: string) => {
    remember(c);
    onPick(c);
    close();
  };
  const outside = (e: Event) => {
    if (!pop.contains(e.target as Node) && !anchor.contains(e.target as Node)) close();
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
  };
  pop.addEventListener('pointerdown', (e) => {
    if (!(e.target as HTMLElement).closest('input')) e.preventDefault();
  });

  const cell = (c: string, name = c) =>
    h('button', {
      class: 'cp-cell',
      type: 'button',
      title: name,
      'aria-label': name,
      'aria-pressed': String(c.toLowerCase() === current.toLowerCase()),
      style: { background: c },
      onclick: () => pick(c),
    });
  const section = (label: string, rows: string[][]) =>
    h('div', { class: 'cp-sec' }, h('p', { class: 'cp-lab' }, label), ...rows.map((r) => h('div', { class: 'cp-row' }, ...r.map((c) => cell(c)))));

  const recent = recentColors();
  const hex = h('input', { class: 'cp-hex', type: 'text', maxlength: 7, spellcheck: 'false', 'aria-label': 'Hex colour', value: current.toUpperCase(), placeholder: '#RRGGBB' }) as HTMLInputElement;
  const apply = () => {
    const c = normHex(hex.value);
    if (c) pick(c);
    else hex.setAttribute('aria-invalid', 'true');
  };
  hex.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') apply();
  });
  hex.addEventListener('input', () => hex.removeAttribute('aria-invalid'));
  const prev = h('span', { class: 'cp-prev', style: { background: current } });

  pop.append(
    section('Theme colours', THEME_GRID),
    section('Standard colours', [STANDARD]),
    ...(recent.length ? [section('Recent', [recent])] : []),
    h('div', { class: 'cp-custom' }, prev, hex, h('button', { class: 'btn', type: 'button', onclick: apply }, 'Apply')),
  );
  document.body.append(pop);
  const r = anchor.getBoundingClientRect();
  const left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8));
  const below = r.bottom + 6;
  const top = below + pop.offsetHeight > innerHeight - 8 ? Math.max(8, r.top - pop.offsetHeight - 6) : below;
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('keydown', key, true);
  closeCurrent = close;
}
