type Kid = Node | string | null | false | undefined;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, any> = {},
  ...kids: Kid[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const kid of kids) if (kid !== null && kid !== false && kid !== undefined) el.append(kid);
  return el;
}

export const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) =>
  r.querySelector(s) as T;

let n = 0;
export const uid = (p = 'id') => `${p}${Date.now().toString(36)}${(n++).toString(36)}`;
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function emitter<T extends string>() {
  const map = new Map<T, Set<(d?: any) => void>>();
  return {
    on(e: T, fn: (d?: any) => void) {
      if (!map.has(e)) map.set(e, new Set());
      map.get(e)!.add(fn);
    },
    emit(e: T, d?: any) {
      map.get(e)?.forEach((f) => f(d));
    },
  };
}

export async function saveBlob(blob: Blob, name: string, accept?: Record<string, string[]>) {
  const w = window as any;
  if (w.showSaveFilePicker) {
    try {
      const handle = await w.showSaveFilePicker({
        suggestedName: name,
        types: accept ? [{ description: name.split('.').pop()!.toUpperCase(), accept }] : undefined,
      });
      const ws = await handle.createWritable();
      await ws.write(blob);
      await ws.close();
      return true;
    } catch (e: any) {
      if (e?.name === 'AbortError') return false;
    }
  }
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 4000);
  return true;
}

/**
 * Save several files at once. Where the browser allows it the person picks one folder and every file goes in it
 * (an existing file is never overwritten: a number is added to the name). Elsewhere the files download one by one.
 * Returns how many were saved, or null if the person cancelled the folder choice.
 */
export async function saveFiles(files: { name: string; blob: Blob }[]): Promise<number | null> {
  const w = window as any;
  if (w.showDirectoryPicker) {
    let dir: any;
    try {
      dir = await w.showDirectoryPicker({ mode: 'readwrite' });
    } catch (e: any) {
      if (e?.name === 'AbortError') return null;
      throw e;
    }
    const exists = async (n: string) => dir.getFileHandle(n).then(() => true, () => false);
    for (const f of files) {
      let name = f.name;
      for (let i = 2; await exists(name); i++) name = f.name.replace(/(\.[^.]+)$/, ` (${i})$1`);
      const ws = await (await dir.getFileHandle(name, { create: true })).createWritable();
      await ws.write(f.blob);
      await ws.close();
    }
    return files.length;
  }
  for (const f of files) {
    const a = h('a', { href: URL.createObjectURL(f.blob), download: f.name });
    document.body.append(a);
    a.click();
    setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 4000);
    await new Promise((r) => setTimeout(r, 250));
  }
  return files.length;
}

export function baseName(name: string) {
  return name.replace(/\.[^.]+$/, '');
}

/**
 * Show a short message. A `sticky` toast stays until `close()` is called, can be updated with `set()`, and shows a
 * Cancel button when `onCancel` is given (for long jobs like text recognition).
 */
export function toast(msg: string, kind: 'info' | 'error' = 'info', opts: { sticky?: boolean; onCancel?: () => void } = {}) {
  const host = document.getElementById('toasts')!;
  const text = h('span', {}, msg);
  const t = h('div', { class: `toast ${kind}`, role: kind === 'error' ? 'alert' : 'status' }, text);
  if (opts.onCancel) t.append(h('button', { class: 'toast-act', type: 'button', onclick: opts.onCancel }, 'Cancel'));
  host.append(t);
  const close = () => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 400);
  };
  if (!opts.sticky) setTimeout(close, kind === 'error' ? 6000 : 2800);
  return { set: (m: string) => (text.textContent = m), close };
}

export interface DialogBtn {
  label: string;
  value: string;
  primary?: boolean;
  danger?: boolean;
}

export function dialog(title: string, body: Node | string, buttons: DialogBtn[]): Promise<string> {
  return new Promise((resolve) => {
    const d = h('dialog', { class: 'dlg', 'aria-label': title });
    const foot = h('div', { class: 'dlg-foot' });
    let result = 'cancel';
    for (const b of buttons) {
      foot.append(
        h(
          'button',
          {
            class: `btn${b.primary ? ' pri' : ''}${b.danger ? ' danger' : ''}`,
            type: 'button',
            onclick: () => {
              result = b.value;
              d.close();
            },
          },
          b.label,
        ),
      );
    }
    d.append(h('h2', {}, title), h('div', { class: 'dlg-body' }, body), foot);
    d.addEventListener('close', () => {
      d.remove();
      resolve(result);
    });
    // Enter in a text box confirms, like a form would.
    d.addEventListener('keydown', (e) => {
      const t = e.target;
      if (e.key === 'Enter' && t instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'file'].includes(t.type)) {
        e.preventDefault();
        foot.querySelector<HTMLElement>('.btn.pri')?.click();
      }
    });
    document.body.append(d);
    d.showModal();
    (d.querySelector('input,textarea,.btn.pri') as HTMLElement | null)?.focus();
  });
}

/** "1 page", "3 pages". */
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
