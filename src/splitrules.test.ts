import { describe as suite, expect, it } from 'vitest';
import { byRanges, describe, everyN, MAX_PARTS, partName } from './splitrules';

suite('byRanges', () => {
  it('makes one file per comma-separated item', () => {
    expect(byRanges('1-3, 4-6, 9', 10).parts).toEqual([{ from: 1, to: 3 }, { from: 4, to: 6 }, { from: 9, to: 9 }]);
  });
  it('accepts en dashes, semicolons and stray spaces', () => {
    expect(byRanges(' 2 – 4 ;7 ', 10).parts).toEqual([{ from: 2, to: 4 }, { from: 7, to: 7 }]);
  });
  it('rejects pages that do not exist', () => {
    expect(byRanges('1-3, 12', 10).error).toMatch(/out of range/);
    expect(byRanges('0', 10).error).toMatch(/out of range/);
  });
  it('rejects backwards ranges, junk and empty input', () => {
    expect(byRanges('5-2', 10).error).toMatch(/backwards/);
    expect(byRanges('a-b', 10).error).toMatch(/isn’t a page/);
    expect(byRanges('  ,', 10).error).toBeTruthy();
  });
});

suite('everyN', () => {
  it('splits evenly and keeps the remainder in the last file', () => {
    expect(everyN(3, 10).parts).toEqual([{ from: 1, to: 3 }, { from: 4, to: 6 }, { from: 7, to: 9 }, { from: 10, to: 10 }]);
  });
  it('makes a single file when n covers the document', () => {
    expect(everyN(50, 10).parts).toEqual([{ from: 1, to: 10 }]);
  });
  it('rejects a bad count and too many files', () => {
    expect(everyN(0, 10).error).toBeTruthy();
    expect(everyN(1.5, 10).error).toBeTruthy();
    expect(everyN(1, MAX_PARTS + 1).error).toMatch(/most/);
  });
});

suite('names', () => {
  it('names a part by its pages', () => {
    expect(partName('Lease', { from: 1, to: 3 })).toBe('Lease-pages-1-3.pdf');
    expect(partName('Lease', { from: 5, to: 5 })).toBe('Lease-page-5.pdf');
  });
  it('describes parts for the preview', () => {
    expect(describe([{ from: 1, to: 3 }, { from: 4, to: 4 }])).toBe('1–3, 4');
  });
});
