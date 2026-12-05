import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFBool, PDFCheckBox, PDFDocument, PDFDropdown, PDFName, PDFOptionList, PDFRadioGroup, PDFTextField, degrees, type PDFPage } from 'pdf-lib';
import type { Doc, PageRef, Annot } from './types';
import { uid } from './util';
import { drawAnnots } from './annot';
import { drawFormValues, type FormValues } from './forms';
import { extractMarks, writeMarks } from './pdfannots';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
export { pdfjs };

export const totalRot = (p: PageRef) => (((p.intrinsic + p.rot) % 360) + 360) % 360;
export const dispPts = (p: PageRef) => (totalRot(p) % 180 === 0 ? { w: p.w, h: p.h } : { w: p.h, h: p.w });

async function loadPdf(bytes: Uint8Array, askPassword: () => Promise<string | null>) {
  let password: string | undefined;
  for (;;) {
    const task = pdfjs.getDocument({ data: bytes.slice(), password, isEvalSupported: false });
    try {
      return await task.promise;
    } catch (e: any) {
      if (e?.name === 'PasswordException') {
        const pw = await askPassword();
        if (pw === null) throw new Error('cancelled');
        password = pw;
        continue;
      }
      throw e;
    }
  }
}

async function pagesOf(srcIndex: number, pdf: pdfjs.PDFDocumentProxy): Promise<PageRef[]> {
  const out: PageRef[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const vp = page.getViewport({ scale: 1, rotation: 0 });
    out.push({ uid: uid('p'), src: srcIndex, num: n, intrinsic: page.rotate % 360, rot: 0, w: vp.width, h: vp.height, annots: [] });
  }
  return out;
}

export async function openPdf(bytes: Uint8Array, name: string, askPassword: () => Promise<string | null>): Promise<Doc> {
  // A file Inkly saved before: take its marks back as editable marks.
  const prep = await extractMarks(bytes).catch(() => null);
  if (prep) bytes = prep.bytes;
  const pdf = await loadPdf(bytes, askPassword);
  const pages = await pagesOf(0, pdf);
  if (prep) pages.forEach((p, i) => (p.annots = prep.marks[i] ?? []));
  return {
    id: uid('d'), name, kind: 'pdf', srcs: [{ bytes, pdf, name }], pages,
    zoom: 1, fit: true, mode: 'cont', cur: 0, sel: [], dirty: false, exported: false, undo: [], redo: [],
  };
}

/** Insert pages from another PDF at index (merge). Returns the new page refs. */
export async function insertPdf(d: Doc, bytes: Uint8Array, name: string, at: number, askPassword: () => Promise<string | null>) {
  const prep = await extractMarks(bytes).catch(() => null);
  if (prep) bytes = prep.bytes;
  const pdf = await loadPdf(bytes, askPassword);
  const idx = d.srcs.length;
  d.srcs.push({ bytes, pdf, name });
  const pages = await pagesOf(idx, pdf);
  if (prep) pages.forEach((p, i) => (p.annots = prep.marks[i] ?? []));
  d.pages.splice(at, 0, ...pages);
  return pages;
}

export interface Outline {
  title: string;
  uid: string | null;
  items: Outline[];
}

export async function outlineOf(d: Doc): Promise<Outline[]> {
  const pdf = d.srcs[0]?.pdf;
  if (!pdf) return [];
  const raw = await pdf.getOutline();
  if (!raw) return [];
  const walk = async (items: any[]): Promise<Outline[]> => {
    const res: Outline[] = [];
    for (const it of items) {
      let target: string | null = null;
      try {
        let dest = it.dest;
        if (typeof dest === 'string') dest = await pdf.getDestination(dest);
        if (Array.isArray(dest)) {
          const num = (await pdf.getPageIndex(dest[0])) + 1;
          target = d.pages.find((p) => p.src === 0 && p.num === num)?.uid ?? null;
        }
      } catch {
        /* unresolved destination */
      }
      res.push({ title: it.title || 'Untitled', uid: target, items: await walk(it.items ?? []) });
    }
    return res;
  };
  return walk(raw);
}

const textCache = new Map<string, string>();
export async function pageText(d: Doc, p: PageRef): Promise<string> {
  const key = `${d.id}:${p.src}:${p.num}`;
  const hit = textCache.get(key);
  if (hit !== undefined) return hit;
  const page = await d.srcs[p.src].pdf.getPage(p.num);
  const tc = await page.getTextContent();
  const t = tc.items.map((i: any) => i.str).join(' ');
  textCache.set(key, t);
  return t;
}

export async function searchDoc(d: Doc, q: string) {
  const hits: { uid: string; n: number }[] = [];
  let total = 0;
  const needle = q.toLowerCase();
  if (!needle) return { hits, total };
  for (const p of d.pages) {
    const t = (await pageText(d, p)).toLowerCase();
    let n = 0;
    for (let i = t.indexOf(needle); i !== -1; i = t.indexOf(needle, i + needle.length)) n++;
    if (n) {
      hits.push({ uid: p.uid, n });
      total += n;
    }
  }
  return { hits, total };
}

/** Rasterise a page's annotations into a canvas in native (unrotated) orientation. */
function annotLayer(p: PageRef, annots: Annot[], pxPerPt: number): HTMLCanvasElement | null {
  if (!annots.length) return null;
  const { w: dw, h: dh } = dispPts(p);
  const W = Math.round(dw * pxPerPt);
  const H = Math.round(dh * pxPerPt);
  const disp = document.createElement('canvas');
  disp.width = W;
  disp.height = H;
  drawAnnots(disp.getContext('2d')!, annots, W, H);
  const R = totalRot(p);
  if (R === 0) return disp;
  const nat = document.createElement('canvas');
  nat.width = Math.round(p.w * pxPerPt);
  nat.height = Math.round(p.h * pxPerPt);
  const c = nat.getContext('2d')!;
  c.translate(nat.width / 2, nat.height / 2);
  c.rotate((-R * Math.PI) / 180);
  c.drawImage(disp, -W / 2, -H / 2);
  return nat;
}

const toPng = (c: HTMLCanvasElement) =>
  new Promise<Uint8Array>((res, rej) =>
    c.toBlob(async (b) => (b ? res(new Uint8Array(await b.arrayBuffer())) : rej(new Error('Could not encode page'))), 'image/png'),
  );

const hasValues = (d: Doc, src: number) => Object.keys(d.form ?? {}).some((k) => k.startsWith(`${src}|`));

/** Write the values typed into a source file's form fields. Returns false if some could not be written. */
function fillForm(sd: PDFDocument, src: number, vals: FormValues): boolean {
  const form = sd.getForm();
  let ok = true;
  for (const [k, v] of Object.entries(vals)) {
    if (!k.startsWith(`${src}|`)) continue;
    const f = form.getFieldMaybe(k.slice(String(src).length + 1));
    if (!f) continue;
    try {
      if (f instanceof PDFTextField) {
        let s = String(v);
        const max = f.getMaxLength();
        if (max !== undefined && s.length > max) s = s.slice(0, max);
        f.setText(s === '' ? undefined : s);
      } else if (f instanceof PDFCheckBox) {
        if (v === true) f.check();
        else f.uncheck();
      } else if (f instanceof PDFRadioGroup) {
        if (typeof v === 'string' && v) {
          // PDFs that carry an option list name their states 0, 1, 2...; pdf-lib selects by option name.
          const opts = f.getOptions();
          f.select(opts.includes(v) ? v : (opts[Number(v)] ?? v));
        } else f.clear();
      } else if (f instanceof PDFDropdown || f instanceof PDFOptionList) {
        if (typeof v === 'string' && v) f.select(v);
        else f.clear();
      }
    } catch {
      ok = false;
    }
  }
  try {
    form.updateFieldAppearances();
  } catch {
    // Characters outside the standard font: ask the viewer to draw the fields itself.
    form.acroForm.dict.set(PDFName.of('NeedAppearances'), PDFBool.True);
    ok = false;
  }
  return ok;
}

async function stampMarks(out: PDFDocument, page: PDFPage, p: PageRef, locked: boolean) {
  if (!locked) return writeMarks(out, page, p);
  const layer = annotLayer(p, p.annots, 3);
  if (!layer) return;
  const img = await out.embedPng(await toPng(layer));
  const mb = page.getMediaBox();
  page.drawImage(img, { x: mb.x, y: mb.y, width: mb.width, height: mb.height });
}

/**
 * Vector-preserving export: pages are copied as-is. Marks are written as real annotations that other apps and Inkly can\n * edit, or, when locked, burned into the page as a picture.
 * Typed form values are written into the PDF's real fields. The fields stay fillable when the page
 * list is unchanged; if pages were merged, reordered or dropped, the fields are flattened instead.
 */
export async function exportPdf(d: Doc, pageUids?: string[], opts: { locked?: boolean } = {}): Promise<Uint8Array> {
  const locked = !!opts.locked;
  const unchanged =
    !pageUids && d.srcs.length === 1 && d.pages.length === d.srcs[0].pdf.numPages && d.pages.every((p, i) => p.src === 0 && p.num === i + 1);
  if (unchanged && hasValues(d, 0)) {
    const sd = await PDFDocument.load(d.srcs[0].bytes, { ignoreEncryption: false });
    fillForm(sd, 0, d.form!);
    for (let i = 0; i < d.pages.length; i++) {
      const page = sd.getPage(i);
      page.setRotation(degrees(totalRot(d.pages[i])));
      await stampMarks(sd, page, d.pages[i], locked);
    }
    return sd.save({ useObjectStreams: false });
  }

  const out = await PDFDocument.create();
  const srcDocs = new Map<number, PDFDocument>();
  const pages = pageUids ? d.pages.filter((p) => pageUids.includes(p.uid)) : d.pages;
  for (const p of pages) {
    let sd = srcDocs.get(p.src);
    if (!sd) {
      sd = await PDFDocument.load(d.srcs[p.src].bytes, { ignoreEncryption: false });
      if (hasValues(d, p.src)) {
        fillForm(sd, p.src, d.form!);
        try {
          sd.getForm().flatten();
        } catch {
          /* leave the fields as they are */
        }
      }
      srcDocs.set(p.src, sd);
    }
    const [copied] = await out.copyPages(sd, [p.num - 1]);
    copied.setRotation(degrees(totalRot(p)));
    out.addPage(copied);
    await stampMarks(out, copied, p, locked);
  }
  return out.save({ useObjectStreams: false });
}

/** Smaller file: every page is rendered to a JPEG. Text is no longer selectable. */
export async function exportFlattened(d: Doc, pxPerPt = 1.4, quality = 0.62, onProgress?: (i: number, n: number) => void): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  let i = 0;
  for (const p of d.pages) {
    onProgress?.(i++, d.pages.length);
    const page = await d.srcs[p.src].pdf.getPage(p.num);
    const vp = page.getViewport({ scale: pxPerPt, rotation: totalRot(p) });
    const c = document.createElement('canvas');
    c.width = Math.round(vp.width);
    c.height = Math.round(vp.height);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    await drawFormValues(d, p, totalRot(p), ctx, c.width, c.height);
    drawAnnots(ctx, p.annots, c.width, c.height);
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/jpeg', quality));
    const jpg = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
    const pg = out.addPage([vp.width / pxPerPt, vp.height / pxPerPt]);
    pg.drawImage(jpg, { x: 0, y: 0, width: pg.getWidth(), height: pg.getHeight() });
  }
  return out.save();
}
