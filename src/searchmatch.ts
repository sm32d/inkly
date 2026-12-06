// Pure helpers for find-in-document: where a word occurs, and which page/occurrence the Nth overall match is.

/** Start offsets of every non-overlapping, case-insensitive occurrence of `needle` in `text`. */
export function findAll(text: string, needle: string): number[] {
  const out: number[] = [];
  const t = text.toLowerCase();
  const n = needle.toLowerCase();
  if (!n) return out;
  for (let i = t.indexOf(n); i !== -1; i = t.indexOf(n, i + n.length)) out.push(i);
  return out;
}

/** Turn an overall match number (0-based, across pages in order) into the page and the match's number on that page. */
export function locate(hits: { uid: string; n: number }[], i: number): { uid: string; k: number } | null {
  if (i < 0) return null;
  let rest = i;
  for (const h of hits) {
    if (rest < h.n) return { uid: h.uid, k: rest };
    rest -= h.n;
  }
  return null;
}
