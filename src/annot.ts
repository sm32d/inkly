import type { Annot, FontId, R4, P2 } from './types';

const imgCache = new Map<string, HTMLImageElement>();
let onImgReady: () => void = () => {};
export function setImgReadyHandler(fn: () => void) {
  onImgReady = fn;
}
export function getImg(src: string): HTMLImageElement | null {
  let im = imgCache.get(src);
  if (!im) {
    im = new Image();
    im.onload = () => onImgReady();
    im.src = src;
    imgCache.set(src, im);
  }
  return im.complete && im.naturalWidth ? im : null;
}

export const FONT = '"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif';
export const LH = 1.28;

export const FONTS: Record<FontId, { label: string; css: string }> = {
  sans: { label: 'Segoe UI', css: FONT },
  serif: { label: 'Georgia', css: 'Georgia,"Times New Roman",serif' },
  mono: { label: 'Cascadia Mono', css: '"Cascadia Mono",Consolas,"Courier New",monospace' },
  script: { label: 'Segoe Script', css: '"Segoe Script","Segoe UI",cursive' },
};
type TextFmt = Pick<Annot, 'font' | 'bold' | 'italic' | 'ul' | 'align'>;
/** CSS font shorthand for a text annotation at a given pixel size. */
export const fontOf = (f: TextFmt, px: number) =>
  `${f.italic ? 'italic ' : ''}${f.bold ? '700 ' : ''}${px}px ${FONTS[f.font ?? 'sans'].css}`;

export function bboxOfRects(rects: R4[]) {
  const x1 = Math.min(...rects.map((r) => r[0]));
  const y1 = Math.min(...rects.map((r) => r[1]));
  const x2 = Math.max(...rects.map((r) => r[0] + r[2]));
  const y2 = Math.max(...rects.map((r) => r[1] + r[3]));
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

export function bboxOfPts(pts: P2[]) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

let scratch: CanvasRenderingContext2D | null = null;
/** Measure a text annotation; returns size as fractions of a W x H page. */
export function measureText(text: string, size: number, W: number, H: number, f: TextFmt = {}, wrapW?: number) {
  scratch ??= document.createElement('canvas').getContext('2d')!;
  const px = size * W;
  scratch.font = fontOf(f, px);
  if (wrapW) {
    const lines = wrapLines(text, wrapW * W - px * 0.2, scratch);
    return { w: wrapW, h: (lines.length * px * LH + px * 0.1) / H };
  }
  const lines = text.split('\n');
  const wpx = Math.max(...lines.map((l) => scratch!.measureText(l || ' ').width));
  return { w: (wpx + px * 0.2) / W, h: (lines.length * px * LH + px * 0.1) / H };
}

/** Greedy word wrap to maxPx using the context's current font; long words break by character. */
export function wrapLines(text: string, maxPx: number, ctx: CanvasRenderingContext2D): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/(?<= )/)) {
      const trial = line + word;
      if (line && ctx.measureText(trial.trimEnd()).width > maxPx) {
        out.push(line.trimEnd());
        line = '';
      }
      let rest = word;
      while (ctx.measureText(rest.trimEnd()).width > maxPx && rest.length > 1) {
        let n = rest.length - 1;
        while (n > 1 && ctx.measureText(rest.slice(0, n)).width > maxPx) n--;
        out.push(rest.slice(0, n));
        rest = rest.slice(n);
      }
      line += rest;
    }
    out.push(line.trimEnd());
  }
  return out;
}

export function drawAnnots(
  ctx: CanvasRenderingContext2D,
  annots: Annot[],
  W: number,
  H: number,
  /** `preview` is the editing view: redactions are see-through so you can check what they cover. Everywhere else they are solid black. */
  opts: { selected?: string | null; accent?: string; skip?: string | null; preview?: boolean } = {},
) {
  for (const a of annots) {
    if (a.id === opts.skip) continue;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    switch (a.type) {
      case 'hl':
        ctx.globalAlpha = 0.4;
        ctx.fillStyle = a.color;
        for (const r of a.rects ?? []) ctx.fillRect(r[0] * W, r[1] * H, r[2] * W, r[3] * H);
        break;
      case 'ul':
        ctx.strokeStyle = a.color;
        ctx.lineWidth = Math.max(1.2, a.stroke * W);
        for (const r of a.rects ?? []) {
          const y = (r[1] + r[3] * 0.92) * H;
          ctx.beginPath();
          ctx.moveTo(r[0] * W, y);
          ctx.lineTo((r[0] + r[2]) * W, y);
          ctx.stroke();
        }
        break;
      case 'rect':
        ctx.strokeStyle = a.color;
        ctx.lineWidth = a.stroke * W;
        ctx.strokeRect(a.x * W, a.y * H, a.w * W, a.h * H);
        break;
      case 'redact':
        if (opts.preview) {
          ctx.fillStyle = 'rgba(0,0,0,0.55)';
          ctx.fillRect(a.x * W, a.y * H, a.w * W, a.h * H);
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(a.x * W + 0.5, a.y * H + 0.5, a.w * W - 1, a.h * H - 1);
        } else {
          ctx.fillStyle = '#000';
          ctx.fillRect(Math.floor(a.x * W), Math.floor(a.y * H), Math.ceil(a.w * W) + 1, Math.ceil(a.h * H) + 1);
        }
        break;
      case 'ellipse':
        ctx.strokeStyle = a.color;
        ctx.lineWidth = a.stroke * W;
        ctx.beginPath();
        ctx.ellipse((a.x + a.w / 2) * W, (a.y + a.h / 2) * H, (a.w * W) / 2, (a.h * H) / 2, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      case 'pen': {
        const p = a.pts ?? [];
        ctx.strokeStyle = a.color;
        ctx.lineWidth = a.stroke * W;
        ctx.beginPath();
        if (p.length === 1) {
          ctx.arc(p[0][0] * W, p[0][1] * H, ctx.lineWidth / 2, 0, Math.PI * 2);
          ctx.fillStyle = a.color;
          ctx.fill();
        } else if (p.length > 1) {
          ctx.moveTo(p[0][0] * W, p[0][1] * H);
          for (let i = 1; i < p.length - 1; i++) {
            const mx = ((p[i][0] + p[i + 1][0]) / 2) * W;
            const my = ((p[i][1] + p[i + 1][1]) / 2) * H;
            ctx.quadraticCurveTo(p[i][0] * W, p[i][1] * H, mx, my);
          }
          const l = p[p.length - 1];
          ctx.lineTo(l[0] * W, l[1] * H);
          ctx.stroke();
        }
        break;
      }
      case 'text': {
        const px = a.size * W;
        ctx.fillStyle = a.color;
        ctx.font = fontOf(a, px);
        ctx.textBaseline = 'top';
        const inner = a.w * W - px * 0.2;
        (a.wrap ? wrapLines(a.text ?? '', inner, ctx) : (a.text ?? '').split('\n')).forEach((line, i) => {
          const lw = ctx.measureText(line).width;
          const off = a.align === 'center' ? (inner - lw) / 2 : a.align === 'right' ? inner - lw : 0;
          const x = a.x * W + px * 0.1 + off;
          const y = a.y * H + px * 0.05 + i * px * LH;
          ctx.fillText(line, x, y);
          if (a.ul && line) {
            ctx.fillRect(x, y + px * 1.02, lw, Math.max(1, px * 0.06));
          }
        });
        break;
      }
      case 'sig': {
        const im = a.img ? getImg(a.img) : null;
        if (im) ctx.drawImage(im, a.x * W, a.y * H, a.w * W, a.h * H);
        break;
      }
    }
    ctx.restore();
  }
  const sel = annots.find((a) => a.id === opts.selected);
  if (sel) {
    ctx.save();
    ctx.strokeStyle = opts.accent ?? '#17806e';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    const pad = 4;
    ctx.strokeRect(sel.x * W - pad, sel.y * H - pad, sel.w * W + pad * 2, sel.h * H + pad * 2);
    if (canResize(sel)) {
      ctx.setLineDash([]);
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.rect((sel.x + sel.w) * W + pad - 5, (sel.y + sel.h) * H + pad - 5, 10, 10);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

export const canResize = (a: Annot) => a.type === 'rect' || a.type === 'ellipse' || a.type === 'sig' || a.type === 'text' || a.type === 'redact';

export function hit(a: Annot, fx: number, fy: number, W: number, H: number): boolean {
  const tx = 6 / W;
  const ty = 6 / H;
  if (a.type === 'hl' || a.type === 'ul')
    return (a.rects ?? []).some((r) => fx >= r[0] - tx && fx <= r[0] + r[2] + tx && fy >= r[1] - ty && fy <= r[1] + r[3] + ty);
  if (a.type === 'pen') {
    const p = a.pts ?? [];
    const tol = Math.max(8, a.stroke * W * 1.5);
    for (let i = 0; i < p.length; i++) {
      const [x1, y1] = [p[i][0] * W, p[i][1] * H];
      const [x2, y2] = i + 1 < p.length ? [p[i + 1][0] * W, p[i + 1][1] * H] : [x1, y1];
      const px = fx * W;
      const py = fy * H;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const t = dx || dy ? clampT(((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)) : 0;
      if (Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)) <= tol) return true;
    }
    return false;
  }
  if (a.type === 'rect' || a.type === 'ellipse') {
    // Hit the outline or inside; shapes are unfilled but easier to grab when inside.
    return fx >= a.x - tx && fx <= a.x + a.w + tx && fy >= a.y - ty && fy <= a.y + a.h + ty;
  }
  return fx >= a.x - tx && fx <= a.x + a.w + tx && fy >= a.y - ty && fy <= a.y + a.h + ty;
}
const clampT = (t: number) => Math.min(1, Math.max(0, t));

export function moveBy(a: Annot, dx: number, dy: number) {
  a.x += dx;
  a.y += dy;
  a.rects?.forEach((r) => {
    r[0] += dx;
    r[1] += dy;
  });
  a.pts?.forEach((p) => {
    p[0] += dx;
    p[1] += dy;
  });
}

export function resizeTo(a: Annot, w: number, h: number, W: number, H: number) {
  w = Math.max(w, 12 / W);
  h = Math.max(h, 12 / H);
  if (a.type === 'sig') {
    a.w = w;
    a.h = (w * W * (a.ar ?? 0.3)) / H;
  } else if (a.type === 'text') {
    // Dragging the handle sets the box width; text wraps inside it and the height follows.
    a.wrap = true;
    a.w = Math.max(w, (a.size * W * 2) / W);
    a.h = measureText(a.text ?? '', a.size, W, H, a, a.w).h;
  } else {
    a.w = w;
    a.h = h;
  }
}

/** Rotate a page's annotations 90 degrees clockwise. aspect = old displayed W/H. */
export function rotateCW(annots: Annot[], aspect: number) {
  const mapPt = (x: number, y: number): P2 => [1 - y, x];
  for (const a of annots) {
    if (a.type === 'text' || a.type === 'sig') {
      const cx = a.x + a.w / 2;
      const cy = a.y + a.h / 2;
      const [nx, ny] = mapPt(cx, cy);
      const nw = a.w * aspect;
      const nh = a.h / aspect;
      a.w = nw;
      a.h = nh;
      a.x = nx - nw / 2;
      a.y = ny - nh / 2;
    } else if (a.type === 'rect' || a.type === 'ellipse' || a.type === 'redact') {
      const nx = 1 - (a.y + a.h);
      const ny = a.x;
      [a.w, a.h] = [a.h, a.w];
      a.x = nx;
      a.y = ny;
    } else if (a.type === 'pen') {
      a.pts = (a.pts ?? []).map(([x, y]) => mapPt(x, y));
      Object.assign(a, bboxOfPts(a.pts));
    } else {
      a.rects = (a.rects ?? []).map(([x, y, w, h]) => {
        const nx = 1 - (y + h);
        return [nx, x, h, w] as R4;
      });
      Object.assign(a, bboxOfRects(a.rects));
    }
    a.stroke *= aspect;
    a.size *= aspect;
  }
}

export function rotateAnnots(annots: Annot[], dir: 1 | -1, aspect: number) {
  if (dir === 1) return rotateCW(annots, aspect);
  rotateCW(annots, aspect);
  rotateCW(annots, 1 / aspect);
  rotateCW(annots, aspect);
}

/** Remap annotations after cropping an image to the fractional rect c. */
export function cropAnnots(annots: Annot[], c: { x: number; y: number; w: number; h: number }) {
  for (const a of annots) {
    a.x = (a.x - c.x) / c.w;
    a.y = (a.y - c.y) / c.h;
    a.w /= c.w;
    a.h /= c.h;
    a.stroke /= c.w;
    a.size /= c.w;
    a.rects = a.rects?.map(([x, y, w, h]) => [(x - c.x) / c.w, (y - c.y) / c.h, w / c.w, h / c.h] as R4);
    a.pts = a.pts?.map(([x, y]) => [(x - c.x) / c.w, (y - c.y) / c.h] as P2);
  }
}
