// Getting files in: the Open dialog, recent files, drag and drop, sample files and inserting pages from another PDF.
import { app, activate, emit } from '../store';
import type { Doc } from '../types';
import { $, plural, toast } from '../util';
import { insertPdf, openPdf } from '../pdfdoc';
import { countFields } from '../forms';
import { openImage } from '../imgdoc';
import { hooks } from '../sidebar';
import { samplePdf, sampleImage } from '../sample';
import { addRecent, forgetRecent, isTauri, pickNative, readPaths, type PathFile } from '../native';
import { heicToPng, isHeicName } from '../heic';
import { askPassword, installThemes } from './dialogs';

export const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

/** Open files as new tabs. Returns the documents that opened (a file that fails or is cancelled is skipped). */
export async function openFiles(files: File[]): Promise<Doc[]> {
  const opened: Doc[] = [];
  for (const f of files) {
    try {
      let d: Doc;
      if (isPdf(f)) d = await openPdf(new Uint8Array(await f.arrayBuffer()), f.name, () => askPassword(f.name));
      else if (isHeicName(f)) {
        toast('Converting the HEIC photo…');
        d = await openImage(await heicToPng(f), f.name);
      } else if (f.type.startsWith('image/')) d = await openImage(f, f.name);
      else {
        toast(`“${f.name}” isn’t a PDF or a supported image.`, 'error');
        continue;
      }
      app.docs.push(d);
      opened.push(d);
      if ((f as PathFile).path) addRecent((f as PathFile).path!);
      if (d.kind === 'pdf') void countFields(d).then((n) => n && toast(`This PDF has ${plural(n, 'fillable field')}. Click one and type.`));
    } catch (e: any) {
      if (e?.message === 'cancelled') continue;
      toast(`Couldn’t open “${f.name}”. ${isPdf(f) ? 'The PDF may be damaged.' : isHeicName(f) ? 'The HEIC photo may be damaged or use an unsupported encoding.' : 'The image format may not be supported.'}`, 'error');
      console.error(e);
    }
  }
  emit('docs');
  if (opened.length) activate(opened[opened.length - 1]);
  return opened;
}

export async function openRecent(path: string) {
  try {
    await openFiles(await readPaths([path]));
  } catch {
    forgetRecent(path);
    toast('That file has moved or been deleted, so it was removed from the list.', 'error');
  }
}

const fileOpen = () => $<HTMLInputElement>('#file-open');
const fileInsert = () => $<HTMLInputElement>('#file-insert');

// The desktop app uses Windows' own Open dialog so it learns each file's path for "Open recent".
export const pickFiles = () => {
  if (!isTauri) return fileOpen().click();
  void pickNative()
    .then((fs) => (fs.length ? openFiles(fs) : undefined))
    .catch((e) => toast(`Couldn’t open that file. ${e?.message ?? e}`, 'error'));
};

/** Choose PDFs to insert after the selected pages (Page → Insert pages from a PDF…). */
export const pickInsertFiles = () => fileInsert().click();

export function initFiles() {
  hooks.insertFiles = async (files, at) => {
    const d = app.active;
    if (!d || d.kind !== 'pdf') return;
    const pdfs = files.filter(isPdf);
    if (!pdfs.length) return toast('Only PDFs can be inserted.', 'error');
    d.undo.push({ pages: structuredClone(d.pages), img: undefined });
    d.redo.length = 0;
    let pos = at;
    try {
      for (const f of pdfs) {
        const pages = await insertPdf(d, new Uint8Array(await f.arrayBuffer()), f.name, pos, () => askPassword(f.name));
        pos += pages.length;
      }
      d.dirty = true;
      d.exported = false;
      emit('pages');
      emit('dirty');
      toast(`Inserted ${plural(pos - at, 'page')}.`);
    } catch (e: any) {
      d.undo.pop();
      if (e?.message !== 'cancelled') toast('Couldn’t insert that PDF.', 'error');
    }
  };

  fileOpen().addEventListener('change', () => {
    void openFiles(Array.from(fileOpen().files ?? []));
    fileOpen().value = '';
  });
  fileInsert().addEventListener('change', () => {
    const d = app.active;
    if (d) {
      const last = Math.max(-1, ...d.sel.map((u) => d.pages.findIndex((p) => p.uid === u)));
      void hooks.insertFiles(Array.from(fileInsert().files ?? []), last >= 0 ? last + 1 : d.pages.length);
    }
    fileInsert().value = '';
  });
  $('#btn-new').addEventListener('click', pickFiles);
  $('#empty-open').addEventListener('click', pickFiles);
  $('#empty-sample-pdf').addEventListener('click', async () => openFiles([new File([(await samplePdf()) as BlobPart], 'Lease, 14 Alder St.pdf', { type: 'application/pdf' })]));
  $('#empty-sample-img').addEventListener('click', async () => openFiles([new File([await sampleImage()], 'Site plan.png', { type: 'image/png' })]));

  let dragDepth = 0;
  const veil = $('#dropveil');
  window.addEventListener('dragenter', (e) => {
    if (e.dataTransfer?.types.includes('Files')) {
      dragDepth++;
      veil.hidden = false;
    }
  });
  window.addEventListener('dragleave', () => {
    if (--dragDepth <= 0) {
      dragDepth = 0;
      veil.hidden = true;
    }
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    veil.hidden = true;
    const all = Array.from(e.dataTransfer?.files ?? []);
    const isTheme = (f: File) => /\.json$/i.test(f.name);
    const files = all.filter((f) => !isTheme(f));
    if (all.some(isTheme)) void installThemes(all.filter(isTheme));
    if (files.length && !(e.target as HTMLElement).closest?.('.thumbs')) void openFiles(files);
  });
}
