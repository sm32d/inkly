import { describe, expect, it } from 'vitest';
import { contextKind, type ClickInfo } from './ctxrules';

const base: ClickInfo = { editable: false, handled: false, onPage: false, onThumb: false, onMark: false, selection: false, hasDoc: true };

describe('contextKind', () => {
  it('keeps the system menu in text fields', () => expect(contextKind({ ...base, editable: true })).toBe('native'));
  it('leaves things that have their own menu alone', () => expect(contextKind({ ...base, handled: true })).toBe('none'));
  it('shows the open-a-file menu when nothing is open', () => expect(contextKind({ ...base, hasDoc: false })).toBe('empty'));
  it('picks the thumbnail menu over the page menu', () => expect(contextKind({ ...base, onThumb: true })).toBe('thumb'));
  it('prefers the mark under the pointer to a text selection', () => {
    expect(contextKind({ ...base, onPage: true, onMark: true, selection: true })).toBe('mark');
    expect(contextKind({ ...base, onPage: true, selection: true })).toBe('selection');
  });
  it('falls back to the page menu, also in the gap beside a page', () => {
    expect(contextKind({ ...base, onPage: true })).toBe('page');
    expect(contextKind(base)).toBe('page');
  });
});
