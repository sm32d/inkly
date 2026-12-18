// Small dialogs the menus open: passwords, shortcuts, About and the theme manager.
import { dialog, h, saveBlob, toast } from '../util';
import { openExternal } from '../native';
import { applyTheme, exportThemeBlob, installedThemes, installThemeFile, removeTheme } from '../themes';
import iconUrl from '../../app-icon.svg?url';

export async function askPassword(name: string): Promise<string | null> {
  const inp = h('input', { type: 'password', autocomplete: 'off', 'aria-label': 'Password' }) as HTMLInputElement;
  const form = h('form', { onsubmit: (e: Event) => e.preventDefault() }, h('p', {}, `“${name}” is protected. Enter its password to open it.`), inp);
  const r = await dialog('Password needed', form, [
    { label: 'Cancel', value: 'cancel' },
    { label: 'Open', value: 'ok', primary: true },
  ]);
  return r === 'ok' ? inp.value : null;
}

/** Ask for a new password to protect a saved copy (typed twice). Returns null if cancelled. */
export async function askNewPassword(): Promise<string | null> {
  const a = h('input', { type: 'password', autocomplete: 'new-password', 'aria-label': 'Password' }) as HTMLInputElement;
  const b = h('input', { type: 'password', autocomplete: 'new-password', 'aria-label': 'Type the password again' }) as HTMLInputElement;
  const msg = h('p', { class: 'hint', role: 'alert' }, '');
  const form = h(
    'form',
    { class: 'expdlg', onsubmit: (e: Event) => e.preventDefault() },
    h('p', {}, 'Anyone opening the saved copy will need this password. Inkly can’t recover it if you forget it.'),
    h('label', { class: 'fld' }, h('span', { class: 'lab' }, 'Password'), a),
    h('label', { class: 'fld' }, h('span', { class: 'lab' }, 'Type it again'), b),
    msg,
  );
  for (;;) {
    const r = await dialog('Save with a password', form, [
      { label: 'Cancel', value: 'cancel' },
      { label: 'Save…', value: 'ok', primary: true },
    ]);
    if (r !== 'ok') return null;
    if (!a.value) msg.textContent = 'Type a password.';
    else if (a.value !== b.value) msg.textContent = 'The two passwords don’t match.';
    else return a.value;
  }
}

/* ---------- themes ---------- */
export async function installThemes(files: File[]) {
  for (const f of files) {
    try {
      const { theme, warnings } = await installThemeFile(f);
      applyTheme(theme.id);
      toast(`Installed theme “${theme.name}”.${warnings.length ? ' ' + warnings[0] : ''}`, 'info');
    } catch (e: any) {
      toast(`Couldn’t install ${f.name}: ${e?.message ?? e}`, 'error');
    }
  }
}

export async function manageThemes() {
  const list = installedThemes();
  const body = h('div', { class: 'theme-list' });
  if (!list.length) body.append(h('p', {}, 'No custom themes installed. Use View → Themes → Install theme file…'));
  for (const t of list) {
    body.append(
      h('div', { class: 'theme-row' },
        h('span', {}, `${t.name}${t.author ? ` · ${t.author}` : ''}`),
        h('button', { class: 'btn', type: 'button', onclick: () => void saveBlob(exportThemeBlob(t), `${t.id}.json`) }, 'Export'),
        h('button', { class: 'btn danger', type: 'button', onclick: (e: Event) => { removeTheme(t.id); (e.currentTarget as HTMLElement).closest('.theme-row')?.remove(); } }, 'Remove'),
      ),
    );
  }
  await dialog('Manage themes', body, [{ label: 'Close', value: 'ok', primary: true }]);
}

/** A hidden file input plus the handler that installs the chosen theme files. Returns the input so a menu can click it. */
export function themeFileInput(): HTMLInputElement {
  const input = h('input', { type: 'file', accept: '.json,application/json', hidden: '' }) as HTMLInputElement;
  document.body.append(input);
  input.addEventListener('change', () => {
    void installThemes(Array.from(input.files ?? []));
    input.value = '';
  });
  return input;
}

/* ---------- help ---------- */
export async function shortcutsDialog() {
  const rows: [string, string][] = [
    ['Help and FAQ', 'F1'], ['Find a feature', 'Ctrl+K'], ['Open a file', 'Ctrl+O'], ['New window', 'Ctrl+Shift+N'], ['Print', 'Ctrl+P'], ['Save', 'Ctrl+S'], ['Close tab', 'Ctrl+W'], ['Find in document', 'Ctrl+F'],
    ['Undo / Redo', 'Ctrl+Z / Ctrl+Y'], ['Zoom in / out', 'Ctrl+= / Ctrl+−'], ['Fit width', 'Ctrl+0'],
    ['Next / previous page', 'PgDn / PgUp'], ['Delete selected mark or page', 'Del'], ['Deselect, leave tool', 'Esc'],
    ['Bold / Italic / Underline (editing text)', 'Ctrl+B / I / U'], ['Finish editing text', 'Ctrl+Enter'],
  ];
  await dialog('Keyboard shortcuts', h('table', { class: 'keys' }, ...rows.map(([a, k]) => h('tr', {}, h('td', {}, a), h('td', {}, h('kbd', {}, k))))), [{ label: 'Close', value: 'ok', primary: true }]);
}

const REPO = 'https://github.com/sm32d/inkly';
export const HELP_URL = 'https://inkly.sume.uk/help/';

export async function aboutDialog() {
  const link = (label: string, url: string) =>
    h('a', { href: url, class: 'about-link', onclick: (e: Event) => { e.preventDefault(); void openExternal(url); } }, label);
  const check = h('span', { class: 'about-check', 'aria-hidden': 'true' });
  check.innerHTML = '<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 10.5l3.5 3.5 7.5-8"/></svg>';
  const dlg = h(
    'dialog',
    { class: 'dlg about', 'aria-label': 'About Inkly' },
    h('div', { class: 'about-brand' }, h('img', { src: iconUrl, alt: '', width: 112, height: 112 })),
    h(
      'div',
      { class: 'about-main' },
      h('h2', {}, 'Inkly'),
      h('p', { class: 'about-ver' }, h('span', { class: 'mono-num' }, `Version ${__APP_VERSION__} (64-bit)`), ' · ', link('What’s new', `${REPO}/releases`), ' · ', link('Help', HELP_URL)),
      h('div', { class: 'about-status' }, check, h('div', {}, h('b', {}, 'Everything stays on this PC.'), h('p', {}, 'Inkly never connects to the internet, so it doesn’t check for updates. New versions are on the releases page.'))),
      h('p', { class: 'about-text' }, 'A fast, private PDF and image viewer and editor for Windows. Designed and built by ', link('SuMe', 'https://sume.uk'), ', and released as free software under the GNU General Public License v3. Inkly is built on PDF.js, pdf-lib and Tauri.'),
      h(
        'p',
        { class: 'about-links' },
        link('Website', 'https://inkly.sume.uk'),
        link('Source code', REPO),
        link('Report a bug', `${REPO}/issues`),
        link('Licence', `${REPO}/blob/main/LICENSE`),
        link('Third-party software', 'https://inkly.sume.uk/third-party/'),
      ),
      h(
        'div',
        { class: 'about-foot' },
        h('span', {}, 'Copyright © 2026 SuMe. Inkly comes with no warranty.'),
        h('button', { class: 'btn pri', type: 'button', onclick: () => dlg.close() }, 'Close'),
      ),
    ),
  );
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  (dlg.querySelector('.btn.pri') as HTMLElement).focus();
}
