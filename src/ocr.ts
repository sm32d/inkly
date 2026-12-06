// Text recognition for scanned pages. Runs entirely on this PC: the engine and English data ship inside the
// app (public/ocr, copied by scripts/copy-ocr.mjs) and are loaded only when the user asks for it.
import type { Doc, PageRef } from './types';
import { pageText } from './pdfdoc';
import { wordsToFractions, type OcrWord } from './ocrmath';

const base = (file: string) => new URL(`ocr/${file}`, new URL(import.meta.env.BASE_URL, location.href)).href;

/** Pages with no text of their own (and not recognised yet): scans and photographed pages. */
export async function pagesNeedingOcr(d: Doc): Promise<PageRef[]> {
  const out: PageRef[] = [];
  for (const p of d.pages) {
    if (p.ocr) continue;
    if ((await pageText(d, p)).trim().length < 5) out.push(p);
  }
  return out;
}

/** Draw a page in its native orientation, about 216 dpi, capped so huge pages stay manageable. */
async function renderNative(d: Doc, p: PageRef): Promise<HTMLCanvasElement> {
  const page = await d.srcs[p.src].pdf.getPage(p.num);
  const scale = Math.min(3, 4200 / Math.max(p.w, p.h));
  const vp = page.getViewport({ scale, rotation: 0 });
  const c = document.createElement('canvas');
  c.width = Math.round(vp.width);
  c.height = Math.round(vp.height);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return c;
}

/**
 * Recognise the given pages. Calls `onPage(done)` after each, stops early if `cancelled()` turns true, and returns
 * the words per page uid (only for pages that finished).
 */
export async function recognisePages(
  d: Doc,
  pages: PageRef[],
  onPage: (done: number) => void,
  cancelled: () => boolean,
): Promise<Map<string, OcrWord[]>> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    workerPath: base('worker.min.js'),
    corePath: base('tesseract-core-simd-lstm.wasm.js'),
    langPath: base(''),
    gzip: true,
    cacheMethod: 'none',
  });
  const out = new Map<string, OcrWord[]>();
  try {
    let done = 0;
    for (const p of pages) {
      if (cancelled()) break;
      const canvas = await renderNative(d, p);
      const { data } = await worker.recognize(canvas, {}, { blocks: true });
      const words = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((pa) => pa.lines.flatMap((l) => l.words)));
      out.set(p.uid, wordsToFractions(words, canvas.width, canvas.height));
      onPage(++done);
    }
  } finally {
    await worker.terminate();
  }
  return out;
}
