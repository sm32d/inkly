// Help → Find a feature: type what you want to do in plain words, pick the command that does it.
// Matching is local (word stems plus a list of everyday phrases per command); nothing leaves the device.
import { dialog, h } from '../util';
import { ic } from '../icons';
import type { MenuItem } from './popover';
import { openHelp } from './help';
import { search, type Found } from '../findrules';

/** Every runnable command in the menus (submenus included), with where it lives. */
export function collect(tops: { label: string; items: MenuItem[] }[], extra: MenuItem[] = []): Found[] {
  const out: Found[] = [];
  const walk = (items: MenuItem[], path: string) => {
    for (const it of items) {
      if (it.sep || !it.label) continue;
      if (it.sub) walk(it.sub, `${path} › ${it.label}`);
      else if (it.run && !/^(Clear recent|Exit$)/.test(it.label)) out.push({ label: it.label, path, icon: it.icon, kbd: it.kbd, disabled: it.disabled, run: it.run });
    }
  };
  for (const t of tops) walk(t.items, t.label);
  walk(extra, 'Sign');
  return out;
}

export async function openFinder(all: Found[]) {
  const input = h('input', { type: 'text', autocomplete: 'off', spellcheck: false, placeholder: 'What do you want to do? e.g. sign a form, hide a name, split a PDF', 'aria-label': 'What do you want to do?' }) as HTMLInputElement;
  const list = h('div', { class: 'finder-list', role: 'listbox', 'aria-label': 'Matching features' });
  let results: Found[] = [];
  let cur = 0;
  let pick: Found | null = null;
  const render = () => {
    list.replaceChildren();
    if (!input.value.trim()) return void list.append(h('p', { class: 'hint' }, 'Describe it in your own words. Nothing you type leaves your computer.'));
    if (!results.length) return void list.append(h('p', { class: 'hint' }, 'No matching feature. Try another word, or open the Help and FAQ.'));
    results.forEach((f, i) =>
      list.append(
        h(
          'button',
          {
            type: 'button',
            role: 'option',
            class: 'finder-item',
            'aria-selected': String(i === cur),
            title: f.disabled ? 'Not available right now (for example, no file is open)' : '',
            onclick: () => ((pick = f), d.close()),
          },
          h('span', { class: 'mi', html: f.icon ? ic(f.icon, 16) : '' }),
          h('span', { class: 'ml' }, f.label, h('small', {}, `${f.path}${f.disabled ? ' · not available right now' : ''}`)),
          f.kbd ? h('kbd', {}, f.kbd) : '',
        ),
      ),
    );
  };
  input.addEventListener('input', () => {
    results = search(input.value, all);
    cur = 0;
    render();
  });
  let d!: HTMLDialogElement;
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (results.length) cur = (cur + (e.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length;
      render();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (results[cur]) ((pick = results[cur]), d.close());
    }
  });
  render();
  setTimeout(() => {
    d = document.querySelector('dialog.dlg[aria-label="Find a feature"]') as HTMLDialogElement;
    input.focus();
  }, 30);
  const r = await dialog('Find a feature', h('div', { class: 'finder' }, input, list), [
    { label: 'Open Help and FAQ', value: 'help' },
    { label: 'Close', value: 'cancel', primary: true },
  ]);
  if (r === 'help') return openHelp();
  const chosen = pick as Found | null;
  if (chosen && !chosen.disabled) setTimeout(chosen.run, 0);
}
