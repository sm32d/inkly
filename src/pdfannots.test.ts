import { describe, expect, it } from 'vitest';
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFString, degrees } from 'pdf-lib';
import type { Annot, PageRef, R4 } from './types';
import { bboxOfPts, bboxOfRects, rotateCW } from './annot';
import { extractMarks, writeMarks } from './pdfannots';

const W = 612;
const H = 792;
const base = { color: '#aa3311', stroke: 0.004, size: 0.03 };
// 1x1 transparent PNG, enough for the signature stamp to embed.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function marks(): Annot[] {
  const rects: R4[] = [
    [0.1, 0.2, 0.3, 0.03],
    [0.1, 0.24, 0.2, 0.03],
  ];
  const pts: [number, number][] = [
    [0.2, 0.6],
    [0.35, 0.65],
    [0.5, 0.58],
    [0.6, 0.62],
  ];
  return [
    { id: 'hl', type: 'hl', ...base, ...bboxOfRects(rects), rects },
    { id: 'ul', type: 'ul', ...base, ...bboxOfRects(rects), rects: rects.map((r) => [...r] as R4) },
    { id: 'rect', type: 'rect', ...base, x: 0.1, y: 0.4, w: 0.3, h: 0.1 },
    { id: 'ell', type: 'ellipse', ...base, x: 0.55, y: 0.35, w: 0.2, h: 0.12 },
    { id: 'pen', type: 'pen', ...base, ...bboxOfPts(pts), pts },
    { id: 'txt', type: 'text', ...base, x: 0.15, y: 0.8, w: 0.4, h: 0.05, text: 'Hello, world', font: 'serif', bold: true, align: 'center', wrap: true },
    { id: 'red', type: 'redact', ...base, x: 0.1, y: 0.7, w: 0.3, h: 0.04 },
    { id: 'sig', type: 'sig', ...base, x: 0.6, y: 0.85, w: 0.25, h: 0.07, ar: 0.3, img: PNG },
    { id: 'st', type: 'st', ...base, stroke: 0.0022, ...bboxOfRects(rects), rects: rects.map((r) => [...r] as R4) },
    { id: 'line', type: 'line', ...base, ...bboxOfPts([[0.1, 0.9], [0.4, 0.95]]), pts: [[0.1, 0.9], [0.4, 0.95]] },
    { id: 'arrow', type: 'arrow', ...base, ...bboxOfPts([[0.7, 0.5], [0.5, 0.45]]), pts: [[0.7, 0.5], [0.5, 0.45]] },
    { id: 'note', type: 'note', ...base, color: '#ffd84a', x: 0.8, y: 0.1, w: 0.03, h: 0.0232, text: 'Check the date' },
    { id: 'stamp', type: 'stamp', ...base, color: '#1b7f3b', x: 0.55, y: 0.05, w: 0.22, h: 0.045, text: 'APPROVED', ar: 0.2 },
  ];
}

const SUBTYPES = { hl: 'Highlight', ul: 'Underline', st: 'StrikeOut', rect: 'Square', ellipse: 'Circle', line: 'Line', arrow: 'Line', pen: 'Ink', text: 'FreeText', sig: 'Stamp', redact: 'Square', note: 'Text', stamp: 'Stamp' } as const;

const pageRef = (annots: Annot[], rot: number): PageRef => ({ uid: 'p1', src: 0, num: 1, intrinsic: 0, rot, w: W, h: H, annots });

/** Save a one-page PDF with the marks written as annotations, the way export does. */
async function saveWithMarks(annots: Annot[], rot = 0) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([W, H]);
  page.setRotation(degrees(rot));
  await writeMarks(doc, page, pageRef(structuredClone(annots), rot));
  return doc.save({ useObjectStreams: false });
}

/** Annotation dictionaries on page 1 of a saved file. */
async function pageAnnots(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes);
  const arr = doc.getPage(0).node.Annots();
  return { doc, dicts: arr ? Array.from({ length: arr.size() }, (_, i) => arr.lookup(i, PDFDict)) : [] };
}

const subtypeOf = (d: PDFDict) => (d.get(PDFName.of('Subtype')) as PDFName).decodeText();
const withNewIds = (m: Annot[]) => m.map((a) => ({ ...a, id: expect.any(String) }));

describe('writeMarks', () => {
  it('writes a standard annotation for each kind of mark, tagged with /InklyMark', async () => {
    const { dicts } = await pageAnnots(await saveWithMarks(marks()));
    expect(dicts.map(subtypeOf)).toEqual(marks().map((a) => SUBTYPES[a.type]));
    for (const d of dicts) {
      expect(d.has(PDFName.of('InklyMark'))).toBe(true);
      expect(d.has(PDFName.of('AP'))).toBe(true); // other apps need the appearance stream
    }
  });

  // A round-trip alone cannot catch a wrong mapping (Inkly reads back what it wrote), so check where the
  // annotation really lands in PDF space. Displayed point (X, Y from the top-left) -> user space (y up):
  //   0: (X, H-Y)   90: (Y, X)   180: (W-X, Y)   270: (W-Y, H-X)    for /Rotate turning the page clockwise.
  it.each([
    [0, (X: number, Y: number) => [X, H - Y]],
    [90, (X: number, Y: number) => [Y, X]],
    [180, (X: number, Y: number) => [W - X, Y]],
    [270, (X: number, Y: number) => [W - Y, H - X]],
  ] as const)('puts a highlight in the right place on a page turned %i degrees', async (rot, toPdf) => {
    const hl: Annot = { id: 'h', type: 'hl', ...base, x: 0.1, y: 0.2, w: 0.3, h: 0.05, rects: [[0.1, 0.2, 0.3, 0.05]] };
    const dw = rot % 180 === 0 ? W : H; // displayed size in points
    const dh = rot % 180 === 0 ? H : W;
    const corners = [
      toPdf(0.1 * dw, 0.2 * dh),
      toPdf(0.4 * dw, 0.2 * dh),
      toPdf(0.1 * dw, 0.25 * dh),
      toPdf(0.4 * dw, 0.25 * dh),
    ];
    const xs = corners.map((c) => c[0]);
    const ys = corners.map((c) => c[1]);
    const { dicts } = await pageAnnots(await saveWithMarks([hl], rot));
    const r = (dicts[0].get(PDFName.of('Rect')) as PDFArray).asRectangle();
    expect(r.x).toBeCloseTo(Math.min(...xs), 1);
    expect(r.y).toBeCloseTo(Math.min(...ys), 1);
    expect(r.x + r.width).toBeCloseTo(Math.max(...xs), 1);
    expect(r.y + r.height).toBeCloseTo(Math.max(...ys), 1);
  });

  it('writes nothing for a page without marks', async () => {
    const { dicts } = await pageAnnots(await saveWithMarks([]));
    expect(dicts).toHaveLength(0);
  });

  it('skips empty marks instead of writing broken annotations', async () => {
    const empty: Annot[] = [
      { id: 'e1', type: 'text', ...base, x: 0.1, y: 0.1, w: 0.2, h: 0.05, text: '   ' },
      { id: 'e2', type: 'pen', ...base, x: 0, y: 0, w: 0, h: 0, pts: [] },
      { id: 'e3', type: 'hl', ...base, x: 0, y: 0, w: 0, h: 0, rects: [] },
    ];
    const { dicts } = await pageAnnots(await saveWithMarks(empty));
    expect(dicts).toHaveLength(0);
  });
});

describe('extractMarks', () => {
  it('returns null for a PDF that has no Inkly marks', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([W, H]);
    expect(await extractMarks(await doc.save())).toBeNull();
  });

  it.each([0, 90, 180, 270])('restores every mark exactly when the page is rotated %i degrees', async (rot) => {
    const original = marks();
    const out = await extractMarks(await saveWithMarks(original, rot));
    expect(out).not.toBeNull();
    expect(out!.marks[0]).toEqual(withNewIds(original));
  });

  it('removes the annotations it restored, so the viewer does not draw them twice', async () => {
    const out = await extractMarks(await saveWithMarks(marks()));
    const { dicts } = await pageAnnots(out!.bytes);
    expect(dicts).toHaveLength(0);
    expect(await extractMarks(out!.bytes)).toBeNull();
  });

  it('does not duplicate marks over repeated open and save cycles', async () => {
    let bytes = await saveWithMarks(marks());
    for (let cycle = 0; cycle < 3; cycle++) {
      const out = await extractMarks(bytes);
      expect(out!.marks[0]).toHaveLength(marks().length);
      const doc = await PDFDocument.load(out!.bytes);
      const page = doc.getPage(0);
      await writeMarks(doc, page, pageRef(out!.marks[0], 0));
      bytes = await doc.save({ useObjectStreams: false });
      expect((await pageAnnots(bytes)).dicts).toHaveLength(marks().length);
    }
  });

  it('leaves an annotation alone when another app has moved it', async () => {
    const bytes = await saveWithMarks(marks());
    const doc = await PDFDocument.load(bytes);
    const arr = doc.getPage(0).node.Annots() as PDFArray;
    const rect = arr.lookup(2, PDFDict); // the rectangle
    const r = (rect.get(PDFName.of('Rect')) as PDFArray).asRectangle();
    rect.set(PDFName.of('Rect'), doc.context.obj([r.x + 20, r.y, r.x + r.width + 20, r.y + r.height]));
    const out = await extractMarks(await doc.save({ useObjectStreams: false }));
    expect(out!.marks[0].map((a) => a.type)).not.toContain('rect');
    expect(out!.marks[0]).toHaveLength(marks().length - 1);
    // The moved annotation stays in the file as ordinary page content.
    expect((await pageAnnots(out!.bytes)).dicts.map(subtypeOf)).toEqual(['Square']);
  });

  it('leaves a text annotation alone when another app has edited its text', async () => {
    const doc = await PDFDocument.load(await saveWithMarks(marks()));
    const arr = doc.getPage(0).node.Annots() as PDFArray;
    arr.lookup(5, PDFDict).set(PDFName.of('Contents'), PDFHexString.fromText('Edited elsewhere'));
    const out = await extractMarks(await doc.save({ useObjectStreams: false }));
    expect(out!.marks[0].map((a) => a.type)).not.toContain('text');
    expect((await pageAnnots(out!.bytes)).dicts.map(subtypeOf)).toEqual(['FreeText']);
  });

  it('ignores a damaged /InklyMark entry without failing the whole file', async () => {
    const doc = await PDFDocument.load(await saveWithMarks(marks()));
    const arr = doc.getPage(0).node.Annots() as PDFArray;
    arr.lookup(0, PDFDict).set(PDFName.of('InklyMark'), PDFString.of('not json'));
    const out = await extractMarks(await doc.save({ useObjectStreams: false }));
    expect(out!.marks[0]).toHaveLength(marks().length - 1);
  });

  it('turns the marks along when another app rotated the page after Inkly saved it', async () => {
    const doc = await PDFDocument.load(await saveWithMarks(marks(), 0));
    doc.getPage(0).setRotation(degrees(90));
    const out = await extractMarks(await doc.save({ useObjectStreams: false }));
    const expected = marks();
    rotateCW(expected, W / H);
    expect(out!.marks[0]).toEqual(withNewIds(expected));
  });
});
