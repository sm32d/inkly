// Copying pages from one open PDF into another (dragging thumbnails onto a tab or another document's strip).
// Pure data work, no DOM: the pages keep pointing at their original PDF bytes, so nothing is re-read or re-encoded.
import type { Doc, PageRef } from './types';
import { uid } from './util';

/**
 * Copy the pages `uids` (in their order in `from`) into `to` at index `at`. Marks, rotation and any form
 * values typed into the source's fields come along. The source document is left as it is.
 * Returns the new page refs, or [] if nothing was copied.
 */
export function copyPages(from: Doc, to: Doc, uids: string[], at: number): PageRef[] {
  if (from === to || from.kind !== 'pdf' || to.kind !== 'pdf') return [];
  const picked = from.pages.filter((p) => uids.includes(p.uid));
  if (!picked.length) return [];

  // Reuse a source the target already has (same bytes), otherwise add it.
  const srcMap = new Map<number, number>();
  for (const p of picked) {
    if (srcMap.has(p.src)) continue;
    const s = from.srcs[p.src];
    let j = to.srcs.findIndex((t) => t.bytes === s.bytes);
    if (j < 0) j = to.srcs.push({ ...s }) - 1;
    srcMap.set(p.src, j);
  }

  // Typed form values are keyed `${source index}|${field}`; carry them over without overwriting the target's own.
  if (from.form) {
    for (const [i, j] of srcMap) {
      const prefix = `${i}|`;
      for (const [key, val] of Object.entries(from.form)) {
        if (!key.startsWith(prefix)) continue;
        const k = `${j}|${key.slice(prefix.length)}`;
        to.form ??= {};
        if (!(k in to.form)) to.form[k] = val;
      }
    }
  }

  const copies = picked.map<PageRef>((p) => ({
    ...p,
    uid: uid('p'),
    src: srcMap.get(p.src)!,
    annots: structuredClone(p.annots).map((a) => ({ ...a, id: uid('a') })),
  }));
  to.pages.splice(Math.max(0, Math.min(at, to.pages.length)), 0, ...copies);
  return copies;
}
