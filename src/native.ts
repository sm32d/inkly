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
  : '';

/** Files the app was launched with (file association, Open with). */
export async function launchFiles(): Promise<File[]> {
  if (!isTauri) return [];
  const { invoke } = await import('@tauri-apps/api/core');
  const paths = await invoke<string[]>('launch_paths');
  const out: File[] = [];
  for (const p of paths) {
    const buf = await invoke<ArrayBuffer>('read_path', { path: p });
    const name = p.split(/[\\/]/).pop()!;
    out.push(new File([buf], name, { type: mime(name) }));
  }
  return out;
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
