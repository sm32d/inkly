// Saving: Save as PDF (plain, smaller, protected, selected pages), Save as image, the Export menu and Share.
import { app, emit } from '../store';
import type { Doc } from '../types';
import { $, baseName, dialog, h, plural, saveBlob, toast } from '../util';
import { exportFlattened, exportPdf, hasRedactions, passwordOf } from '../pdfdoc';
import { exportImage, imageToPdf, outputSize } from '../imgdoc';
import { menu, popover, type MenuItem } from './popover';
import { askNewPassword } from './dialogs';
import { splitPdf } from './split';

async function guard<T>(label: string, fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch (e: any) {
    console.error(e);
    toast(`${label} failed. ${e?.message ? e.message : ''}`.trim(), 'error');
  }
}

const markExported = (d: Doc) => {
  d.exported = true;
  d.dirty = false;
  emit('dirty');
};

export async function savePdf(d: Doc, opts: { smaller?: boolean; selected?: boolean; locked?: boolean; protect?: boolean; plain?: boolean } = {}) {
  const base = baseName(d.name);
  // undefined keeps the password the file was opened with; a string sets a new one; null saves without one.
  let password: string | null | undefined = opts.plain ? null : undefined;
  if (opts.plain && await dialog('Remove password?', 'Anyone with the new copy can open it. The original stays protected.', [
    { label: 'Cancel', value: 'cancel' }, { label: 'Save unprotected copy', value: 'save', primary: true },
  ]) !== 'save') return;
  if (opts.protect) {
    const pw = await askNewPassword();
    if (pw === null) return;
    password = pw;
  }
  const bytes = await guard('Exporting', async () => {
    if (d.kind === 'image') return imageToPdf(d);
    if (opts.smaller) {
      toast('Making a smaller copy. Text won’t be selectable in it.');
      const flat = await exportFlattened(d);
      const orig = d.srcs.reduce((n, s) => n + s.bytes.length, 0);
      if (flat.length >= orig * 0.9) {
        toast('This PDF is already small, so a flattened copy would be larger. Nothing was saved.', 'error');
        return undefined;
      }
      return flat;
    }
    try {
      return await exportPdf(d, opts.selected ? d.sel : undefined, { locked: opts.locked, password });
    } catch (e: any) {
      if (/encrypt/i.test(String(e?.message))) {
        toast('Couldn’t copy this protected PDF as it is, so it’s being saved as a flattened copy.');
        return exportFlattened(d, 2, 0.8);
      }
      throw e;
    }
  });
  if (!bytes) return;
  const ok = await saveBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${base}${opts.smaller ? '-smaller' : opts.selected ? '-selection' : '-edited'}.pdf`, { 'application/pdf': ['.pdf'] });
  if (ok) {
    if (!opts.selected) markExported(d);
    const redacted = d.pages.filter((p) => hasRedactions(p) && (!opts.selected || d.sel.includes(p.uid))).length;
    if (redacted) toast(`Saved. ${plural(redacted, 'page')} with redactions ${redacted === 1 ? 'is' : 'are'} now a picture, so the text under the black boxes is gone for good.`);
    else toast(password ? 'Saved with the new password.' : password === undefined && passwordOf(d) ? 'Saved. It keeps its password.' : 'Saved.');
  }
}

export async function saveImage(d: Doc) {
  const i = d.img!;
  const fmtSel = h('select', { 'aria-label': 'Format' }, ...(['png', 'jpeg', 'webp'] as const).map((f) => h('option', { value: f, selected: i.fmt === f }, f === 'jpeg' ? 'JPEG' : f.toUpperCase()))) as HTMLSelectElement;
  const q = h('input', { type: 'range', min: 40, max: 100, value: Math.round(i.quality * 100), 'aria-label': 'Quality' }) as HTMLInputElement;
  const qOut = h('output', { class: 'readout' }, `${q.value}`);
  const qRow = h('label', { class: 'fld' }, h('span', { class: 'lab' }, 'Quality', qOut), q);
  const sync = () => (qRow.hidden = fmtSel.value === 'png');
  fmtSel.addEventListener('change', sync);
  q.addEventListener('input', () => (qOut.textContent = q.value));
  sync();
  const sz = outputSize(d);
  const body = h('div', { class: 'expdlg' }, h('label', { class: 'fld' }, h('span', { class: 'lab' }, 'Format'), fmtSel), qRow, h('p', { class: 'hint' }, `Saves at ${sz.w} × ${sz.h} px with your adjustments and marks.`));
  const r = await dialog('Save as image', body, [
    { label: 'Cancel', value: 'cancel' },
    { label: 'Save', value: 'ok', primary: true },
  ]);
  if (r !== 'ok') return;
  i.fmt = fmtSel.value as typeof i.fmt;
  i.quality = Number(q.value) / 100;
  const blob = await guard('Exporting', () => exportImage(d, i.fmt, i.quality));
  if (!blob) return;
  const ext = i.fmt === 'jpeg' ? 'jpg' : i.fmt;
  if (await saveBlob(blob, `${baseName(d.name)}-edited.${ext}`, { [`image/${i.fmt}`]: [`.${ext}`] })) {
    markExported(d);
    toast('Saved.');
  }
}

/**
 * The save commands for a document, shared by the Export button and the File menu so the two never drift apart.
 * With no document open every item is disabled.
 */
export function saveItems(d: Doc | null): MenuItem[] {
  if (d?.kind === 'image')
    return [
      { label: 'Save as image…', icon: 'image', kbd: 'Ctrl+S', run: () => void saveImage(d) },
      { label: 'Save as PDF', icon: 'file', run: () => void savePdf(d) },
    ];
  const pdf = d?.kind === 'pdf' ? d : null;
  const n = pdf?.sel.length ?? 0;
  const go = (opts: Parameters<typeof savePdf>[1]) => () => pdf && void savePdf(pdf, opts);
  return [
    { label: 'Save as PDF', icon: 'file', kbd: 'Ctrl+S', disabled: !pdf, run: go({}) },
    { label: 'Save a smaller copy (flattened)', icon: 'compress', disabled: !pdf, run: go({ smaller: true }) },
    { label: 'Save with a password…', icon: 'lock', disabled: !pdf, run: go({ protect: true }) },
    ...(pdf && passwordOf(pdf) ? [{ label: 'Remove password…', icon: 'unlock', run: go({ plain: true }) }] : []),
    { label: 'Extract pages…', icon: 'savePages', disabled: !n, run: go({ selected: true }) },
    { label: 'Split into several files…', icon: 'split', disabled: !pdf || pdf.pages.length < 2, run: () => pdf && void splitPdf(pdf) },
  ];
}

export function exportMenu() {
  const d = app.active;
  if (d) popover($('#btn-export'), (close) => menu(saveItems(d), close), 'end');
}

/** Ctrl+S: the document's main save command. */
export function quickSave() {
  const d = app.active;
  if (!d) return;
  if (d.kind === 'image') void saveImage(d);
  else void savePdf(d);
}

export function initExport() {
  $('#btn-export').addEventListener('click', exportMenu);
  $('#btn-share').addEventListener('click', async () => {
    const d = app.active;
    if (!d) return;
    const bytes = d.kind === 'image' ? await imageToPdf(d) : await exportPdf(d);
    const file = new File([bytes as BlobPart], `${baseName(d.name)}.pdf`, { type: 'application/pdf' });
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch(() => {});
  });
}
