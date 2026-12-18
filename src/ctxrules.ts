// Which right-click menu to show for what was clicked. No DOM here, so the decision is unit-tested.

export interface ClickInfo {
  /** A text field, text area or the text-box formatting bar: keep the system menu so Paste and spelling work. */
  editable: boolean;
  /** Something with its own menu (a tab). */
  handled: boolean;
  onPage: boolean;
  onThumb: boolean;
  onMark: boolean;
  /** Text is selected in the document. */
  selection: boolean;
  /** A document is open. */
  hasDoc: boolean;
}

export type ContextKind = 'native' | 'none' | 'mark' | 'selection' | 'page' | 'thumb' | 'empty';

export function contextKind(c: ClickInfo): ContextKind {
  if (c.editable) return 'native';
  if (c.handled) return 'none';
  if (!c.hasDoc) return 'empty';
  if (c.onThumb) return 'thumb';
  if (c.onPage && c.onMark) return 'mark';
  if (c.selection) return 'selection';
  return 'page';
}
