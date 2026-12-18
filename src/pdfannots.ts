/**
 * Real PDF annotations for Inkly's marks.
 *
 * Export writes each mark as a standard annotation (Highlight, Underline, Square, Circle, Ink, FreeText, Stamp)
 * with an appearance stream, so other PDF apps show and can edit it. Each one also carries an /InklyMark entry
 * holding the original mark, so Inkly restores it exactly when the file is opened again.
 */
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRef, PDFStream, PDFString, StandardFonts, type PDFContext, type PDFFont, type PDFPage } from 'pdf-lib';
import type { Annot, PageRef } from './types';
import { LH, arrowHead, arrowWings, drawAnnots, fontOf, rotateCW, wrapLines } from './annot';
import { uid } from './util';

const KEY = PDFName.of('InklyMark');
const ENC = new TextEncoder();
const DEC = new TextDecoder();

type Pt = [number, number];
const rot = (p: PageRef) => (((p.intrinsic + p.rot) % 360) + 360) % 360;
const n = (x: number) => String(+x.toFixed(3));
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

let cc: CanvasRenderingContext2D | null = null;
function rgb(c: string): [number, number, number] {
  let s = /^#[0-9a-f]{6}$/i.test(c) ? c : '';
  if (!s) {
    cc ??= document.createElement('canvas').getContext('2d')!;
    cc.fillStyle = '#000';
    cc.fillStyle = c;
    s = cc.fillStyle;
    if (!s.startsWith('#')) {
      const v = (s.match(/[\d.]+/g) ?? ['0', '0', '0']).map(Number);
      return [v[0] / 255, v[1] / 255, v[2] / 255];
    }
  }
  return [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
}
const rg = (c: number[]) => c.map(n).join(' ');

const bb = (pts: Pt[]) => {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
};
const pad = (b: ReturnType<typeof bb>, d: number): number[] => [b.x1 - d, b.y1 - d, b.x2 + d, b.y2 + d];

function ellipsePath(cx: number, cy: number, rx: number, ry: number) {
  const k = 0.5523;
  const c = (...v: number[]) => v.map(n).join(' ');
  return [
    `${c(cx + rx, cy)} m`,
    `${c(cx + rx, cy + k * ry, cx + k * rx, cy + ry, cx, cy + ry)} c`,
    `${c(cx - k * rx, cy + ry, cx - rx, cy + k * ry, cx - rx, cy)} c`,
    `${c(cx - rx, cy - k * ry, cx - k * rx, cy - ry, cx, cy - ry)} c`,
    `${c(cx + k * rx, cy - ry, cx + rx, cy - k * ry, cx + rx, cy)} c h`,
  ].join('\n');
}

/** Maps a point on the displayed page (fractions, y down) to PDF user space on the unrotated page. */
function mapper(p: PageRef, box: { x: number; y: number }) {
  const R = rot(p);
  const upright = R % 180 === 0;
  const dw = upright ? p.w : p.h;
  const dh = upright ? p.h : p.w;
  const T = (fx: number, fy: number): Pt => {
    const X = fx * dw;
    const Y = fy * dh;
    let u: number;
    let v: number;
    if (R === 0) [u, v] = [X, Y];
    else if (R === 90) [u, v] = [Y, p.h - X];
    else if (R === 180) [u, v] = [p.w - X, p.h - Y];
    else [u, v] = [p.w - Y, X];
    return [box.x + u, box.y + p.h - v];
  };
  return { T, dw, dh, R, cos: [1, 0, -1, 0][R / 90], sin: [0, 1, 0, -1][R / 90] };
}
type Mp = ReturnType<typeof mapper>;

const fontCache = new WeakMap<PDFDocument, Record<string, PDFFont>>();
async function fontFor(doc: PDFDocument, a: Annot) {
  const f = a.font ?? 'sans';
  const b = !!a.bold;
  const i = !!a.italic || f === 'script';
  const name =
    f === 'serif'
      ? b ? (i ? StandardFonts.TimesRomanBoldItalic : StandardFonts.TimesRomanBold) : i ? StandardFonts.TimesRomanItalic : StandardFonts.TimesRoman
      : f === 'mono'
        ? b ? (i ? StandardFonts.CourierBoldOblique : StandardFonts.CourierBold) : i ? StandardFonts.CourierOblique : StandardFonts.Courier
        : b ? (i ? StandardFonts.HelveticaBoldOblique : StandardFonts.HelveticaBold) : i ? StandardFonts.HelveticaOblique : StandardFonts.Helvetica;
  let cache = fontCache.get(doc);
  if (!cache) fontCache.set(doc, (cache = {}));
  return (cache[name] ??= await doc.embedFont(name));
}

const toPng = (c: HTMLCanvasElement) =>
  new Promise<Uint8Array>((res, rej) =>
    c.toBlob(async (b) => (b ? res(new Uint8Array(await b.arrayBuffer())) : rej(new Error('Could not encode mark'))), 'image/png'),
  );

function dataUrlBytes(u: string): { bytes: Uint8Array; jpg: boolean } | null {
  const m = /^data:image\/(png|jpe?g);base64,(.*)$/s.exec(u);
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, jpg: m[1] !== 'png' };
}

interface Built {
  subtype: string;
  rect: number[];
  extra: Record<string, unknown>;
  content: string;
  res: Record<string, unknown>;
}

/** Image drawn over the mark's displayed box, turned to match the page's rotation. */
function imageBuilt(m: Mp, a: Annot, ref: PDFRef, subtype: string, extra: Record<string, unknown>): Built {
  const bw = a.w * m.dw;
  const bh = a.h * m.dh;
  const [ex, ey] = m.T(a.x, a.y + a.h);
  const b = bb([m.T(a.x, a.y), m.T(a.x + a.w, a.y + a.h)]);
  return {
    subtype,
    rect: pad(b, 0),
    extra,
    content: `q ${n(bw * m.cos)} ${n(bw * m.sin)} ${n(-bh * m.sin)} ${n(bh * m.cos)} ${n(ex)} ${n(ey)} cm /Im1 Do Q`,
    res: { XObject: { Im1: ref } },
  };
}

let scratch: CanvasRenderingContext2D | null = null;

async function build(doc: PDFDocument, a: Annot, m: Mp): Promise<Built | null> {
  const { T, dw, dh } = m;
  const col = rgb(a.color);
  switch (a.type) {
    case 'hl':
    case 'ul':
    case 'st': {
      const rects = a.rects ?? [];
      if (!rects.length) return null;
      const quads: number[] = [];
      const all: Pt[] = [];
      const lw = Math.max(0.5, a.stroke * dw);
      let content = a.type === 'hl' ? `/GS gs\n${rg(col)} rg\n` : `${n(lw)} w 1 J ${rg(col)} RG\n`;
      for (const [x, y, w, h] of rects) {
        const tl = T(x, y);
        const tr = T(x + w, y);
        const bl = T(x, y + h);
        const br = T(x + w, y + h);
        quads.push(...tl, ...tr, ...bl, ...br);
        all.push(tl, tr, bl, br);
        if (a.type === 'hl') {
          const b = bb([tl, tr, bl, br]);
          content += `${n(b.x1)} ${n(b.y1)} ${n(b.x2 - b.x1)} ${n(b.y2 - b.y1)} re f\n`;
        } else {
          const at = a.type === 'st' ? 0.55 : 0.92;
          const l = T(x, y + h * at);
          const r = T(x + w, y + h * at);
          content += `${n(l[0])} ${n(l[1])} m ${n(r[0])} ${n(r[1])} l S\n`;
        }
      }
      return {
        subtype: a.type === 'hl' ? 'Highlight' : a.type === 'st' ? 'StrikeOut' : 'Underline',
        rect: pad(bb(all), a.type === 'hl' ? 0 : lw / 2),
        extra: { QuadPoints: quads, C: col, ...(a.type === 'hl' ? { CA: 0.4 } : {}) },
        content,
        res: a.type === 'hl' ? { ExtGState: { GS: { Type: 'ExtGState', ca: 0.4, BM: 'Multiply' } } } : {},
      };
    }
    case 'redact': {
      // Only written while a redaction is still pending (recovery copy, new window); saving a file burns it in instead.
      const b = bb([T(a.x, a.y), T(a.x + a.w, a.y + a.h)]);
      return {
        subtype: 'Square',
        rect: pad(b, 0),
        extra: { C: [0, 0, 0], IC: [0, 0, 0] },
        content: `0 0 0 rg\n${n(b.x1)} ${n(b.y1)} ${n(b.x2 - b.x1)} ${n(b.y2 - b.y1)} re f`,
        res: {},
      };
    }
    case 'rect':
    case 'ellipse': {
      const b = bb([T(a.x, a.y), T(a.x + a.w, a.y + a.h)]);
      const lw = Math.max(0.25, a.stroke * dw);
      const head = `${n(lw)} w 1 j 1 J ${rg(col)} RG\n`;
      const content =
        a.type === 'rect'
          ? `${head}${n(b.x1)} ${n(b.y1)} ${n(b.x2 - b.x1)} ${n(b.y2 - b.y1)} re S`
          : `${head}${ellipsePath((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2, (b.x2 - b.x1) / 2, (b.y2 - b.y1) / 2)}\nS`;
      return {
        subtype: a.type === 'rect' ? 'Square' : 'Circle',
        rect: pad(b, lw / 2),
        extra: { C: col, BS: { W: lw, S: 'S' } },
        content,
        res: {},
      };
    }
    case 'line':
    case 'arrow': {
      const pts = a.pts ?? [];
      if (pts.length < 2) return null;
      const P = pts.slice(0, 2).map(([x, y]) => T(x, y));
      const lw = Math.max(0.25, a.stroke * dw);
      let content = `${n(lw)} w 1 j 1 J ${rg(col)} RG\n${n(P[0][0])} ${n(P[0][1])} m ${n(P[1][0])} ${n(P[1][1])} l S\n`;
      const all = [...P];
      if (a.type === 'arrow') {
        for (const w of arrowWings(pts[0], pts[1], dw, dh, arrowHead(a))) {
          const q = T(w[0], w[1]);
          all.push(q);
          content += `${n(P[1][0])} ${n(P[1][1])} m ${n(q[0])} ${n(q[1])} l S\n`;
        }
      }
      return {
        subtype: 'Line',
        rect: pad(bb(all), lw / 2),
        extra: { L: [...P[0], ...P[1]], C: col, BS: { W: lw, S: 'S' }, ...(a.type === 'arrow' ? { LE: [PDFName.of('None'), PDFName.of('OpenArrow')] } : {}) },
        content,
        res: {},
      };
    }
    case 'note': {
      // A sticky note: the standard Text annotation, so other PDF apps show the same icon and the note's words.
      const b = bb([T(a.x, a.y), T(a.x + a.w, a.y + a.h)]);
      const w = b.x2 - b.x1;
      const hh = b.y2 - b.y1;
      const nc = rgb(a.color);
      let content = `${rg(nc)} rg 0.063 0.129 0.114 RG ${n(Math.max(0.5, w * 0.05))} w\n${n(b.x1)} ${n(b.y1)} ${n(w)} ${n(hh)} re B\n${n(Math.max(0.5, w * 0.07))} w 1 J\n`;
      for (const k of [0.3, 0.5, 0.7]) {
        const yy = b.y2 - hh * k;
        content += `${n(b.x1 + w * 0.24)} ${n(yy)} m ${n(b.x1 + w * (k === 0.7 ? 0.55 : 0.76))} ${n(yy)} l S\n`;
      }
      return { subtype: 'Text', rect: pad(b, 0), extra: { Contents: PDFHexString.fromText(a.text ?? ''), Name: PDFName.of('Note'), C: nc, Open: false }, content, res: {} };
    }
    case 'stamp': {
      const text = a.text ?? '';
      const font = await fontFor(doc, { ...a, font: 'sans', bold: true, italic: false });
      let encodable = true;
      try {
        font.encodeText(text);
      } catch {
        encodable = false;
      }
      if (!encodable) {
        // Letters outside the standard fonts: the stamp is drawn as a picture of itself.
        const k = 4;
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.ceil(a.w * dw * k));
        c.height = Math.max(1, Math.ceil(a.h * dh * k));
        const x = c.getContext('2d')!;
        x.translate(-a.x * dw * k, -a.y * dh * k);
        drawAnnots(x, [a], dw * k, dh * k);
        const im = await doc.embedPng(await toPng(c));
        return imageBuilt(m, a, im.ref, 'Stamp', { Name: PDFName.of('Inkly') });
      }
      const bw = a.w * dw;
      const bh = a.h * dh;
      const lwid = Math.max(0.75, bh * 0.09);
      const r = bh * 0.16;
      const k = 0.5523;
      const X0 = a.x * dw + lwid / 2;
      const Y0 = a.y * dh + lwid / 2;
      const X1 = a.x * dw + bw - lwid / 2;
      const Y1 = a.y * dh + bh - lwid / 2;
      const P = (X: number, Y: number) => {
        const t = T(X / dw, Y / dh);
        return `${n(t[0])} ${n(t[1])}`;
      };
      const path = [
        `${P(X0 + r, Y0)} m`,
        `${P(X1 - r, Y0)} l`,
        `${P(X1 - r + k * r, Y0)} ${P(X1, Y0 + r - k * r)} ${P(X1, Y0 + r)} c`,
        `${P(X1, Y1 - r)} l`,
        `${P(X1, Y1 - r + k * r)} ${P(X1 - r + k * r, Y1)} ${P(X1 - r, Y1)} c`,
        `${P(X0 + r, Y1)} l`,
        `${P(X0 + r - k * r, Y1)} ${P(X0, Y1 - r + k * r)} ${P(X0, Y1 - r)} c`,
        `${P(X0, Y0 + r)} l`,
        `${P(X0, Y0 + r - k * r)} ${P(X0 + r - k * r, Y0)} ${P(X0 + r, Y0)} c h S`,
      ].join('\n');
      let fs = bh / 1.9;
      let tw = font.widthOfTextAtSize(text, fs);
      if (tw > bw * 0.92) {
        fs *= (bw * 0.92) / tw;
        tw = font.widthOfTextAtSize(text, fs);
      }
      const [ex, ey] = T((a.x * dw + (bw - tw) / 2) / dw, (a.y * dh + bh / 2 + fs * 0.36) / dh);
      const b = bb([T(a.x, a.y), T(a.x + a.w, a.y + a.h)]);
      const content = `${rg(col)} RG ${rg(col)} rg ${n(lwid)} w 1 j\n${path}\nBT /F1 ${n(fs)} Tf ${n(m.cos)} ${n(m.sin)} ${n(-m.sin)} ${n(m.cos)} ${n(ex)} ${n(ey)} Tm ${font.encodeText(text)} Tj ET`;
      return { subtype: 'Stamp', rect: pad(b, 0), extra: { Name: PDFName.of('Inkly') }, content, res: { Font: { F1: font.ref } } };
    }
    case 'pen': {
      const P = (a.pts ?? []).map(([x, y]) => T(x, y));
      if (!P.length) return null;
      const lw = Math.max(0.25, a.stroke * dw);
      let content = `${n(lw)} w 1 j 1 J ${rg(col)} RG ${rg(col)} rg\n`;
      if (P.length === 1) {
        content += `${ellipsePath(P[0][0], P[0][1], lw / 2, lw / 2)}\nf`;
      } else {
        let cur = P[0];
        content += `${n(cur[0])} ${n(cur[1])} m\n`;
        for (let i = 1; i < P.length - 1; i++) {
          const c = P[i];
          const e: Pt = [(P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2];
          const c1 = [cur[0] + ((c[0] - cur[0]) * 2) / 3, cur[1] + ((c[1] - cur[1]) * 2) / 3];
          const c2 = [e[0] + ((c[0] - e[0]) * 2) / 3, e[1] + ((c[1] - e[1]) * 2) / 3];
          content += `${n(c1[0])} ${n(c1[1])} ${n(c2[0])} ${n(c2[1])} ${n(e[0])} ${n(e[1])} c\n`;
          cur = e;
        }
        const l = P[P.length - 1];
        content += `${n(l[0])} ${n(l[1])} l S`;
      }
      return {
        subtype: 'Ink',
        rect: pad(bb(P), lw / 2),
        extra: { InkList: [P.flat()], C: col, BS: { W: lw, S: 'S' } },
        content,
        res: {},
      };
    }
    case 'sig': {
      const img = a.img ? dataUrlBytes(a.img) : null;
      if (!img) return null;
      const im = img.jpg ? await doc.embedJpg(img.bytes) : await doc.embedPng(img.bytes);
      return imageBuilt(m, a, im.ref, 'Stamp', { Name: 'Inkly' });
    }
    case 'text': {
      const text = a.text ?? '';
      if (!text.trim()) return null;
      const s = a.size * dw;
      const font = await fontFor(doc, a);
      scratch ??= document.createElement('canvas').getContext('2d')!;
      // Wrap exactly as the editor does (at 4x for steadier measuring), then place each line.
      scratch.font = fontOf(a, s * 4);
      const inner = a.w * dw - s * 0.2;
      const lines = a.wrap ? wrapLines(text, inner * 4, scratch) : text.split('\n');
      const encodable = lines.every((l) => {
        try {
          font.encodeText(l);
          return true;
        } catch {
          return false;
        }
      });
      const b = bb([T(a.x, a.y), T(a.x + a.w, a.y + a.h)]);
      const extra = {
        Contents: PDFHexString.fromText(text),
        DA: PDFString.of(`${rg(col)} rg /F1 ${n(s)} Tf`),
        Q: a.align === 'center' ? 1 : a.align === 'right' ? 2 : 0,
        Border: [0, 0, 0],
      };
      if (!encodable) {
        // Characters outside the standard fonts: the mark is drawn as a picture of itself.
        const k = 4;
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.ceil(a.w * dw * k));
        c.height = Math.max(1, Math.ceil(a.h * dh * k));
        const x = c.getContext('2d')!;
        x.translate(-a.x * dw * k, -a.y * dh * k);
        drawAnnots(x, [a], dw * k, dh * k);
        const im = await doc.embedPng(await toPng(c));
        return imageBuilt(m, a, im.ref, 'FreeText', extra);
      }
      let content = `${rg(col)} rg\n`;
      lines.forEach((line, i) => {
        if (!line) return;
        const lw = font.widthOfTextAtSize(line, s);
        const off = a.align === 'center' ? (inner - lw) / 2 : a.align === 'right' ? inner - lw : 0;
        const x = a.x * dw + s * 0.1 + off;
        const top = a.y * dh + s * 0.05 + i * s * LH;
        const [ex, ey] = T(x / dw, (top + s * 0.86) / dh);
        content += `BT /F1 ${n(s)} Tf ${n(m.cos)} ${n(m.sin)} ${n(-m.sin)} ${n(m.cos)} ${n(ex)} ${n(ey)} Tm ${font.encodeText(line)} Tj ET\n`;
        if (a.ul) {
          const u = bb([T(x / dw, (top + s * 1.02) / dh), T((x + lw) / dw, (top + s * 1.02 + Math.max(1, s * 0.06)) / dh)]);
          content += `${n(u.x1)} ${n(u.y1)} ${n(u.x2 - u.x1)} ${n(u.y2 - u.y1)} re f\n`;
        }
      });
      return { subtype: 'FreeText', rect: pad(b, 0), extra, content, res: { Font: { F1: font.ref } } };
    }
  }
}

/** Add one page's marks as real annotations. Call after the page's rotation has been set. */
export async function writeMarks(doc: PDFDocument, page: PDFPage, p: PageRef) {
  if (!p.annots.length) return;
  const ctx = doc.context;
  const m = mapper(p, page.getCropBox());
  for (const a of p.annots) {
    const b = await build(doc, a, m);
    if (!b) continue;
    const ap = ctx.register(ctx.stream(b.content, { Type: 'XObject', Subtype: 'Form', BBox: b.rect, Resources: b.res as any }));
    const mark = JSON.stringify({ v: 1, r: m.R, rect: b.rect.map((x) => +x.toFixed(3)), a });
    const dict = ctx.obj({
      Type: 'Annot',
      Subtype: b.subtype,
      Rect: b.rect,
      F: 4,
      NM: PDFString.of(a.id),
      AP: { N: ap },
      InklyMark: PDFHexString.of(hex(ENC.encode(mark))),
      ...b.extra,
    });
    page.node.addAnnot(ctx.register(dict));
  }
}

/* ---------- reading marks back ---------- */

function includes(bytes: Uint8Array, needle: string) {
  const nd = ENC.encode(needle);
  outer: for (let i = 0; i <= bytes.length - nd.length; i++) {
    if (bytes[i] !== nd[0]) continue;
    for (let j = 1; j < nd.length; j++) if (bytes[i + j] !== nd[j]) continue outer;
    return true;
  }
  return false;
}

function drop(ctx: PDFContext, ref: PDFRef | undefined, dict: PDFDict) {
  const n = dict.lookupMaybe(PDFName.of('AP'), PDFDict)?.get(PDFName.of('N'));
  if (n instanceof PDFRef) {
    const st = ctx.lookup(n);
    if (st instanceof PDFStream) {
      const xo = st.dict.lookupMaybe(PDFName.of('Resources'), PDFDict)?.lookupMaybe(PDFName.of('XObject'), PDFDict);
      xo?.entries().forEach(([, v]) => {
        if (v instanceof PDFRef) ctx.delete(v);
      });
    }
    ctx.delete(n);
  }
  if (ref) ctx.delete(ref);
}

/**
 * Pull Inkly's own marks out of a PDF it saved earlier. Returns the file without them (so the viewer does not
 * draw them twice and a re-save does not duplicate them) and the marks per page index. Annotations another app
 * has moved or edited are left in the file untouched.
 */
export async function extractMarks(bytes: Uint8Array): Promise<{ bytes: Uint8Array; marks: Record<number, Annot[]> } | null> {
  if (!includes(bytes, '/InklyMark')) return null;
  let sd: PDFDocument;
  try {
    sd = await PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false });
  } catch {
    return null;
  }
  const marks: Record<number, Annot[]> = {};
  let found = 0;
  sd.getPages().forEach((page, pi) => {
    const arr = page.node.Annots();
    if (!arr) return;
    const cur = page.getRotation().angle;
    const box = page.getCropBox();
    for (let i = arr.size() - 1; i >= 0; i--) {
      const dict = arr.lookupMaybe(i, PDFDict);
      const mk = dict?.lookupMaybe(KEY, PDFString, PDFHexString);
      if (!dict || !mk) continue;
      let info: { r: number; rect: number[]; a: Annot };
      try {
        info = JSON.parse(DEC.decode(mk.asBytes()));
      } catch {
        continue;
      }
      const a = info?.a;
      if (!a || !Array.isArray(info.rect)) continue;
      const rect = dict.lookupMaybe(PDFName.of('Rect'), PDFArray)?.asRectangle();
      if (!rect) continue;
      const moved = [rect.x, rect.y, rect.x + rect.width, rect.y + rect.height].some((v, k) => Math.abs(v - info.rect[k]) > 0.6);
      if (moved) continue;
      if (a.type === 'text' || a.type === 'note') {
        const c = dict.lookupMaybe(PDFName.of('Contents'), PDFString, PDFHexString)?.decodeText();
        if (c !== undefined && c !== (a.text ?? '')) continue;
      }
      // If another app turned the page since, turn the mark with it.
      const swap = info.r % 180 !== 0;
      let aw = swap ? box.height : box.width;
      let ah = swap ? box.width : box.height;
      for (let k = (((cur - info.r) % 360) + 360) % 360; k > 0; k -= 90) {
        rotateCW([a], aw / ah);
        [aw, ah] = [ah, aw];
      }
      a.id = uid('a');
      (marks[pi] ??= []).unshift(a);
      const ref = arr.get(i);
      arr.remove(i);
      drop(sd.context, ref instanceof PDFRef ? ref : undefined, dict);
      found++;
    }
  });
  if (!found) return null;
  return { bytes: await sd.save({ useObjectStreams: false }), marks };
}
