// Geometry for recognised text. Words are stored as fractions (0 to 1) of the page in its native, unrotated
// orientation with the origin at the top left. The text layer is turned with the page by pdf.js (and written
// into exported PDFs under the page's own rotation), so a word never needs remapping when the user rotates.

export interface OcrWord {
  t: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Pixel boxes from the recogniser to page fractions; drops empty or very uncertain words. */
export function wordsToFractions(
  words: { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }[],
  width: number,
  height: number,
  minConfidence = 30,
): OcrWord[] {
  const out: OcrWord[] = [];
  for (const w of words) {
    const t = w.text.trim();
    if (!t || w.confidence < minConfidence) continue;
    const { x0, y0, x1, y1 } = w.bbox;
    if (x1 <= x0 || y1 <= y0) continue;
    out.push({ t, x: x0 / width, y: y0 / height, w: (x1 - x0) / width, h: (y1 - y0) / height });
  }
  return out;
}