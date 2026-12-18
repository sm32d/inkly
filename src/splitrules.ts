// Rules for Split: turn what the user typed (or an "every N pages" choice) into the page ranges that each become one file.
export interface Part { from: number; to: number }
export type Plan = { parts: Part[]; error?: undefined } | { parts?: undefined; error: string };

/** The most files one split may make, so a typo can't flood a folder. */
export const MAX_PARTS = 500;

const label = (p: Part) => (p.from === p.to ? `${p.from}` : `${p.from}–${p.to}`);
/** "1–3, 4–6, 7" for a preview line. */
export const describe = (parts: Part[]) => parts.map(label).join(', ');

/** Each comma-separated item (`5` or `2-4`) is one file. Pages are 1-based and must exist. */
export function byRanges(text: string, total: number): Plan {
  const items = text.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
  if (!items.length) return { error: 'Type the pages for each file, for example 1-3, 4-6, 7.' };
  const parts: Part[] = [];
  for (const it of items) {
    const m = /^(\d+)\s*(?:[-–—]\s*(\d+))?$/.exec(it);
    if (!m) return { error: `“${it}” isn’t a page or a range. Use numbers like 5 or 2-4.` };
    const from = Number(m[1]);
    const to = m[2] ? Number(m[2]) : from;
    if (from < 1 || to > total) return { error: `This PDF has ${total} ${total === 1 ? 'page' : 'pages'}, so “${it}” is out of range.` };
    if (to < from) return { error: `“${it}” goes backwards. Write the smaller page first.` };
    parts.push({ from, to });
  }
  return capped(parts);
}

/** Files of `n` pages each; the last one holds whatever is left over. */
export function everyN(n: number, total: number): Plan {
  if (!Number.isInteger(n) || n < 1) return { error: 'Enter how many pages go in each file.' };
  const parts: Part[] = [];
  for (let from = 1; from <= total; from += n) parts.push({ from, to: Math.min(total, from + n - 1) });
  return capped(parts);
}

function capped(parts: Part[]): Plan {
  return parts.length > MAX_PARTS ? { error: `That would make ${parts.length} files. The most is ${MAX_PARTS}.` } : { parts };
}

/** File name for a part, e.g. `Lease-pages-1-3.pdf`. */
export function partName(base: string, p: Part) {
  return p.from === p.to ? `${base}-page-${p.from}.pdf` : `${base}-pages-${p.from}-${p.to}.pdf`;
}
