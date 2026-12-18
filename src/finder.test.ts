import { describe, expect, it } from 'vitest';
import { dateText } from './stamps';
import { search, type Found } from './findrules';

const f = (label: string, path = 'Tools'): Found => ({ label, path, run: () => {} });
const all = [f('Redact'), f('Sign…'), f('Split into several files…', 'File'), f('Insert pages from a PDF…', 'Page'), f('Print…', 'File'), f('Add today’s date', 'Sign')];

describe('feature finder', () => {
  it('maps everyday phrases to commands', () => {
    expect(search('hide a name', all)[0].label).toBe('Redact');
    expect(search('combine two pdfs', all)[0].label).toBe('Insert pages from a PDF…');
    expect(search('cut a pdf into smaller parts', all)[0].label).toBe('Split into several files…');
    expect(search('signing a form', all)[0].label).toBe('Sign…');
  });
  it('finds nothing for nonsense and never lists a command twice', () => {
    expect(search('xyzzy', all)).toEqual([]);
    expect(search('print', [f('Print…'), f('Print…', 'Page')])).toHaveLength(1);
  });
});

describe('stamp date', () => {
  it('writes the day, short month and year', () => {
    expect(dateText(new Date(2026, 11, 18), 'en-GB')).toBe('18 Dec 2026');
  });
});
