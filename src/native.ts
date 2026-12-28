// Desktop (Tauri) integration. Everything here is a no-op in a plain browser.
import { h } from './util';

export const isTauri = '__TAURI_INTERNALS__' in window;

const mime = (n: string) =>
  /\.pdf$/i.test(n) ? 'application/pdf'
  : /\.png$/i.test(n) ? 'image/png'
  : /\.jpe?g$/i.test(n) ? 'image/jpeg'
  : /\.webp$/i.test(n) ? 'image/webp'
  : /\.gif$/i.test(n) ? 'image/gif'
  : /\.bmp$/i.test(n) ? 'image/bmp'
  : /\.avif$/i.test(n) ? 'image/avif'
  : /\.hei[cf]$/i.test(n) ? 'image/heic'
  : '';

/** A file read from disk, remembering where it came from. */
export type PathFile = File & { path?: string };

export async function readPaths(paths: string[]): Promise<PathFile[]> {
  const { invoke } = await import('@tauri-apps/api/core');
  const out: PathFile[] = [];
  for (const p of paths) {
    const buf = await invoke<ArrayBuffer>('read_path', { path: p });
    const name = p.split(/[\\/]/).pop()!;
    const f: PathFile = new File([buf], name, { type: mime(name) });
    f.path = p;
    out.push(f);
  }
  return out;
}

/** Files the app was launched with (file association, Open with). */
export async function launchFiles() {
  if (!isTauri) return {files:[],action:'open'};
  const { invoke } = await import('@tauri-apps/api/core');
  const job = await invoke<[string,string[]]|null>('explorer_job');
  if (job) return {action:job[0],files:await readPaths(job[1])};
  return {files:await readPaths(await invoke<string[]>('launch_paths')),action:'open'};
}

/** Windows' own Open dialog, so we know each file's path (needed for the recent list). */
export async function pickNative(): Promise<PathFile[]> {
  const { open } = await import('@tauri-apps/plugin-dialog');
  const sel = await open({
    multiple: true,
    filters: [
      { name: 'PDFs and images', extensions: ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif'] },
      { name: 'All files', extensions: ['*'] },
    ],
  });
  if (!sel) return [];
  return readPaths(Array.isArray(sel) ? sel : [sel]);
}

/** Start another Inkly window, optionally opening a file in it. */
export async function newWindow(path?: string) {
  if (!isTauri) {
    window.open(location.href.split('?')[0], '_blank');
    return;
  }
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('new_window', { path: path ?? null });
}

/** Hand a document to a new window by writing it to a temp file and launching Inkly on it. */
export async function handOff(bytes: Uint8Array, name: string) {
  if (!isTauri) throw new Error('Moving a tab to a new window needs the Windows app.');
  const { invoke } = await import('@tauri-apps/api/core');
  const path = await invoke<string>('write_temp', bytes, { headers: { 'x-name': encodeURIComponent(name) } });
  await invoke('new_window', { path });
}

/* ---------- recent files ---------- */
const RECENT_KEY = 'inkly.recent';
export interface Recent { path: string; name: string }

export function recentFiles(): Recent[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((r) => r && typeof r.path === 'string' && typeof r.name === 'string') : [];
  } catch {
    return [];
  }
}

export function addRecent(path: string) {
  if (/[\\/]inkly-handoff[\\/]/i.test(path)) return; // temp file from "Move to new window"
  const name = path.split(/[\\/]/).pop()!;
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([{ path, name }, ...recentFiles().filter((r) => r.path !== path)].slice(0, 10)));
  } catch {
    /* storage unavailable */
  }
}

export function forgetRecent(path?: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(path ? recentFiles().filter((r) => r.path !== path) : []));
  } catch {
    /* storage unavailable */
  }
}

/** Ask before the window closes. `allow` resolves true to let it close. */
export async function guardClose(allow: () => Promise<boolean>) {
  if (!isTauri) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  const win = getCurrentWindow();
  let asking = false;
  await win.onCloseRequested(async (e) => {
    e.preventDefault();
    if (asking) return;
    asking = true;
    try {
      if (await allow()) await win.destroy();
    } finally {
      asking = false;
    }
  });
}

/** Open one of Inkly's own web pages in the browser. */
export async function openExternal(url: string) {
  if (!isTauri) {
    window.open(url, '_blank', 'noopener');
    return;
  }
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('open_url', { url });
}

export async function quitApp() {
  if (!isTauri) return window.close();
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().close();
}

/** The window has no native frame, so draw Windows 11 style caption buttons. */
export async function mountWindowControls(bar: HTMLElement) {
  if (!isTauri) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  const win = getCurrentWindow();
  const glyph = (d: string) =>
    `<svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true">${d}</svg>`;
  const mk = (label: string, svg: string, run: () => void, cls = '') => {
    const b = h('button', { class: `wc-btn ${cls}`, type: 'button', title: label, 'aria-label': label });
    b.innerHTML = svg;
    b.addEventListener('click', run);
    return b;
  };
  const box = h('div', { class: 'wc' });
  box.append(
    mk('Minimize', glyph('<path d="M0 5.5h10"/>'), () => win.minimize()),
    mk('Maximize', glyph('<rect x="0.5" y="0.5" width="9" height="9"/>'), () => win.toggleMaximize()),
    mk('Close', glyph('<path d="M0.5 0.5l9 9M9.5 0.5l-9 9"/>'), () => win.close(), 'close'),
  );
  bar.append(box);
  bar.addEventListener('dblclick', (e) => {
    if ((e.target as HTMLElement).closest('button,.tab')) return;
    win.toggleMaximize();
  });
}
