import { describe, expect, it } from 'vitest';
import { wordsToFractions } from './ocrmath';

const word = (text: string, confidence: number, x0 = 10, y0 = 20, x1 = 60, y1 = 40) => ({ text, confidence, bbox: { x0, y0, x1, y1 } });

describe('wordsToFractions', () => {
  it('scales pixel boxes to fractions of the page', () => {
    expect(wordsToFractions([word('Hello', 90)], 100, 200)).toEqual([{ t: 'Hello', x: 0.1, y: 0.1, w: 0.5, h: 0.1 }]);
  });
  it('trims the text and skips blanks, empty boxes and low-confidence words', () => {
    const out = wordsToFractions([word(' Hi ', 90), word('  ', 95), word('mumble', 10), word('flat', 90, 5, 5, 5, 9)], 100, 200);
    expect(out.map((w) => w.t)).toEqual(['Hi']);
  });
  it('lets the caller set the confidence cut-off', () => {
    expect(wordsToFractions([word('maybe', 40)], 100, 200, 50)).toEqual([]);
    expect(wordsToFractions([word('maybe', 40)], 100, 200, 30)).toHaveLength(1);
  });
});