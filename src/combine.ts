import type { Doc, PageRef } from './types';
import { copyPages } from './transfer';
import { uid } from './util';

export type Part = { doc: Doc; pages: PageRef[]; photo?: File | Doc };

// Work off-document until every source has loaded, including password prompts.
export async function stage<T>(inputs: T[], load: (input: T) => Promise<Part>) {
  const parts: Part[] = [];
  for (const input of inputs) {
    const part = await load(input);
    if (!part.pages.length) throw new Error('No pages in ' + part.doc.name);
    parts.push(part);
  }
  return parts;
}

export function assemble(parts: Part[], name = 'Combined.pdf'): Doc {
  const result: Doc = {
    id: uid('d'),
    name,
    kind: 'pdf',
    srcs: [],
    pages: [],
    zoom: 1,
    fit: true,
    mode: 'cont',
    cur: 0,
    sel: [],
    dirty: true,
    exported: false,
    undo: [],
    redo: [],
  };
  for (const { doc, pages } of parts) {
    copyPages(
      { ...doc, pages },
      result,
      pages.map((p) => p.uid),
      result.pages.length,
    );
  }
  if (!result.pages.length) throw new Error('Choose at least one page.');
  return result;
}

export function movePart(parts: Part[], from: number, to: number) {
  const next = parts.slice();
  if (from >= 0 && from < next.length && to >= 0 && to < next.length) next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
