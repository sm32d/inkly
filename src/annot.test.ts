import { describe, expect, it } from 'vitest';
import type { Annot, R4 } from './types';
import { bboxOfPts, bboxOfRects, cropAnnots, moveBy, rotateAnnots, rotateCW } from './annot';

const base = { color: '#112233', stroke: 0.004, size: 0.02 };

/** One mark of every type, with geometry that is consistent (bbox matches rects/pts). */
function marks(): Annot[] {
  const rects: R4[] = [
    [0.1, 0.2, 0.3, 0.03],
    [0.1, 0.24, 0.2, 0.03],
  ];
  const pts: [number, number][] = [
    [0.2, 0.6],
    [0.35, 0.65],
    [0.5, 0.58],
  ];
  return [
    { id: 'hl', type: 'hl', ...base, ...bboxOfRects(rects), rects },
    { id: 'ul', type: 'ul', ...base, ...bboxOfRects(rects), rects: rects.map((r) => [...r] as R4) },
    { id: 'rect', type: 'rect', ...base, x: 0.1, y: 0.4, w: 0.3, h: 0.1 },
    { id: 'ell', type: 'ellipse', ...base, x: 0.55, y: 0.35, w: 0.2, h: 0.12 },
    { id: 'pen', type: 'pen', ...base, ...bboxOfPts(pts), pts },
    { id: 'txt', type: 'text', ...base, x: 0.15, y: 0.8, w: 0.4, h: 0.05, text: 'Hello' },
    { id: 'sig', type: 'sig', ...base, x: 0.6, y: 0.85, w: 0.25, h: 0.07, ar: 0.3, img: 'data:image/png;base64,AAAA' },
    { id: 'st', type: 'st', ...base, ...bboxOfRects(rects), rects: rects.map((r) => [...r] as R4) },
    { id: 'line', type: 'line', ...base, ...bboxOfPts([[0.1, 0.9], [0.4, 0.95]]), pts: [[0.1, 0.9], [0.4, 0.95]] },
    { id: 'arrow', type: 'arrow', ...base, ...bboxOfPts([[0.7, 0.5], [0.5, 0.45]]), pts: [[0.7, 0.5], [0.5, 0.45]] },
    { id: 'note', type: 'note', ...base, x: 0.8, y: 0.1, w: 0.03, h: 0.0232, text: 'Hi' },
    { id: 'stamp', type: 'stamp', ...base, x: 0.55, y: 0.05, w: 0.22, h: 0.045, text: 'APPROVED', ar: 0.2 },
  ];
}

/** Compare two mark lists number by number, so float noise never fails a test. */
function expectClose(a: Annot[], b: Annot[]) {
  expect(a).toHaveLength(b.length);
  const walk = (x: unknown, y: unknown, path: string) => {
    if (typeof x === 'number' && typeof y === 'number') return expect(x, path).toBeCloseTo(y, 9);
    if (Array.isArray(x) && Array.isArray(y)) {
      expect(x.length, path).toBe(y.length);
      return x.forEach((v, i) => walk(v, y[i], `${path}[${i}]`));
    }
    if (x && y && typeof x === 'object') {
      expect(Object.keys(x as object).sort(), path).toEqual(Object.keys(y as object).sort());
      return Object.keys(x as object).forEach((k) => walk((x as any)[k], (y as any)[k], `${path}.${k}`));
    }
    expect(x, path).toEqual(y);
  };
  a.forEach((m, i) => walk(m, b[i], `${m.type}`));
}

describe('rotateCW', () => {
  it('turns a redaction box like a rectangle', () => {
    const r = { id: 'x', type: 'redact', ...base, x: 0.1, y: 0.2, w: 0.3, h: 0.1 } as Annot;
    rotateCW([r], 1);
    expect([r.x, r.y, r.w, r.h].map((v) => +v.toFixed(3))).toEqual([0.7, 0.1, 0.1, 0.3]);
  });

  it('moves a rectangle the way a clockwise page turn does', () => {
    const [r] = [{ id: 'r', type: 'rect', ...base, x: 0.1, y: 0.2, w: 0.3, h: 0.1 } as Annot];
    rotateCW([r], 1);
    // Top-left (0.1, 0.2) of a w x h box ends up at x = 1 - (y + h), y = x, with w and h swapped.
    expect(r.x).toBeCloseTo(0.7);
    expect(r.y).toBeCloseTo(0.1);
    expect(r.w).toBeCloseTo(0.1);
    expect(r.h).toBeCloseTo(0.3);
  });

  it('maps pen points to (1 - y, x) and refreshes the bounding box', () => {
    const [p] = marks().filter((m) => m.type === 'pen');
    rotateCW([p], 1);
    expect(p.pts![0][0]).toBeCloseTo(1 - 0.6);
    expect(p.pts![0][1]).toBeCloseTo(0.2);
    expect(p).toMatchObject(bboxOfPts(p.pts!));
  });

  it('scales stroke width and font size by the aspect (they are fractions of page width)', () => {
    const [r] = [{ id: 'r', type: 'rect', ...base, x: 0, y: 0, w: 0.1, h: 0.1 } as Annot];
    rotateCW([r], 0.75);
    expect(r.stroke).toBeCloseTo(base.stroke * 0.75);
    expect(r.size).toBeCloseTo(base.size * 0.75);
  });

  it('turns four times back to where it started, for every mark type', () => {
    const start = marks();
    const turned = structuredClone(start);
    const aspect = 612 / 792; // a portrait page: the aspect alternates as the page turns
    rotateCW(turned, aspect);
    rotateCW(turned, 1 / aspect);
    rotateCW(turned, aspect);
    rotateCW(turned, 1 / aspect);
    expectClose(turned, start);
  });

  it('keeps text and signature boxes centred on the same spot', () => {
    const [t] = marks().filter((m) => m.type === 'text');
    const cx = t.x + t.w / 2;
    const cy = t.y + t.h / 2;
    rotateCW([t], 1);
    expect(t.x + t.w / 2).toBeCloseTo(1 - cy);
    expect(t.y + t.h / 2).toBeCloseTo(cx);
  });
});

describe('rotateAnnots', () => {
  it('rotating left undoes rotating right', () => {
    const start = marks();
    const m = structuredClone(start);
    const aspect = 612 / 792;
    rotateAnnots(m, 1, aspect); // page is now landscape: aspect inverts
    rotateAnnots(m, -1, 1 / aspect);
    expectClose(m, start);
  });
});

describe('moveBy', () => {
  it('moves the box together with its rects and points', () => {
    const m = marks();
    const before = structuredClone(m);
    m.forEach((a) => moveBy(a, 0.05, -0.02));
    m.forEach((a, i) => {
      expect(a.x).toBeCloseTo(before[i].x + 0.05);
      expect(a.y).toBeCloseTo(before[i].y - 0.02);
      a.rects?.forEach((r, k) => expect(r[0]).toBeCloseTo(before[i].rects![k][0] + 0.05));
      a.pts?.forEach((p, k) => expect(p[1]).toBeCloseTo(before[i].pts![k][1] - 0.02));
    });
  });
});

describe('cropAnnots', () => {
  it('re-expresses marks as fractions of the cropped area', () => {
    const [r] = [{ id: 'r', type: 'rect', ...base, x: 0.5, y: 0.5, w: 0.2, h: 0.1 } as Annot];
    cropAnnots([r], { x: 0.25, y: 0.25, w: 0.5, h: 0.5 });
    expect(r.x).toBeCloseTo(0.5);
    expect(r.y).toBeCloseTo(0.5);
    expect(r.w).toBeCloseTo(0.4);
    expect(r.h).toBeCloseTo(0.2);
    expect(r.stroke).toBeCloseTo(base.stroke / 0.5);
  });
});
