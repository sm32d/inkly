// Themes: built-ins plus community themes installed from .json files.
// Theme files are untrusted input: only whitelisted colour variables are accepted, and they are
// applied as inline custom properties on <html>, never as injected CSS.

export type BuiltIn = 'system' | 'light' | 'dark' | 'black';
export const BUILT_INS: { id: BuiltIn; label: string }[] = [
  { id: 'system', label: 'Match Windows' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'black', label: 'Pure black' },
];

export const THEME_VARS = ['mica', 'panel', 'pop', 'page', 'ink', 'muted', 'line', 'hover', 'acc', 'acc-ink', 'on-acc', 'tint', 'danger'] as const;
export type ThemeVar = (typeof THEME_VARS)[number];

export interface CustomTheme {
  format: 'inkly-theme';
  version: 1;
  id: string;
  name: string;
  author?: string;
  base: 'light' | 'dark';
  vars: Partial<Record<ThemeVar, string>>;
}

const THEME_KEY = 'inkly.theme';
const LIST_KEY = 'inkly.themes';
const MAX_BYTES = 16 * 1024;
const MAX_INSTALLED = 50;
const COLOR = /^(#[0-9a-f]{3,4}|#[0-9a-f]{6}|#[0-9a-f]{8}|(rgb|hsl)a?\(\s*[-\d.%\s,/]+\))$/i;
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const builtInIds: string[] = BUILT_INS.map((b) => b.id);

const root = document.documentElement;

/* ---------- storage ---------- */
function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage may be unavailable */
  }
}

/** Installed themes; each is re-validated on load so a tampered store can't inject anything. */
export function installedThemes(): CustomTheme[] {
  const list = read<unknown[]>(LIST_KEY, []);
  const out: CustomTheme[] = [];
  for (const t of Array.isArray(list) ? list : []) {
    try {
      out.push(validateTheme(t));
    } catch {
      /* drop invalid entries */
    }
  }
  return out;
}
const saveInstalled = (list: CustomTheme[]) => write(LIST_KEY, JSON.stringify(list));

/* ---------- validation ---------- */
/** Throws an Error with a user-readable message when the theme isn't acceptable. */
export function validateTheme(raw: unknown): CustomTheme {
  if (!raw || typeof raw !== 'object') throw new Error('Not a theme file.');
  const t = raw as Record<string, unknown>;
  if (t.format !== 'inkly-theme' || t.version !== 1) throw new Error('Not an Inkly theme (format “inkly-theme”, version 1).');
  if (typeof t.id !== 'string' || !ID.test(t.id)) throw new Error('Theme “id” must be 1-40 characters: lowercase letters, digits, hyphens.');
  if (builtInIds.includes(t.id)) throw new Error(`“${t.id}” is a built-in theme id; choose another.`);
  if (typeof t.name !== 'string' || !t.name.trim() || t.name.length > 40) throw new Error('Theme “name” must be 1-40 characters.');
  if (t.author !== undefined && (typeof t.author !== 'string' || t.author.length > 60)) throw new Error('Theme “author” must be text up to 60 characters.');
  if (t.base !== 'light' && t.base !== 'dark') throw new Error('Theme “base” must be “light” or “dark”.');
  if (!t.vars || typeof t.vars !== 'object' || Array.isArray(t.vars)) throw new Error('Theme needs a “vars” object.');
  const vars: Partial<Record<ThemeVar, string>> = {};
  for (const [k, v] of Object.entries(t.vars as Record<string, unknown>)) {
    if (!(THEME_VARS as readonly string[]).includes(k)) continue; // unknown keys are ignored
    if (typeof v !== 'string' || v.length > 64 || !COLOR.test(v.trim())) throw new Error(`“${k}” isn’t a plain colour (use #rrggbb, rgb() or hsl()).`);
    vars[k as ThemeVar] = v.trim();
  }
  if (!Object.keys(vars).length) throw new Error('Theme sets none of the supported colours.');
  return { format: 'inkly-theme', version: 1, id: t.id, name: t.name.trim(), author: (t.author as string | undefined)?.trim() || undefined, base: t.base, vars };
}

/* ---------- contrast ---------- */
function rgb(c: string): [number, number, number] | null {
  const el = document.createElement('canvas').getContext('2d');
  if (!el) return null;
  el.fillStyle = '#000';
  el.fillStyle = c;
  const s = el.fillStyle; // normalised to #rrggbb or rgba()
  if (s.startsWith('#')) return [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as [number, number, number];
  const m = s.match(/[\d.]+/g);
  return m ? [Number(m[0]), Number(m[1]), Number(m[2])] : null;
}
const lum = ([r, g, b]: [number, number, number]) => {
  const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
function ratio(a: string, b: string): number | null {
  const x = rgb(a), y = rgb(b);
  if (!x || !y) return null;
  const [hi, lo] = [lum(x), lum(y)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}
/** Warnings (not errors) for hard-to-read combinations. Fills omitted vars from the base theme. */
export function contrastWarnings(t: CustomTheme): string[] {
  const base = t.base === 'dark'
    ? { panel: '#15221e', ink: '#e5f1ed', acc: '#3fbfa8', 'on-acc': '#04201a' }
    : { panel: '#f3f8f6', ink: '#10211d', acc: '#17806e', 'on-acc': '#ffffff' };
  const v = { ...base, ...t.vars };
  const out: string[] = [];
  const pairs: [string, string, string][] = [
    ['Text on panels', v.ink, v.panel],
    ['Text on accent buttons', v['on-acc'], v.acc],
  ];
  for (const [label, a, b] of pairs) {
    const r = ratio(a, b);
    if (r !== null && r < 4.5) out.push(`${label} has low contrast (${r.toFixed(1)}:1, aim for 4.5:1).`);
  }
  return out;
}

/* ---------- apply ---------- */
function clearCustom() {
  for (const k of THEME_VARS) root.style.removeProperty(`--${k}`);
  root.style.removeProperty('color-scheme');
}

/** Activates a built-in or installed theme by id; unknown ids fall back to “system”. */
export function applyTheme(id: string, persist = true): string {
  clearCustom();
  const custom = builtInIds.includes(id) ? undefined : installedThemes().find((t) => t.id === id);
  if (custom) {
    root.dataset.theme = custom.id;
    for (const [k, v] of Object.entries(custom.vars)) root.style.setProperty(`--${k}`, v);
    root.style.setProperty('color-scheme', custom.base);
  } else if (id === 'system' || !builtInIds.includes(id)) {
    id = 'system';
    delete root.dataset.theme;
  } else {
    root.dataset.theme = id;
  }
  if (persist) write(THEME_KEY, id);
  return id;
}

export const savedTheme = (): string => {
  try {
    return localStorage.getItem(THEME_KEY) || 'system';
  } catch {
    return 'system';
  }
};
export const curTheme = (): string => root.dataset.theme ?? 'system';

/* ---------- install / remove / export ---------- */
export async function installThemeFile(file: File): Promise<{ theme: CustomTheme; warnings: string[] }> {
  if (file.size > MAX_BYTES) throw new Error('Theme files must be under 16 KB.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error(`${file.name} isn’t valid JSON.`);
  }
  const theme = validateTheme(parsed);
  const list = installedThemes().filter((t) => t.id !== theme.id);
  if (list.length >= MAX_INSTALLED) throw new Error('Too many installed themes; remove some first.');
  saveInstalled([...list, theme]);
  return { theme, warnings: contrastWarnings(theme) };
}

export function removeTheme(id: string) {
  saveInstalled(installedThemes().filter((t) => t.id !== id));
  if (curTheme() === id) applyTheme('system');
}

export const exportThemeBlob = (t: CustomTheme) => new Blob([JSON.stringify(t, null, 2) + '\n'], { type: 'application/json' });
