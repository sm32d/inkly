import { assemble, stage, type Part } from '../combine';
import type { Doc } from '../types';
import { edit, clonePages } from '../store';
import { copyPages } from '../transfer';
import { heicToPng, isHeicName } from '../heic';
import { imageToPdf, openImage } from '../imgdoc';
import { exportPdf, openPdf, passwordOf } from '../pdfdoc';
import { dialog, saveBlob, toast, plural, baseName } from '../util';
import { isTauri, newWindow, type PathFile } from '../native';
import { askPassword } from './dialogs';

export async function prepare(input: File | Doc, paper = 'original'): Promise<Part> {
  try {
    let doc: Doc;
    if (!(input instanceof File)) {
      doc = { ...input, srcs: [...input.srcs], pages: clonePages(input.pages), form: { ...input.form }, undo: [], redo: [] };
    } else if (/\.pdf$/i.test(input.name) || input.type === 'application/pdf') {
      doc = await openPdf(new Uint8Array(await input.arrayBuffer()), input.name, () => askPassword(input.name));
    } else {
      if (!/\.(png|jpe?g|webp|gif|bmp|avif|hei[cf])$/i.test(input.name)) throw new Error('Unsupported format');
      doc = await openImage(isHeicName(input) ? await heicToPng(input) : input, input.name);
    }
    const photo = doc.kind === 'image' ? doc : undefined;
    if (!photo) return { doc, pages: doc.pages };
    try {
      const pdf = await openPdf(await imageToPdf(photo, paper), photo.name, async () => null);
      return { doc: pdf, pages: pdf.pages, photo: input instanceof File ? input : photo };
    } finally {
      if (input instanceof File) photo.img?.bmp.close();
    }
  } catch (e) {
    if (e instanceof Error && e.message === 'cancelled') throw e;
    throw new Error('Couldn’t add “' + input.name + '”. Check the format and file contents.');
  }
}

export async function confirmMerge(d: Doc) {
  let fields = false;
  let signed = d.pages.some((p) => p.annots.some((a) => a.type === 'sig'));
  for (const s of d.srcs) {
    const objects = await s.pdf.getFieldObjects();
    for (const group of Object.values(objects ?? {})) {
      fields = true;
      if (group.some((field) => (field as { type?: string }).type === 'signature')) signed = true;
    }
    if (await s.pdf.getMetadata().then((m) => (m.info as { IsSignaturesPresent?: boolean }).IsSignaturesPresent)) signed = true;
  }
  const notes = [
    fields && 'Form values may become fixed on the page and interactive fields may stop working.',
    signed && 'Combining changes the signed document. Digital signatures won’t remain valid.',
    passwordOf(d) && 'The combined PDF will use the first protected file’s password for all pages.',
  ].filter(Boolean);
  return (
    !notes.length ||
    (await dialog('Before combining', notes.join(' '), [
      { label: 'Cancel', value: 'cancel' },
      { label: 'Continue', value: 'ok', primary: true },
    ])) === 'ok'
  );
}

export async function insertParts(target: Doc, parts: Part[], at: number) {
  const incoming = assemble(parts);
  const combined = assemble([{ doc: target, pages: target.pages }, ...parts]);
  if (!(await confirmMerge(combined))) return false;
  edit(
    target,
    () =>
      copyPages(
        incoming,
        target,
        incoming.pages.map((p) => p.uid),
        at,
      ),
    true,
  );
  toast('Inserted ' + plural(incoming.pages.length, 'page') + '.');
  return true;
}

export async function insertFiles(target: Doc, files: File[], at: number) {
  if (!files.length) return;
  try {
    await insertParts(target, await stage(files, (f) => prepare(f)), at);
  } catch (e) {
    if (e instanceof Error && e.message !== 'cancelled') toast(e.message, 'error');
  }
}

export function quickFolder(files: PathFile[]) {
  const folders = new Set(files.map((f) => f.path?.slice(0, f.path.lastIndexOf('\\') + 1)));
  return folders.size === 1 ? files[0].path?.slice(0, files[0].path.lastIndexOf('\\') + 1) : undefined;
}

export async function saveCombined(d: Doc, folder?: string, offerArrange = false) {
  const bytes = await exportPdf(d);
  let password = passwordOf(d);
  const check = await openPdf(bytes, d.name, async () => {
    const attempt = password;
    password = null;
    return attempt;
  });
  const ok = check.pages.length === d.pages.length;
  await check.srcs[0].pdf.destroy();
  if (!ok) throw new Error('The output page count changed. Nothing was saved.');
  if (!isTauri) return saveBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), d.name, { 'application/pdf': ['.pdf'] });
  const { invoke } = await import('@tauri-apps/api/core');
  const { open } = await import('@tauri-apps/plugin-dialog');
  while (true) {
    const dir = folder || (await open({ directory: true, title: 'Choose a folder for ' + d.name }));
    if (!dir) return false;
    let path: string;
    try {
      path = await invoke<string>('save_combined', bytes, {
        headers: {
          'x-folder': encodeURIComponent(dir),
          'x-stem': encodeURIComponent(baseName(d.name)),
        },
      });
    } catch (e) {
      const retry = await dialog('Couldn’t save here', String(e), [
        { label: 'Cancel', value: 'cancel' },
        { label: 'Choose another folder', value: 'retry', primary: true },
      ]);
      if (retry !== 'retry') return false;
      folder = undefined;
      continue;
    }
    const action = await dialog('PDF saved', path, [
      { label: 'Done', value: 'done' },
      ...(offerArrange ? [{ label: 'Rearrange pages', value: 'arrange' }] : []),
      { label: 'Show in folder', value: 'folder' },
      { label: 'Open', value: 'open', primary: true },
    ]);
    // Keep the original inputs in the arrange window. Further saves create a new copy.
    if (action === 'arrange') return false;
    try {
      if (action === 'folder') await invoke('reveal_combined', { path });
      if (action === 'open') await newWindow(path);
    } catch {
      toast('Saved to ' + path + '. Couldn’t open it automatically.', 'error');
    }
    return true;
  }
}
