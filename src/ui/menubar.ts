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
import { openRecent, pickFiles, pickInsertFiles } from './files';
import { saveItems } from './export';
import { closeDoc, moveToNewWindow } from './tabs';
import { deleteSelectedMark, rotate, runOcr, selectAllPages, setMode } from './commands';
import { focusSearch } from './search';
import { markupOn, setMarkup, useShape, useTool } from './toolbar';

let themeFile: HTMLInputElement;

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
          disabled: !recentFiles().length,
          sub: recentFiles().length
            ? [
                ...recentFiles().map((r) => ({ label: r.name, run: () => void openRecent(r.path) })),
                { label: '', sep: true },
                { label: 'Clear recent files', run: () => forgetRecent() },
              ]
            : undefined,
        },
        { label: 'Open sample PDF', icon: 'file', run: () => $('#empty-sample-pdf').click() },
        { label: 'New window', kbd: 'Ctrl+Shift+N', run: () => void newWindow() },
        { label: '', sep: true },
        ...saveItems(d),
        { label: 'Print…', kbd: 'Ctrl+P', disabled: !d, run: () => d && void printDoc(d) },
        { label: '', sep: true },
        { label: 'Move tab to new window', disabled: !d || !isTauri, run: () => d && void moveToNewWindow(d) },
        { label: 'Close tab', kbd: 'Ctrl+W', disabled: !d, run: () => d && void closeDoc(d) },
        { label: 'Exit', run: () => void quitApp() },
      ],
    },
    {
      label: 'Edit',
      items: [
        { label: 'Undo', icon: 'undo', kbd: 'Ctrl+Z', disabled: !d?.undo.length, run: () => d && undo(d) },
        { label: 'Redo', icon: 'redo', kbd: 'Ctrl+Y', disabled: !d?.redo.length, run: () => d && redo(d) },
        { label: '', sep: true },
        { label: 'Delete selected mark', kbd: 'Del', disabled: !hasMark, run: () => void deleteSelectedMark(d) },
        { label: 'Select all pages', disabled: !pdf, run: () => selectAllPages(d) },
        { label: '', sep: true },
        { label: 'Find…', icon: 'search', kbd: 'Ctrl+F', disabled: !d, run: focusSearch },
      ],
    },
    {
      label: 'View',
      items: [
        { label: 'Show sidebar', checked: !$('#shell').classList.contains('no-side'), disabled: !d, run: () => togglePanel() },
        { label: 'Pages', disabled: !pdf, run: () => showTab('pages') },
        { label: 'Contents', disabled: !pdf, run: () => showTab('contents') },
        { label: 'Marks', disabled: !pdf, run: () => showTab('marks') },
        { label: '', sep: true },
        { label: 'Zoom in', icon: 'zoomIn', kbd: 'Ctrl+=', disabled: !d, run: () => zoomBy(1.2) },
        { label: 'Zoom out', icon: 'zoomOut', kbd: 'Ctrl+−', disabled: !d, run: () => zoomBy(1 / 1.2) },
        { label: 'Actual size', disabled: !d, run: () => setZoom(1) },
        { label: 'Fit width', kbd: 'Ctrl+0', disabled: !d, run: () => setZoom('fit') },
        { label: '', sep: true },
        { label: 'Continuous scroll', checked: d?.mode === 'cont', disabled: !pdf, run: () => setMode('cont') },
        { label: 'One page at a time', checked: d?.mode === 'single', disabled: !pdf, run: () => setMode('single') },
        { label: '', sep: true },
        {
          label: 'Theme',
          sub: [
            ...BUILT_INS.map((b) => ({ label: b.label, checked: curTheme() === b.id, run: () => applyTheme(b.id) })),
            ...(installedThemes().length ? [{ label: '', sep: true }] : []),
            ...installedThemes().map((t) => ({ label: t.name, checked: curTheme() === t.id, run: () => applyTheme(t.id) })),
            { label: '', sep: true },
            { label: 'Install theme file…', run: () => themeFile.click() },
            { label: 'Manage themes…', run: () => void manageThemes() },
          ],
        },
      ],
    },
    {
      label: 'Page',
      items: [
        { label: pdf ? 'Rotate left' : 'Rotate image left', icon: 'rotL', disabled: !d, run: () => rotate(-1) },
        { label: pdf ? 'Rotate right' : 'Rotate image right', icon: 'rotR', disabled: !d, run: () => rotate(1) },
        { label: 'Delete selected pages', disabled: !pdf || !sel, kbd: 'Del', run: () => d && deletePages(d, d.sel) },
        { label: 'Insert pages from a PDF…', icon: 'pages', disabled: !pdf, run: pickInsertFiles },
        { label: '', sep: true },
        { label: 'First page', kbd: 'Home', disabled: !pdf, run: () => goPage(0) },
        { label: 'Previous page', kbd: 'PgUp', disabled: !pdf, run: () => d && goPage(d.cur - 1) },
        { label: 'Next page', kbd: 'PgDn', disabled: !pdf, run: () => d && goPage(d.cur + 1) },
        { label: 'Last page', kbd: 'End', disabled: !pdf, run: () => d && goPage(d.pages.length - 1) },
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
        { label: 'Text box', icon: 'text', disabled: !d, run: useTool('text') },
        { label: 'Rectangle', icon: 'shape', disabled: !d, run: useShape('rect') },
        { label: 'Ellipse', icon: 'shape', disabled: !d, run: useShape('ellipse') },
        { label: 'Draw', icon: 'pen', disabled: !d, run: useTool('pen') },
        { label: 'Type on page', icon: 'form', disabled: !pdf, run: useTool('form') },
        { label: 'Redact', icon: 'redact', disabled: !d, run: useTool('redact') },
        { label: 'Sign…', icon: 'sign', disabled: !d, run: () => $('#btn-sign-quick').click() },
        { label: '', sep: true },
        { label: 'Recognise text in scans (OCR)', icon: 'search', disabled: !pdf, run: () => d && void runOcr(d) },
      ],
    },
    {
      label: 'Help',
      items: [
        { label: 'Keyboard shortcuts', run: () => void shortcutsDialog() },
        { label: 'About Inkly', run: () => void aboutDialog() },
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

