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

export function baseName(name: string) {
  return name.replace(/\.[^.]+$/, '');
}

export function toast(msg: string, kind: 'info' | 'error' = 'info') {
  const host = document.getElementById('toasts')!;
  const t = h('div', { class: `toast ${kind}`, role: kind === 'error' ? 'alert' : 'status' }, msg);
  host.append(t);
  setTimeout(() => t.classList.add('out'), kind === 'error' ? 6000 : 2800);
  setTimeout(() => t.remove(), kind === 'error' ? 6400 : 3200);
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
    document.body.append(d);
    d.showModal();
    (d.querySelector('input,textarea,.btn.pri') as HTMLElement | null)?.focus();
  });
}
