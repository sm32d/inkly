// The sticky note's text box: asked for when a note is placed, and again when it is double-clicked.
import { dialog, h } from '../util';

/** Returns the note's text, or null if the person cancelled. */
export async function askNote(initial: string): Promise<string | null> {
  const ta = h('textarea', { rows: 5, 'aria-label': 'Note text', placeholder: 'Write your note' }) as HTMLTextAreaElement;
  ta.value = initial;
  setTimeout(() => ta.focus(), 60);
  const r = await dialog('Note', h('div', { class: 'expdlg' }, ta), [
    { label: 'Cancel', value: 'cancel' },
    { label: 'Save note', value: 'ok', primary: true },
  ]);
  return r === 'ok' ? ta.value.trim() : null;
}
