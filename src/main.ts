import './style.css';
import { app, edit, emit, on, setTool } from './store';
import { $, toast } from './util';
import { measureText } from './annot';
import { exportPdf } from './pdfdoc';
import { computeScale, initStage, rebuild, refresh, resetStage } from './view';
import { initSidebar, togglePanel } from './sidebar';
import { launchFiles, mountWindowControls } from './native';
import { applyTheme, savedTheme } from './themes';
import { syncChrome } from './ui/chrome';
import { initToolbar, setMarkup, syncTools } from './ui/toolbar';
import { arrange } from './ui/arrange';
import { initFiles, openFiles } from './ui/files';
import { renderTabs } from './ui/tabs';
import { initSearch } from './ui/search';
import { initCommands } from './ui/commands';
import { initExport } from './ui/export';
import { mountMenubar } from './ui/menubar';
import { initKeyboard } from './ui/keyboard';
import { initContextMenu } from './ui/contextmenu';
import { initRecovery, offerRecovery } from './ui/recovery';

// Start-up. Each piece of the interface lives in src/ui; this file only wires them together.
initToolbar();
initFiles();
initSearch();
initCommands();
initExport();
mountMenubar();
applyTheme(savedTheme());
initKeyboard();
initContextMenu();

/* ---------- state sync ---------- */
on('docs', renderTabs);
on('active', () => {
  setMarkup(false);
  resetStage();
  computeScale();
  rebuild();
  renderTabs();
  syncChrome();
});
on('pages', () => {
  rebuild();
  renderTabs();
  syncChrome();
});
on('view', syncChrome);
on('dirty', () => {
  renderTabs();
  syncChrome();
});
on('img', refresh);
on('annots', syncChrome);

/* ---------- boot ---------- */
initStage();
initSidebar();
initRecovery();
syncTools();
renderTabs();
syncChrome();
if (matchMedia('(max-width: 900px)').matches) togglePanel(false);
// Small hook for demos, screenshots and tests.
(window as any).__inkly = { app, openFiles, edit, emit, setTool, setMarkup, measureText, exportPdf };

// Desktop shell: caption buttons and files passed at launch.
void mountWindowControls($('#titlebar'));
void launchFiles()
  .then(({ files, action }) => {
    if (action !== 'open') arrange(files, action === 'combine');
    else if (files.length) void openFiles(files);
    else if (!sample) void offerRecovery(openFiles);
  })
  .catch((e) => toast(`Couldn’t open the launch file: ${e?.message ?? e}`, 'error'));

// ?sample=pdf or ?sample=image opens a built-in sample, handy for demos and screenshots.
const qs = new URLSearchParams(location.search);
const sample = qs.get('sample') ?? '';
if (qs.get('theme') === 'light' || sample.endsWith('-light')) document.documentElement.dataset.theme = 'light';
else if (qs.get('theme') === 'black' || sample.endsWith('-black')) document.documentElement.dataset.theme = 'black';
if (sample.startsWith('pdf')) $('#empty-sample-pdf').click();
else if (sample.startsWith('image')) $('#empty-sample-img').click();
