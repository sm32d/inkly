import { PDFDocument } from 'pdf-lib';
import type { Doc, ImgState, PageRef } from './types';
import { uid } from './util';
import { drawAnnots, cropAnnots } from './annot';

const PT = 0.75; // one image pixel = 0.75pt, so 100% zoom shows 1:1 pixels

export async function openImage(file: Blob, name: string): Promise<Doc> {
  const bmp = await createImageBitmap(file);
  const img: ImgState = { bmp, bright: 0, contrast: 0, sat: 0, outW: null, fmt: 'png', quality: 0.9 };
  const page: PageRef = { uid: uid('p'), src: -1, num: 1, intrinsic: 0, rot: 0, w: bmp.width * PT, h: bmp.height * PT, annots: [] };
  return {
    id: uid('d'), name, kind: 'image', srcs: [], pages: [page], img,
    zoom: 1, fit: true, mode: 'cont', cur: 0, sel: [], dirty: false, exported: false, undo: [], redo: [],
  };
}

export const filterOf = (i: ImgState) =>
  `brightness(${1 + i.bright / 100}) contrast(${1 + i.contrast / 100}) saturate(${1 + i.sat / 100})`;

export const isAdjusted = (i: ImgState) => i.bright !== 0 || i.contrast !== 0 || i.sat !== 0;

/** Draw the (rotated, adjusted) image into a canvas of W x H device pixels. */
export function drawImageDoc(d: Doc, ctx: CanvasRenderingContext2D, W: number, H: number) {
  const i = d.img!;
  const p = d.pages[0];
  const rot = (((p.rot % 360) + 360) % 360) * (Math.PI / 180);
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.filter = filterOf(i);
  ctx.translate(W / 2, H / 2);
  ctx.rotate(rot);
  const swap = Math.round(rot / (Math.PI / 2)) % 2 === 1;
  const dw = swap ? H : W;
  const dh = swap ? W : H;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(i.bmp, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

/** Bake the current rotation and a fractional crop into a new bitmap. */
export async function bakeCrop(d: Doc, c: { x: number; y: number; w: number; h: number }) {
  const i = d.img!;
  const p = d.pages[0];
  const swap = Math.abs(p.rot) % 180 === 90;
  const W = swap ? i.bmp.height : i.bmp.width;
  const H = swap ? i.bmp.width : i.bmp.height;
  const full = document.createElement('canvas');
  full.width = W;
  full.height = H;
  const f = full.getContext('2d')!;
  f.translate(W / 2, H / 2);
  f.rotate((p.rot * Math.PI) / 180);
  const dw = swap ? H : W;
  const dh = swap ? W : H;
  f.drawImage(i.bmp, -dw / 2, -dh / 2, dw, dh);
  const sx = Math.round(c.x * W);
  const sy = Math.round(c.y * H);
  const sw = Math.max(1, Math.round(c.w * W));
  const sh = Math.max(1, Math.round(c.h * H));
  const bmp = await createImageBitmap(full, sx, sy, sw, sh);
  i.bmp = bmp;
  i.outW = null;
  p.rot = 0;
  p.w = bmp.width * PT;
  p.h = bmp.height * PT;
  cropAnnots(p.annots, { x: sx / W, y: sy / H, w: sw / W, h: sh / H });
}

export const outputSize = (d: Doc) => {
  const i = d.img!;
  const p = d.pages[0];
  const swap = Math.abs(p.rot) % 180 === 90;
  const nw = swap ? i.bmp.height : i.bmp.width;
  const nh = swap ? i.bmp.width : i.bmp.height;
  const w = i.outW ?? nw;
  return { w, h: Math.round((w * nh) / nw), nw, nh };
};

export async function exportImage(d: Doc, fmt: 'png' | 'jpeg' | 'webp', quality: number): Promise<Blob> {
  const { w, h } = outputSize(d);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  if (fmt === 'jpeg') {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
  }
  const layer = document.createElement('canvas');
  layer.width = w;
  layer.height = h;
  drawImageDoc(d, layer.getContext('2d')!, w, h);
  ctx.drawImage(layer, 0, 0);
  drawAnnots(ctx, d.pages[0].annots, w, h);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode image'))), `image/${fmt}`, quality));
}

export async function imageToPdf(d: Doc, paper = "original"): Promise<Uint8Array> {
  const blob = await exportImage(d, 'png', 1);
  const out = await PDFDocument.create();
  const img = await out.embedPng(new Uint8Array(await blob.arrayBuffer()));
  const [w, h] = paper === 'A4' ? [595.28, 841.89] : paper === 'Letter' ? [612, 792] : [img.width * PT, img.height * PT];
  const page = out.addPage([w, h]);
  const {width, height} = img.scaleToFit(w,h);
  page.drawImage(img, { x:(w-width)/2, y:(h-height)/2, width, height });
  return out.save();
}
