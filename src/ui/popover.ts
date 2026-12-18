import { h } from '../util';
import { ic } from '../icons';

/* Popovers and menus: one open at a time, shared by the menu bar, toolbar buttons, tab menus and the Sign menu. */
let closePop: (() => void) | null = null;
export const closePopover = () => closePop?.();

/** Open a popover at a point (a right-click), rather than under a button. */
export function popoverAt(x: number, y: number, build: (close: () => void) => HTMLElement) {
  const spot = h('span', { tabindex: -1, 'aria-hidden': 'true', style: { position: 'fixed', left: `${x}px`, top: `${y - 6}px`, width: '0', height: '0' } });
  document.body.append(spot);
  popover(spot, build, 'start', () => spot.remove());
}

export function popover(anchor: HTMLElement, build: (close: () => void) => HTMLElement, align: 'start' | 'end' = 'start', onClose?: () => void) {
  closePop?.();
  const pop = h('div', { class: 'pop', role: 'menu' });
  const close = () => {
    const hadFocus = pop.contains(document.activeElement);
    pop.remove();
    if (hadFocus) anchor.focus({ preventScroll: true }); // keep the keyboard where it was
    anchor.setAttribute('aria-expanded', 'false');
    onClose?.();
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', key, true);
    closePop = null;
  };
  const outside = (e: Event) => {
    if (!pop.contains(e.target as Node) && !anchor.contains(e.target as Node)) close();
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
      anchor.focus();
      return;
    }
    if (e.key === 'Tab') return close();
    const cur = document.activeElement as HTMLElement | null;
    if (!cur || !pop.contains(cur)) return;
    // Up, Down, Home and End walk the items of the menu the focus is in (submenus have their own list).
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      const box = (cur.closest('.menu') ?? pop.querySelector('.menu')) as HTMLElement;
      const list = [...box.querySelectorAll<HTMLElement>(':scope > button:not([disabled]), :scope > .msub > button')];
      if (!list.length) return;
      const i = list.indexOf(cur);
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : e.key === 'ArrowDown' ? (i + 1) % list.length : (i - 1 + list.length) % list.length;
      e.preventDefault();
      e.stopPropagation();
      list[to].focus();
      return;
    }
    // In the menu bar, Left and Right move to the neighbouring menu.
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && anchor.classList.contains('mb')) {
      if (e.key === 'ArrowRight' && cur.hasAttribute('aria-haspopup')) return; // opens its own submenu
      if (e.key === 'ArrowLeft' && cur.closest('.sub')) return; // closes its own submenu
      const mbs = [...anchor.parentElement!.querySelectorAll<HTMLElement>('.mb')];
      const next = mbs[(mbs.indexOf(anchor) + (e.key === 'ArrowRight' ? 1 : mbs.length - 1)) % mbs.length];
      e.preventDefault();
      e.stopPropagation();
      next.click();
    }
  };
  pop.append(build(close));
  document.body.append(pop);
  const r = anchor.getBoundingClientRect();
  const left = align === 'end' ? r.right - pop.offsetWidth : r.left;
  pop.style.left = `${Math.max(8, Math.min(left, innerWidth - pop.offsetWidth - 8))}px`;
  pop.style.top = `${Math.max(8, Math.min(r.bottom + 6, innerHeight - pop.offsetHeight - 8))}px`;
  anchor.setAttribute('aria-expanded', 'true');
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('keydown', key, true);
  closePop = close;
  (pop.querySelector('button:not([disabled])') as HTMLElement | null)?.focus();
}

export interface MenuItem {
  label: string;
  icon?: string;
  kbd?: string;
  checked?: boolean;
  disabled?: boolean;
  sep?: boolean;
  sub?: MenuItem[];
  run?: () => void;
}
export function menu(items: MenuItem[], close: () => void, cls = 'menu'): HTMLElement {
  return h(
    'div',
    { class: cls },
    ...items.map((it) => {
      if (it.sub) {
        const sub = menu(it.sub, close, 'menu sub');
        const trigger = h(
          'button',
          { type: 'button', role: 'menuitem', 'aria-haspopup': 'menu', onkeydown: (e: KeyboardEvent) => e.key === 'ArrowRight' && (sub.querySelector('button') as HTMLElement | null)?.focus() },
          h('span', { class: 'mi', html: it.icon ? ic(it.icon, 16) : '' }),
          h('span', { class: 'ml' }, it.label),
          h('span', { class: 'mi', html: ic('chevron', 16), style: { transform: 'rotate(-90deg)' } }),
        );
        const wrap = h('div', { class: 'msub' }, trigger, sub);
        wrap.addEventListener('pointerenter', () => {
          const r = wrap.getBoundingClientRect();
          wrap.classList.toggle('flip', r.right + 230 > innerWidth);
        });
        sub.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowLeft') {
            e.stopPropagation();
            trigger.focus();
          }
        });
        return wrap;
      }
      return it.sep
        ? h('hr')
        : h(
            'button',
            {
              type: 'button',
              role: it.checked === undefined ? 'menuitem' : 'menuitemradio',
              'aria-checked': it.checked === undefined ? undefined : String(it.checked),
              disabled: it.disabled,
              onclick: () => {
                close();
                it.run?.();
              },
            },
            h('span', { class: 'mi', html: it.checked ? ic('check', 16) : it.icon ? ic(it.icon, 16) : '' }),
            h('span', { class: 'ml' }, it.label),
            it.kbd ? h('kbd', {}, it.kbd) : null,
          );
    }),
  );
}
