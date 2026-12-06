// Printing.
// Desktop app: WebView2's own print preview hangs in this app, so each page is drawn to a JPEG and
// sent to Rust, which shows the standard Windows Print dialog and prints through GDI (print.rs).
// Browser: pages are drawn to images in a hidden #print-root and window.print() is used;
// @media print in style.css hides everything else.
import type { Doc } from './types';
import { h, toast } from './util';
import { drawAnnots } from './annot';
import { drawFormValues } from './forms';
import { totalRot } from './pdfdoc';
import { exportImage } from './imgdoc';
import { isTauri } from './native';

const BROWSER_PX_PER_PT = 2; // 144 dpi: sharp on paper without huge memory use
const NATIVE_PX_PER_PT = 3; // 216 dpi for the real printer
const MAX_SIDE = 4200; // keeps one decoded page well under 100 MB

const toBlob = (c: HTMLCanvasElement, type: string, q?: number) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not draw a page'))), type, q));

/** Draw page `i` of the document (marks and form values included) onto a white canvas. */
async function pageCanvas(d: Doc, i: number, pxPerPt: number): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas');
  if (d.kind === 'image') {
    const bmp = await createImageBitmap(await exportImage(d, 'png', 1));
    const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return c;
  }
  const p = d.pages[i];
  const page = await d.srcs[p.src].pdf.getPage(p.num);
  const base = page.getViewport({ scale: 1, rotation: totalRot(p) });
  const scale = Math.min(pxPerPt, MAX_SIDE / Math.max(base.width, base.height));
  const vp = page.getViewport({ scale, rotation: totalRot(p) });
  c.width = Math.round(vp.width);
  c.height = Math.round(vp.height);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  await drawFormValues(d, p, totalRot(p), ctx, c.width, c.height);
  drawAnnots(ctx, p.annots, c.width, c.height);
  return c;
}

let busy = false;

async function printNative(d: Doc) {
  const { invoke } = await import('@tauri-apps/api/core');
  // The Windows Print dialog opens first, so the user picks the printer and pages before we draw.
  const plan = await invoke<{ pages: number[] } | null>('print_begin', { title: d.name, pages: d.pages.length });
  if (!plan) return;
  let ok = false;
  try {
    toast(`Sending ${plan.pages.length} page${plan.pages.length === 1 ? '' : 's'} to the printer.`);
    for (const n of plan.pages) {
      const c = await pageCanvas(d, n - 1, NATIVE_PX_PER_PT);
      const jpg = await toBlob(c, 'image/jpeg', 0.92);
      c.width = c.height = 0; // free the bitmap before the next page
      await invoke('print_page', new Uint8Array(await jpg.arrayBuffer()));
    }
    ok = true;
  } finally {
    await invoke('print_end', { abort: !ok });
  }
  toast('Sent to the printer.');
}

async function printBrowser(d: Doc) {
  toast(`Preparing ${d.pages.length} page${d.pages.length === 1 ? '' : 's'} to print.`);
  const root = h('div', { id: 'print-root', 'aria-hidden': 'true' });
  const urls: string[] = [];
  const cleanup = () => {
    root.remove();
    urls.forEach((u) => URL.revokeObjectURL(u));
    busy = false;
  };
  for (let i = 0; i < d.pages.length; i++) {
    const c = await pageCanvas(d, i, BROWSER_PX_PER_PT);
    urls.push(URL.createObjectURL(await toBlob(c, 'image/png')));
    c.width = c.height = 0;
  }
  const imgs = urls.map((u, i) => h('img', { src: u, alt: `Page ${i + 1}` }) as HTMLImageElement);
  root.append(...imgs);
  document.body.append(root);
  await Promise.all(imgs.map((im) => im.decode().catch(() => {})));
  window.addEventListener('afterprint', cleanup, { once: true });
  window.print();
}

export async function printDoc(d: Doc) {
  if (busy) return;
  busy = true;
  try {
    if (isTauri) {
      await printNative(d);
      busy = false;
    } else {
      await printBrowser(d); // clears `busy` itself after the print dialog closes
    }
  } catch (e: any) {
    console.error(e);
    document.getElementById('print-root')?.remove();
    busy = false;
    toast(`Printing failed. ${typeof e === 'string' ? e : (e?.message ?? '')}`.trim(), 'error');
  }
}
