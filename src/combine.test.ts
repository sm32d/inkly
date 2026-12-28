import { expect, it } from 'vitest';
import type { Doc, PageRef } from './types';
import { assemble, movePart, stage, type Part } from './combine';

function part(name: string): Part {
  const pages = [{ uid: name, src: 0, num: 1, rot: 90, annots: [], ocr: [{ text: name }] }] as unknown as PageRef[];
  const doc = { kind: 'pdf', name, srcs: [{ name, bytes: new Uint8Array() }], pages, form: { '0|field': name } } as unknown as Doc;
  return { doc, pages };
}

it.each(['cancelled', 'bad PDF'])('never commits a partial batch after %s', async (message) => {
  const target = [part('original')];
  async function insert() {
    const prepared = await stage(['first', 'second', 'last'], async (name) => {
      if (name === 'second') throw new Error(message);
      return part(name);
    });
    target.push(...prepared);
  }
  await expect(insert()).rejects.toThrow(message);
  expect(target.map((p) => p.doc.name)).toEqual(['original']);
});

it('combines ordered inputs without changing the originals or their form keys', () => {
  const parts = [part('one'), part('two'), part('three')];
  const d = assemble(movePart(parts, 2, 0));
  expect(d.srcs.map((s) => s.name)).toEqual(['three', 'one', 'two']);
  expect(d.pages.map((p) => p.src)).toEqual([0, 1, 2]);
  expect(d.form).toEqual({ '0|field': 'three', '1|field': 'one', '2|field': 'two' });
  expect(d.pages[0].ocr).toEqual(parts[2].pages[0].ocr);
  expect(d.pages[0].rot).toBe(90);
  expect(d.pages[0].uid).not.toBe(parts[2].pages[0].uid);
  expect(parts[0].doc.name).toBe('one');
});

it('keeps every selected input exactly once', () => {
  for (const n of [2, 20, 200]) {
    const parts = Array.from({ length: n }, (_, i) => part('图 ' + i));
    const output = assemble(parts);
    expect(output.srcs.map((s) => s.name)).toEqual(parts.map((p) => p.doc.name));
    expect(new Set(output.pages.map((p) => p.uid)).size).toBe(n);
  }
});
