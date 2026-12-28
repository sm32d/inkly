import { h } from '../util';

// Keep the insertion marker under the pointer even when the rows move beneath it.
export function edgeVelocity(y: number, height: number) {
  const zone = Math.min(64, height / 4);
  if (zone <= 0) return 0;
  const distance = Math.max(0, Math.min(y, height - y));
  if (distance >= zone) return 0;
  return (y < height / 2 ? -1 : 1) * 700 * (1 - distance / zone) ** 2;
}

export function dropSlot(list: HTMLElement, y: number) {
  let lo = 0,
    hi = list.children.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    const box = list.children[mid].getBoundingClientRect();
    if (y < box.top + box.height / 2) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

export function trackInsertion(viewport: HTMLElement, list: HTMLElement) {
  let frame = 0,
    y = 0,
    last = 0,
    fraction = 0;
  let marker: Element | undefined;
  const clear = () => marker?.classList.remove('drop-before', 'drop-after');
  function stop() {
    cancelAnimationFrame(frame);
    frame = last = fraction = 0;
    clear();
    marker = undefined;
  }
  function tick(time: number) {
    if (!viewport.isConnected || !list.children.length) return stop();
    const rect = viewport.getBoundingClientRect();
    fraction += (edgeVelocity(y - rect.top, rect.height) * Math.min(40, time - last)) / 1000;
    last = time;
    const pixels = Math.trunc(fraction);
    fraction -= pixels;
    if (pixels) viewport.scrollTop += pixels;
    const slot = dropSlot(list, y);
    const next = list.children[slot] ?? list.lastElementChild!;
    const side = slot === list.children.length ? 'drop-after' : 'drop-before';
    if (next !== marker || !next.classList.contains(side)) {
      clear();
      marker = next;
      marker.classList.add(side);
    }
    frame = requestAnimationFrame(tick);
  }
  function update(clientY: number) {
    y = clientY;
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  return { update, stop };
}

// Pointer capture keeps wheel and trackpad scrolling available during internal moves.
export function dragRows(list: HTMLElement, move: (from: number, to: number) => void) {
  const track = trackInsertion(list, list);
  let cancel = () => {};
  list.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    const target = e.target as Element;
    const row = target.closest<HTMLElement>('.merge-row');
    if (!row || target.closest('button:not(.merge-thumb),select') || (e.pointerType === 'touch' && !target.closest('.merge-grip')))
      return;
    const from = Array.from(list.children).indexOf(row);
    const rect = row.getBoundingClientRect();
    let ghost: HTMLElement | undefined;
    const capture = target.closest<HTMLElement>('.merge-thumb') ?? row;
    capture.setPointerCapture(e.pointerId);
    function onMove(event: PointerEvent) {
      if (!ghost) {
        if (Math.hypot(event.clientX - e.clientX, event.clientY - e.clientY) < 5) return;
        ghost = h('div');
        ghost.className = 'merge-ghost';
        ghost.setAttribute('aria-hidden', 'true');
        ghost.textContent = row!.querySelector('.merge-title strong')!.textContent;
        list.parentElement!.append(ghost);
        row!.classList.add('dragging');
      }
      ghost.style.left = Math.min(event.clientX + 12, window.innerWidth - ghost.offsetWidth) + 'px';
      ghost.style.top = Math.min(event.clientY + 12, window.innerHeight - ghost.offsetHeight) + 'px';
      track.update(event.clientY);
    }
    function end(event?: PointerEvent) {
      track.stop();
      row!.classList.remove('dragging');
      row!.removeEventListener('pointermove', onMove);
      row!.removeEventListener('pointerup', end);
      row!.removeEventListener('lostpointercapture', end);
      if (capture.hasPointerCapture(e.pointerId)) capture.releasePointerCapture(e.pointerId);
      cancel = () => {};
      if (!ghost) return;
      ghost.remove();
      // A stationary thumbnail click previews it. A drag must never open that preview.
      const suppress = (click: MouseEvent) => click.stopImmediatePropagation();
      capture.addEventListener('click', suppress, { capture: true, once: true });
      setTimeout(() => capture.removeEventListener('click', suppress, true), 0);
      if (event?.type !== 'pointerup' || event.clientX < rect.left || event.clientX > rect.right) return;
      const slot = dropSlot(list, event.clientY);
      const to = slot - Number(slot > from);
      if (from !== to) move(from, to);
    }
    cancel = () => end();
    row.addEventListener('pointermove', onMove);
    row.addEventListener('pointerup', end);
    row.addEventListener('lostpointercapture', end);
  });
  return () => cancel();
}
