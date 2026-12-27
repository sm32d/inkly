import { app, activate, emit, clonePages } from '../store';
import { dialog, h, plural, baseName } from '../util';
import { dragRows } from './dragScroll';
import { ic } from '../icons';
import { drawAnnots, rotateAnnots } from '../annot';
import { drawFormValues } from '../forms';
import { dispPts, totalRot } from '../pdfdoc';
import { assemble, movePart, stage, type Part } from '../combine';
import { prepare, confirmMerge, saveCombined, quickFolder } from './mergeIO';
import type { Doc } from '../types';

async function thumbnail(part: Part, canvas: HTMLCanvasElement, size: number) {
  const p = part.pages[0];
  const page = await part.doc.srcs[p.src].pdf.getPage(p.num);
  const { w, h } = dispPts(p);
  const rotation = totalRot(p);
  const viewport = page.getViewport({ scale: size / Math.max(w, h), rotation });
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext('2d')!;
  await page.render({ canvasContext: ctx, viewport }).promise;
  await drawFormValues(part.doc, p, rotation, ctx, canvas.width, canvas.height);
  drawAnnots(ctx, p.annots, canvas.width, canvas.height);
}

function rotated(part: Part) {
  const pages = clonePages(part.pages);
  for (const page of pages) {
    const { w, h } = dispPts(page);
    rotateAnnots(page.annots, 1, w / h);
    page.rot = (page.rot + 90) % 360;
  }
  return { ...part, pages };
}

export function arrange(files: File[] = [], quick = false) {
  const modal = h('dialog', { class: 'dlg arrange', 'aria-label': 'Merge PDFs and images' });
  const list = h('div', { class: 'merge-list' });
  const status = h('span', { role: 'status' });
  const body = h('div', { class: 'dlg-body' });
  const foot = h('div', { class: 'dlg-foot' });
  const button = (label: string, onclick: () => void, primary = false) =>
    h('button', { type: 'button', class: primary ? 'btn pri' : 'btn', onclick }, label);
  let parts: Part[] = [];
  let busy = false;
  let cancelled = false;
  const cancel = button('Cancel', () => {
    if (!busy) modal.close();
    else {
      cancelled = true;
      cancel.disabled = true;
      status.textContent = 'Cancelling…';
    }
  });
  function checkCancelled() {
    if (cancelled) throw new Error('cancelled');
  }
  const cancelDrag = dragRows(list, (from, to) => change(movePart(parts, from, to), to));
  const history: Part[][] = [];
  const paper = h(
    'select',
    { 'aria-label': 'Photo page size' },
    ...['Original proportions', 'A4', 'Letter'].map((x) => h('option', {}, x)),
  );
  const picker = h('input', {
    type: 'file',
    multiple: true,
    hidden: true,
    accept: '.pdf,.jpg,.jpeg,.png,.webp,.bmp,.gif,.avif,.heic,.heif',
  });
  const tabs = h(
    'select',
    { 'aria-label': 'Add open tab' },
    h('option', {}, 'Add open tab…'),
    ...app.docs.map((d) => h('option', { value: d.id }, d.name)),
  );
  tabs.hidden = !app.docs.length;
  tabs.onchange = () => {
    const doc = app.docs.find((d) => d.id === tabs.value);
    tabs.selectedIndex = 0;
    if (doc) void add([doc]);
  };
  const sort = button('Sort by name', () =>
    change([...parts].sort((a, b) => a.doc.name.localeCompare(b.doc.name, undefined, { numeric: true }))),
  );
  const undo = button('Undo', () => {
    if (history.length) {
      parts = history.pop()!;
      render();
    }
  });
  const open = button('Open as new PDF', () => void finish(false));
  const save = button('Save combined PDF', () => void finish(true), true);
  const controls = h(
    'div',
    { class: 'merge-tools' },
    button('Add files…', () => picker.click()),
    tabs,
    sort,
    undo,
  );
  const hint = h('span', { class: 'merge-hint' }, 'Drag to reorder');
  controls.append(hint);
  const photos = h('label', { class: 'merge-tools' }, 'Photo pages', paper);
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (entry.isIntersecting) {
          const cv = entry.target as HTMLCanvasElement;
          observer.unobserve(cv);
          const part = parts[Number(cv.dataset.index)];
          if (part && cv.isConnected) void thumbnail(part, cv, 144).catch(() => cv.replaceWith('No preview'));
        }
    },
    { root: list },
  );
  function change(next: Part[], focus?: number) {
    history.push(parts);
    if (history.length > 40) history.shift();
    parts = next;
    render();
    if (focus !== undefined) list.querySelectorAll<HTMLElement>('.merge-row')[focus]?.focus();
  }
  function render() {
    cancelDrag();
    observer.disconnect();
    const top = list.scrollTop;
    list.replaceChildren();
    open.disabled = save.disabled = !parts.length;
    hint.hidden = sort.disabled = parts.length < 2;
    undo.disabled = !history.length;
    photos.hidden = !parts.some((p) => p.photo);
    if (!parts.length) list.append(h('p', { class: 'merge-empty' }, 'Drop PDFs and photos here or choose Add files.'));
    status.textContent = plural(
      parts.reduce((n, p) => n + p.pages.length, 0),
      'page',
    );
    parts.forEach((part, i) => {
      const count = part.pages.length;
      const name = part.doc.name;
      const cv = h('canvas', { dataset: { index: i } });
      const move = (to: number) => change(movePart(parts, i, to), to);
      const action = (title: string, icon: string, onclick: () => void, disabled = false) =>
        h('button', { class: 'ib', type: 'button', title, 'aria-label': title + ' · ' + name, disabled, onclick, html: ic(icon, 16) });
      const detail =
        count === 1 && part.doc.pages.length > 1
          ? 'Page ' + (part.doc.pages.findIndex((p) => p.uid === part.pages[0].uid) + 1)
          : plural(count, 'page');
      const row = h(
        'div',
        {
          class: 'merge-row',
          tabindex: 0,
          'aria-label': name + ' · ' + detail + '. Alt + Up or Down to move.',
          onkeydown: (e: KeyboardEvent) => {
            if (e.altKey && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
              e.preventDefault();
              move(Math.max(0, Math.min(parts.length - 1, i + (e.key === 'ArrowUp' ? -1 : 1))));
            }
          },
        },
        h('span', { class: 'merge-grip', title: 'Drag to reorder', html: ic('grip') }),
        h('span', {}, String(i + 1)),
        h(
          'button',
          {
            class: 'merge-thumb',
            title: 'Preview',
            'aria-label': 'Preview ' + name,
            onclick: async () => {
              const big = h('canvas', { class: 'merge-preview' });
              void thumbnail(part, big, 1200).catch(() => big.replaceWith('Preview unavailable'));
              await dialog(name, big, [{ label: 'Close', value: 'ok', primary: true }]);
            },
          },
          cv,
        ),
        h('div', { class: 'merge-title' }, h('strong', { title: name }, name), h('span', {}, detail)),
        count > 1 &&
          button('Show pages', () =>
            change(
              parts.flatMap((p, j) => (i === j ? p.pages.map((page) => ({ ...p, pages: [page] })) : [p])),
              i,
            ),
          ),
        action('Rotate right', 'rotR', () =>
          change(
            parts.map((p, j) => (i === j ? rotated(p) : p)),
            i,
          ),
        ),
        action('Remove', 'trash', () =>
          change(
            parts.filter((_, j) => j !== i),
            Math.min(i, parts.length - 2),
          ),
        ),
      );
      list.append(row);
      observer.observe(cv);
    });
    list.scrollTop = top;
  }
  async function run(label: string, task: () => Promise<void>) {
    if (busy) return;
    busy = true;
    cancelled = false;
    body.inert = open.disabled = save.disabled = true;
    status.textContent = label;
    try {
      await task();
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (message !== 'cancelled') await dialog('Couldn’t combine files', message, [{ label: 'OK', value: 'ok', primary: true }]);
    } finally {
      busy = false;
      body.inert = cancel.disabled = false;
      if (modal.open) render();
    }
  }
  async function add(inputs: (File | Doc)[]) {
    await run('Adding files…', async () => {
      let index = 0;
      const added = await stage(inputs, (x) => {
        checkCancelled();
        status.textContent = 'Adding ' + ++index + ' of ' + inputs.length + '…';
        return prepare(x);
      });
      checkCancelled();
      change([...parts, ...added]);
    });
  }
  async function finish(write: boolean, automatic = false) {
    await run('Preparing PDF…', async () => {
      const ready = await stage(parts, async (part) => {
        checkCancelled();
        if (!part.photo || !paper.selectedIndex) return part;
        let fitted = await prepare(part.photo, paper.value);
        for (let n = 0; n < part.pages[0].rot; n += 90) fitted = rotated(fitted);
        return fitted;
      });
      const doc = assemble(ready, automatic && files.length === 1 ? baseName(files[0].name) + '.pdf' : 'Combined.pdf');
      checkCancelled();
      if (!(await confirmMerge(doc))) return;
      checkCancelled();
      cancel.disabled = true;
      if (write) {
        if (!(await saveCombined(doc, automatic ? quickFolder(files) : undefined, automatic && doc.pages.length > 1))) return;
      } else {
        app.docs.push(doc);
        emit('docs');
        activate(doc);
      }
      modal.close();
    });
  }
  picker.onchange = () => {
    void add(Array.from(picker.files ?? []));
    picker.value = '';
  };
  modal.oncancel = (e) => {
    if (busy) {
      e.preventDefault();
      cancel.click();
    }
  };
  modal.onclose = () => {
    cancelDrag();
    observer.disconnect();
    modal.remove();
  };
  modal.onkeydown = (e) => {
    if (e.ctrlKey && e.key === 'z' && !busy) {
      e.preventDefault();
      undo.click();
    }
  };
  modal.ondrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer?.files.length) void add(Array.from(e.dataTransfer.files));
  };
  body.append(controls, picker, list, photos);
  foot.append(status, cancel, open, save);
  modal.append(h('h2', {}, 'Merge PDFs and images'), body, foot);
  document.body.append(modal);
  modal.showModal();
  render();
  if (files.length)
    void add(files).then(() => {
      if (quick && parts.length === files.length) void finish(true, true);
    });
}
