import { describe, expect, it } from 'vitest';
import type { Annot, Doc, PageRef, Src } from './types';
import { copyPages } from './transfer';

const src = (name: string): Src => ({ bytes: new Uint8Array([name.length, 1, 2, 3]), pdf: {} as any, name });

const mark = (id: string): Annot => ({ id, type: 'rect', x: 0.1, y: 0.2, w: 0.3, h: 0.1, color: '#aa3311', stroke: 0.004, size: 0.03 });

const page = (uid: string, srcIndex: number, num: number, extra: Partial<PageRef> = {}): PageRef => ({
  uid, src: srcIndex, num, intrinsic: 0, rot: 0, w: 612, h: 792, annots: [], ...extra,
});

function doc(name: string, srcs: Src[], pages: PageRef[], kind: Doc['kind'] = 'pdf'): Doc {
  return { id: name, name, kind, srcs, pages, zoom: 1, fit: true, mode: 'cont', cur: 0, sel: [], dirty: false, exported: false, undo: [], redo: [] };
}

describe('copyPages', () => {
  it('copies the chosen pages into the other document at the given spot, in source order', () => {
    const from = doc('A', [src('A')], [page('a1', 0, 1), page('a2', 0, 2), page('a3', 0, 3)]);
    const to = doc('B', [src('BB')], [page('b1', 0, 1), page('b2', 0, 2)]);
    const made = copyPages(from, to, ['a3', 'a1'], 1); // uids given out of order: the source order wins
    expect(made.map((p) => p.num)).toEqual([1, 3]);
    expect(to.pages.map((p) => p.uid)).toEqual(['b1', made[0].uid, made[1].uid, 'b2']);
  });

  it('leaves the source untouched and gives the copies new ids', () => {
    const from = doc('A', [src('A')], [page('a1', 0, 1, { annots: [mark('m1')] })]);
    const to = doc('B', [src('BB')], [page('b1', 0, 1)]);
    const [copy] = copyPages(from, to, ['a1'], 1);
    expect(from.pages.map((p) => p.uid)).toEqual(['a1']);
    expect(from.pages[0].annots.map((a) => a.id)).toEqual(['m1']);
    expect(copy.uid).not.toBe('a1');
    expect(copy.annots[0].id).not.toBe('m1');
  });

  it('copies marks and rotation, and editing the copy does not touch the original', () => {
    const from = doc('A', [src('A')], [page('a1', 0, 1, { rot: 90, annots: [mark('m1')] })]);
    const to = doc('B', [src('BB')], [page('b1', 0, 1)]);
    const [copy] = copyPages(from, to, ['a1'], 0);
    expect(copy.rot).toBe(90);
    expect(copy.annots[0]).toMatchObject({ type: 'rect', x: 0.1, w: 0.3 });
    copy.annots[0].x = 0.9;
    expect(from.pages[0].annots[0].x).toBe(0.1);
  });

  it('adds the source PDF to the target and points the copies at it', () => {
    const from = doc('A', [src('A')], [page('a1', 0, 1)]);
    const to = doc('B', [src('BB'), src('CCC')], [page('b1', 0, 1)]);
    const [copy] = copyPages(from, to, ['a1'], 1);
    expect(to.srcs).toHaveLength(3);
    expect(copy.src).toBe(2);
    expect(to.srcs[2].bytes).toBe(from.srcs[0].bytes);
  });

  it('reuses a source the target already has, so repeat drags do not pile up copies of the file', () => {
    const from = doc('A', [src('A')], [page('a1', 0, 1), page('a2', 0, 2)]);
    const to = doc('B', [src('BB')], [page('b1', 0, 1)]);
    copyPages(from, to, ['a1'], 1);
    const [again] = copyPages(from, to, ['a2'], 2);
    expect(to.srcs).toHaveLength(2);
    expect(again.src).toBe(1);
  });

  it('keeps pages that come from different sources of a merged document pointing at the right file', () => {
    const from = doc('A', [src('A'), src('AA')], [page('a1', 0, 1), page('a2', 1, 1)]);
    const to = doc('B', [src('BBB')], [page('b1', 0, 1)]);
    const made = copyPages(from, to, ['a1', 'a2'], 1);
    expect(made.map((p) => p.src)).toEqual([1, 2]);
    expect(to.srcs[1].bytes).toBe(from.srcs[0].bytes);
    expect(to.srcs[2].bytes).toBe(from.srcs[1].bytes);
  });

  it('carries typed form values over under the new source index, without overwriting the target’s own', () => {
    const from = doc('A', [src('A')], [page('a1', 0, 1)]);
    from.form = { '0|name': 'Ada', '0|agree': true };
    const to = doc('B', [src('BB')], [page('b1', 0, 1)]);
    to.form = { '0|name': 'Existing' };
    copyPages(from, to, ['a1'], 1);
    expect(to.form).toEqual({ '0|name': 'Existing', '1|name': 'Ada', '1|agree': true });
  });

  it('clamps the insert position to the document', () => {
    const from = doc('A', [src('A')], [page('a1', 0, 1)]);
    const to = doc('B', [src('BB')], [page('b1', 0, 1)]);
    copyPages(from, to, ['a1'], 99);
    expect(to.pages.map((p) => p.uid)).toEqual(['b1', expect.any(String)]);
    copyPages(from, to, ['a1'], -5);
    expect(to.pages[0].uid).not.toBe('b1');
  });

  it('does nothing for the same document, an image, or pages that are not there', () => {
    const a = doc('A', [src('A')], [page('a1', 0, 1)]);
    const b = doc('B', [src('BB')], [page('b1', 0, 1)]);
    const img = doc('I', [], [page('i1', -1, 1)], 'image');
    expect(copyPages(a, a, ['a1'], 0)).toEqual([]);
    expect(copyPages(img, b, ['i1'], 0)).toEqual([]);
    expect(copyPages(a, img, ['a1'], 0)).toEqual([]);
    expect(copyPages(a, b, ['nope'], 0)).toEqual([]);
    expect(b.pages).toHaveLength(1);
    expect(b.srcs).toHaveLength(1);
  });
});
