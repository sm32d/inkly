// The menu bar: what each menu contains, and the keyboard and pointer behaviour of the bar itself.
import { app, redo, undo } from '../store';
import { $, h } from '../util';
import { goPage, setZoom, zoomBy } from '../view';
import { deletePages, showTab, togglePanel } from '../sidebar';
import { forgetRecent, isTauri, newWindow, quitApp, recentFiles } from '../native';
import { printDoc } from '../print';
import { BUILT_INS, applyTheme, curTheme, installedThemes } from '../themes';
import { closePopover, menu, popover, type MenuItem } from './popover';
import { aboutDialog, manageThemes, shortcutsDialog, themeFileInput } from './dialogs';
import { openHelp } from './help';
import { collect, openFinder } from './finder';
import { signFinderItems } from './signature';
import { splitPdf } from './split';
import { stampItems } from './stamp';
import { openRecent, pickFiles } from './files';
import { saveItems } from './export';
import { closeDoc, moveToNewWindow } from './tabs';
import { explorerSettings, mergeFiles, pageTransferItems, deleteSelectedMark, rotate, runOcr, selectAllPages, setMode } from './commands';
import { focusSearch } from './search';
import { markupOn, setMarkup, useShape, useTool } from './toolbar';

let themeFile: HTMLInputElement;

/** Help → Find a feature: search every menu command, plus the Sign menu's, by what the person wants to do. */
export const findFeature = () => void openFinder(collect(menuTops().filter((t) => t.label !== 'Help'), signFinderItems()));

function menuTops(): { label: string; items: MenuItem[] }[] {
  const d = app.active;
  const pdf = d?.kind === 'pdf';
  const sel = d?.sel.length ?? 0;
  const hasMark = !!app.selAnnot;
  return [
    {
      label: 'File',
      items: [
        { label: 'Open…', icon: 'open', kbd: 'Ctrl+O', run: pickFiles },
        {
          label: 'Open recent',
          icon: 'recent',
          disabled: !recentFiles().length,
          sub: recentFiles().length
            ? [
                ...recentFiles().map((r) => ({ label: r.name, run: () => void openRecent(r.path) })),
                { label: '', sep: true },
                { label: 'Clear recent files', icon: 'clearList', run: () => forgetRecent() },
              ]
            : undefined,
        },
        { label: 'Merge PDFs and images…', icon: 'merge', run: mergeFiles },
        ...(isTauri ? [{label:'File Explorer actions…',icon:'open',run:explorerSettings}] : []),
        { label: 'Open sample PDF', icon: 'sample', run: () => $('#empty-sample-pdf').click() },
        { label: 'New window', icon: 'window', kbd: 'Ctrl+Shift+N', run: () => void newWindow() },
        { label: '', sep: true },
        ...saveItems(d),
        { label: 'Print…', icon: 'print', kbd: 'Ctrl+P', disabled: !d, run: () => d && void printDoc(d) },
        { label: '', sep: true },
        { label: 'Move tab to new window', icon: 'tabOut', disabled: !d || !isTauri, run: () => d && void moveToNewWindow(d) },
        { label: 'Close tab', icon: 'close', kbd: 'Ctrl+W', disabled: !d, run: () => d && void closeDoc(d) },
        { label: 'Exit', icon: 'exit', run: () => void quitApp() },
      ],
    },
    {
      label: 'Edit',
      items: [
        { label: 'Undo', icon: 'undo', kbd: 'Ctrl+Z', disabled: !d?.undo.length, run: () => d && undo(d) },
        { label: 'Redo', icon: 'redo', kbd: 'Ctrl+Y', disabled: !d?.redo.length, run: () => d && redo(d) },
        { label: '', sep: true },
        { label: 'Delete selected mark', icon: 'trash', kbd: 'Del', disabled: !hasMark, run: () => void deleteSelectedMark(d) },
        { label: 'Select all pages', icon: 'selectall', disabled: !pdf, run: () => selectAllPages(d) },
        { label: '', sep: true },
        { label: 'Find…', icon: 'search', kbd: 'Ctrl+F', disabled: !d, run: focusSearch },
      ],
    },
    {
      label: 'View',
      items: [
        { label: 'Show sidebar', checked: !$('#shell').classList.contains('no-side'), disabled: !d, run: () => togglePanel() },
        { label: 'Pages', icon: 'page', disabled: !pdf, run: () => showTab('pages') },
        { label: 'Contents', icon: 'list', disabled: !pdf, run: () => showTab('contents') },
        { label: 'Marks', icon: 'marks', disabled: !pdf, run: () => showTab('marks') },
        { label: '', sep: true },
        { label: 'Zoom in', icon: 'zoomIn', kbd: 'Ctrl+=', disabled: !d, run: () => zoomBy(1.2) },
        { label: 'Zoom out', icon: 'zoomOut', kbd: 'Ctrl+−', disabled: !d, run: () => zoomBy(1 / 1.2) },
        { label: 'Actual size', icon: 'actual', disabled: !d, run: () => setZoom(1) },
        { label: 'Fit width', icon: 'fitwidth', kbd: 'Ctrl+0', disabled: !d, run: () => setZoom('fit') },
        { label: '', sep: true },
        { label: 'Continuous scroll', checked: d?.mode === 'cont', disabled: !pdf, run: () => setMode('cont') },
        { label: 'One page at a time', checked: d?.mode === 'single', disabled: !pdf, run: () => setMode('single') },
        { label: '', sep: true },
        {
          label: 'Theme',
          icon: 'theme',
          sub: [
            ...BUILT_INS.map((b) => ({ label: b.label, checked: curTheme() === b.id, run: () => applyTheme(b.id) })),
            ...(installedThemes().length ? [{ label: '', sep: true }] : []),
            ...installedThemes().map((t) => ({ label: t.name, checked: curTheme() === t.id, run: () => applyTheme(t.id) })),
            { label: '', sep: true },
            { label: 'Install theme file…', icon: 'plus', run: () => themeFile.click() },
            { label: 'Manage themes…', icon: 'manage', run: () => void manageThemes() },
          ],
        },
      ],
    },
    {
      label: 'Page',
      items: [
        { label: pdf ? 'Rotate left' : 'Rotate image left', icon: 'rotL', disabled: !d, run: () => rotate(-1) },
        { label: pdf ? 'Rotate right' : 'Rotate image right', icon: 'rotR', disabled: !d, run: () => rotate(1) },
        { label: 'Delete selected pages', icon: 'delPage', disabled: !pdf || !sel, kbd: 'Del', run: () => d && deletePages(d, d.sel) },
        ...pageTransferItems(d),
        { label: 'Split into several files…', icon: 'split', disabled: !pdf || d!.pages.length < 2, run: () => d && void splitPdf(d) },
        { label: '', sep: true },
        { label: 'First page', icon: 'first', kbd: 'Home', disabled: !pdf, run: () => goPage(0) },
        { label: 'Previous page', icon: 'up', kbd: 'PgUp', disabled: !pdf, run: () => d && goPage(d.cur - 1) },
        { label: 'Next page', icon: 'down', kbd: 'PgDn', disabled: !pdf, run: () => d && goPage(d.cur + 1) },
        { label: 'Last page', icon: 'last', kbd: 'End', disabled: !pdf, run: () => d && goPage(d.pages.length - 1) },
      ],
    },
    {
      label: 'Tools',
      items: [
        { label: 'Markup toolbar', checked: markupOn(), disabled: !d, run: () => setMarkup(!markupOn()) },
        { label: '', sep: true },
        { label: 'Select', icon: 'cursor', checked: markupOn() && app.tool === 'select', disabled: !d, run: useTool('select') },
        { label: 'Highlight', icon: 'highlight', disabled: !pdf, run: useTool('highlight') },
        { label: 'Underline', icon: 'underline', disabled: !pdf, run: useTool('underline') },
        { label: 'Strikethrough', icon: 'strike', disabled: !pdf, run: useTool('strike') },
        { label: 'Text box', icon: 'text', disabled: !d, run: useTool('text') },
        { label: 'Rectangle', icon: 'rectangle', disabled: !d, run: useShape('rect') },
        { label: 'Ellipse', icon: 'ellipse', disabled: !d, run: useShape('ellipse') },
        { label: 'Line', icon: 'line', disabled: !d, run: useShape('line') },
        { label: 'Arrow', icon: 'arrowUpRight', disabled: !d, run: useShape('arrow') },
        { label: 'Draw', icon: 'pen', disabled: !d, run: useTool('pen') },
        { label: 'Type on page', icon: 'form', disabled: !pdf, run: useTool('form') },
        { label: 'Redact', icon: 'redact', disabled: !d, run: useTool('redact') },
        { label: 'Sticky note', icon: 'note', disabled: !pdf, run: useTool('note') },
        { label: 'Stamp', icon: 'stamp', disabled: !d, sub: stampItems() },
        { label: 'Sign…', icon: 'sign', disabled: !d, run: () => $('#btn-sign-quick').click() },
        { label: '', sep: true },
        { label: 'Recognise text in scans (OCR)', icon: 'scan', disabled: !pdf, run: () => d && void runOcr(d) },
      ],
    },
    {
      label: 'Help',
      items: [
        { label: 'Find a feature…', icon: 'search', kbd: 'Ctrl+K', run: findFeature },
        { label: 'Help and FAQ', icon: 'help', kbd: 'F1', run: openHelp },
        { label: 'Keyboard shortcuts', icon: 'keyboard', run: () => void shortcutsDialog() },
        { label: 'About Inkly', icon: 'info', run: () => void aboutDialog() },
      ],
    },
  ];
}

export function mountMenubar() {
  themeFile = themeFileInput();
  const barEl = $('#menubar');
  const labels = ['File', 'Edit', 'View', 'Page', 'Tools', 'Help'];
  const open = (btn: HTMLElement) => {
    const top = menuTops().find((t) => t.label === btn.textContent)!;
    popover(btn, (close) => menu(top.items, close));
  };
  for (const l of labels) {
    const b = h('button', { class: 'mb', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, l);
    b.addEventListener('click', () => (b.getAttribute('aria-expanded') === 'true' ? closePopover() : open(b)));
    b.addEventListener('pointerenter', () => {
      if (barEl.querySelector('[aria-expanded="true"]') && b.getAttribute('aria-expanded') !== 'true') open(b);
    });
    barEl.append(b);
  }
  // Closed menu bar: arrows move between the menus, Down opens one.
  barEl.addEventListener('keydown', (e) => {
    const cur = document.activeElement as HTMLElement;
    const mbs = [...barEl.querySelectorAll<HTMLElement>('.mb')];
    const i = mbs.indexOf(cur);
    if (i < 0) return;
    if (e.key === 'ArrowDown') return e.preventDefault(), cur.click();
    const to = e.key === 'ArrowRight' ? (i + 1) % mbs.length : e.key === 'ArrowLeft' ? (i - 1 + mbs.length) % mbs.length : e.key === 'Home' ? 0 : e.key === 'End' ? mbs.length - 1 : -1;
    if (to >= 0) (e.preventDefault(), mbs[to].focus());
  });
}

