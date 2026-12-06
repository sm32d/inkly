import { describe, expect, it } from 'vitest';
import { findAll, locate } from './searchmatch';

describe('findAll', () => {
  it('finds every occurrence, ignoring case', () => {
    expect(findAll('The cat and the CAT sat', 'cat')).toEqual([4, 16]);
  });
  it('does not overlap matches', () => {
    expect(findAll('aaaa', 'aa')).toEqual([0, 2]);
  });
  it('returns nothing for an empty needle or no match', () => {
    expect(findAll('abc', '')).toEqual([]);
    expect(findAll('abc', 'z')).toEqual([]);
  });
});

describe('locate', () => {
  const hits = [{ uid: 'a', n: 2 }, { uid: 'b', n: 3 }];
  it('maps the overall number to page and match on that page', () => {
    expect([0, 1, 2, 3, 4].map((i) => locate(hits, i))).toEqual([
      { uid: 'a', k: 0 }, { uid: 'a', k: 1 }, { uid: 'b', k: 0 }, { uid: 'b', k: 1 }, { uid: 'b', k: 2 },
    ]);
  });
  it('is null when out of range', () => {
    expect(locate(hits, 5)).toBeNull();
    expect(locate(hits, -1)).toBeNull();
    expect(locate([], 0)).toBeNull();
  });
});
