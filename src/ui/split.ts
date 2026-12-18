// Split a PDF into several files: by page ranges, every N pages, or one file per page.
import type { Doc } from '../types';
import { baseName, dialog, h, plural, saveFiles, toast } from '../util';
import { exportPdf, hasRedactions } from '../pdfdoc';
import { byRanges, describe, everyN, partName, type Plan } from '../splitrules';

type Mode = 'every' | 'ranges' | 'each';

/** Ask how to split, then save one PDF per part into a folder the person picks. */
export async function splitPdf(d: Doc) {
  const total = d.pages.length;
  if (d.kind !== 'pdf' || total < 2) return toast('A PDF needs at least two pages to be split.', 'error');

  const mode = h('select', { 'aria-label': 'Split by' },
    h('option', { value: 'ranges' }, 'Page ranges'),
    h('option', { value: 'every' }, 'Every N pages'),
    h('option', { value: 'each' }, 'One file per page'),
  ) as HTMLSelectElement;
  const n = h('input', { type: 'number', min: 1, max: total, value: Math.max(1, Math.ceil(total / 2)), 'aria-label': 'Pages per file' }) as HTMLInputElement;
  const rng = h('input', { type: 'text', placeholder: '1-3, 4-6, 7', autocomplete: 'off', spellcheck: false, 'aria-label': 'Pages for each file' }) as HTMLInputElement;
  const nRow = h('label', { class: 'fld' }, h('span', { class: 'lab' }, 'Pages in each file'), n);
  const rRow = h('label', { class: 'fld' }, h('span', { class: 'lab' }, 'Pages for each file'), rng, h('span', { class: 'hint' }, 'Separate files with commas. “1-3, 4-6, 7” makes three files.'));
  const sum = h('p', { class: 'hint', role: 'status' }, '');

  const plan = (): Plan => {
    const m = mode.value as Mode;
    return m === 'each' ? everyN(1, total) : m === 'every' ? everyN(Number(n.value), total) : byRanges(rng.value, total);
  };
  const sync = () => {
    const m = mode.value as Mode;
    nRow.hidden = m !== 'every';
    rRow.hidden = m !== 'ranges';
    const p = plan();
    if (!p.parts) sum.textContent = m === 'ranges' && !rng.value.trim() ? '' : p.error;
    else sum.textContent = `Makes ${plural(p.parts.length, 'file')}: ${p.parts.length === 1 && p.parts[0].from === p.parts[0].to ? 'page' : 'pages'} ${describe(p.parts)}.`;
  };
  for (const el of [mode, n, rng]) el.addEventListener('input', sync);
  sync();
  setTimeout(() => rng.focus(), 60);

  const body = h('form', { class: 'expdlg', onsubmit: (e: Event) => e.preventDefault() },
    h('p', {}, `This PDF has ${total} pages. Each part keeps your marks, rotation and page order.`),
    h('label', { class: 'fld' }, h('span', { class: 'lab' }, 'Split by'), mode),
    nRow,
    rRow,
    sum,
  );

  for (;;) {
    const r = await dialog('Split PDF', body, [
      { label: 'Cancel', value: 'cancel' },
      { label: 'Choose folder…', value: 'ok', primary: true },
    ]);
    if (r !== 'ok') return;
    const p = plan();
    if (!p.parts) {
      sum.textContent = p.error;
      continue;
    }
    return run(d, p.parts);
  }
}

async function run(d: Doc, parts: { from: number; to: number }[]) {
  const base = baseName(d.name);
  const t = toast(`Splitting into ${plural(parts.length, 'file')}…`, 'info', { sticky: true });
  try {
    const files: { name: string; blob: Blob }[] = [];
    for (const [i, p] of parts.entries()) {
      t.set(`Preparing file ${i + 1} of ${parts.length}…`);
      const uids = d.pages.slice(p.from - 1, p.to).map((x) => x.uid);
      const bytes = await exportPdf(d, uids);
      files.push({ name: partName(base, p), blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }) });
    }
    t.close();
    const saved = await saveFiles(files);
    if (saved === null) return;
    const burned = d.pages.filter(hasRedactions).length;
    toast(`Saved ${plural(saved, 'file')}.${burned ? ' Pages with redactions are saved as pictures, so the text under the black boxes is gone for good.' : ''}`);
  } catch (e: any) {
    t.close();
    console.error(e);
    const protectedPdf = /encrypt/i.test(String(e?.message));
    toast(protectedPdf ? 'Couldn’t split this protected PDF. Save a copy without the password first.' : `Splitting failed. ${e?.message ?? ''}`.trim(), 'error');
  }
}
