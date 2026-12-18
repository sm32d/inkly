// Global keyboard shortcuts, and the guard against losing unexported work when the window closes.
import { app, emit, redo, setTool, undo } from '../store';
import { dialog, h } from '../util';
import { cancelCrop, goPage, inCrop, setZoom, zoomBy } from '../view';
import { deletePages } from '../sidebar';
import { guardClose, newWindow } from '../native';
import { printDoc } from '../print';
import { pickFiles } from './files';
import { openHelp } from './help';
import { findFeature } from './menubar';
import { quickSave } from './export';
import { closeDoc } from './tabs';
import { deleteSelectedMark, selectAllPages } from './commands';
import { focusSearch, stepSearch } from './search';
import { discardRecovery } from './recovery';

export function initKeyboard() {
  document.addEventListener('keydown', (e) => {
    const d = app.active;
    const t = e.target as HTMLElement;
    const typing = t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'F1') return e.preventDefault(), openHelp();
    if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) return e.preventDefault(), findFeature();
    if (mod && k === 'o') return e.preventDefault(), pickFiles();
    if (mod && e.shiftKey && k === 'n') return e.preventDefault(), void newWindow();
    if (!d) return;
    if (mod && k === 'p') return e.preventDefault(), void printDoc(d);
    if (mod && k === 's') return e.preventDefault(), quickSave();
    if (k === 'f3') return e.preventDefault(), stepSearch(e.shiftKey ? -1 : 1);
    if (mod && k === 'f') return e.preventDefault(), focusSearch();
    if (mod && k === 'w') return e.preventDefault(), void closeDoc(d);
    if (typing) return;
    if (mod && k === 'z') return e.preventDefault(), e.shiftKey ? redo(d) : undo(d);
    if (mod && k === 'y') return e.preventDefault(), redo(d);
    if (mod && (k === '=' || k === '+')) return e.preventDefault(), zoomBy(1.2);
    if (mod && k === '-') return e.preventDefault(), zoomBy(1 / 1.2);
    if (mod && k === '0') return e.preventDefault(), setZoom('fit');
    if (mod && k === 'a' && d.kind === 'pdf' && t.closest('#side')) return e.preventDefault(), selectAllPages(d);
    if (e.key === 'Escape') {
      if (inCrop()) return cancelCrop();
      if (app.selAnnot) return (app.selAnnot = null), emit('annots');
      if (app.tool !== 'select') return setTool('select');
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (deleteSelectedMark(d)) return e.preventDefault();
      if (t.closest('#side') && d.kind === 'pdf' && d.sel.length) return e.preventDefault(), deletePages(d, d.sel);
    }
    if (!mod && d.kind === 'pdf' && !t.closest('#side')) {
      if (e.key === 'PageDown' || (d.mode === 'single' && e.key === 'ArrowRight')) return e.preventDefault(), goPage(d.cur + 1);
      if (e.key === 'PageUp' || (d.mode === 'single' && e.key === 'ArrowLeft')) return e.preventDefault(), goPage(d.cur - 1);
      if (e.key === 'Home') return e.preventDefault(), goPage(0);
      if (e.key === 'End') return e.preventDefault(), goPage(d.pages.length - 1);
    }
  });

  // Browser: the page asks before it unloads with unexported edits.
  window.addEventListener('beforeunload', (e) => {
    if (app.docs.some((d) => d.dirty)) e.preventDefault();
  });

  // Desktop shell: confirm before closing with unexported edits.
  void guardClose(async () => {
    const dirty = app.docs.filter((d) => d.dirty);
    if (!dirty.length) return true;
    const names = dirty.map((d) => `“${d.name}”`).join(', ');
    const r = await dialog('Quit without saving?', h('p', {}, `${names} ${dirty.length === 1 ? 'has' : 'have'} changes that haven’t been exported. They’ll be lost.`), [
      { label: 'Keep open', value: 'cancel', primary: true },
      { label: 'Quit anyway', value: 'quit', danger: true },
    ]);
    if (r !== 'quit') return false;
    discardRecovery(); // the user chose to drop these edits, so don't offer them back next time
    return true;
  }).catch(() => {});
}
