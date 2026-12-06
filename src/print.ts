// Printing: pages (with marks and form values) are drawn to images in a hidden #print-root,
// then the system print dialog is opened. @media print in style.css hides everything else.
import type { Doc } from './types';
import { h, toast } from './util';
import { drawAnnots } from './annot';
import { drawFormValues } from './forms';
import { totalRot } from './pdfdoc';
import { exportImage } from './imgdoc';

const PX_PER_PT = 2; // 144 dpi: sharp on paper without huge memory use

const blobOf = (c: HTMLCanvasElement) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not draw a page'))), 'image/png'));

async function pageImages(d: Doc, onProgress: (i: number, n: number) => void): Promise<string[]> {
  if (d.kind === 'image') {
    onProgress(0, 1);
    return [URL.createObjectURL(await exportImage(d, 'png', 1))];
  }
  const urls: string[] = [];
  for (let i = 0; i < d.pages.length; i++) {
    onProgress(i, d.pages.length);
    const p = d.pages[i];
    const page = await d.srcs[p.src].pdf.getPage(p.num);
    const vp = page.getViewport({ scale: PX_PER_PT, rotation: totalRot(p) });
    const c = document.createElement('canvas');
    c.width = Math.round(vp.width);
    c.height = Math.round(vp.height);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    await drawFormValues(d, p, totalRot(p), ctx, c.width, c.height);
    drawAnnots(ctx, p.annots, c.width, c.height);
    urls.push(URL.createObjectURL(await blobOf(c)));
    c.width = c.height = 0; // free the bitmap
  }
  return urls;
}

let busy = false;

export async function printDoc(d: Doc) {
  if (busy) return;
  busy = true;
  const note = d.pages.length > 20 ? ' This may take a moment.' : '';
  toast(`Preparing ${d.pages.length} page${d.pages.length === 1 ? '' : 's'} to print.${note}`);
  const root = h('div', { id: 'print-root', 'aria-hidden': 'true' });
  let urls: string[] = [];
  try {
    urls = await pageImages(d, () => {});
    const imgs = urls.map((u, i) => h('img', { src: u, alt: `Page ${i + 1}` }) as HTMLImageElement);
    root.append(...imgs);
    document.body.append(root);
    await Promise.all(imgs.map((im) => im.decode().catch(() => {})));
    const done = () => {
      window.removeEventListener('afterprint', done);
      root.remove();
      urls.forEach((u) => URL.revokeObjectURL(u));
      busy = false;
    };
    window.addEventListener('afterprint', done);
    window.print();
  } catch (e: any) {
    console.error(e);
    root.remove();
    urls.forEach((u) => URL.revokeObjectURL(u));
    busy = false;
    toast(`Printing failed. ${e?.message ?? ''}`.trim(), 'error');
  }
}
