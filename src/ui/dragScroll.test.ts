import { it, expect } from 'vitest';
import { edgeVelocity, dropSlot } from './dragScroll';

it('scrolls faster at either edge and stops in the centre', () => {
  expect(edgeVelocity(0, 400)).toBe(-700);
  expect(edgeVelocity(400, 400)).toBe(700);
  expect(edgeVelocity(12, 400)).toBeLessThan(edgeVelocity(50, 400));
  expect(edgeVelocity(200, 400)).toBe(0);
  expect(edgeVelocity(64, 400)).toBe(0);
  expect(edgeVelocity(40, 80)).toBe(0);
});

it('tracks new row positions while the pointer stays still', () => {
  let scrollTop = 0;
  const list = {
    children: Array.from({ length: 20 }, (_, i) => ({
      getBoundingClientRect: () => ({ top: i * 80 - scrollTop, height: 80 }),
    })),
  } as unknown as HTMLElement;
  expect(dropSlot(list, 30)).toBe(0);
  scrollTop = 320;
  expect(dropSlot(list, 30)).toBe(4);
  scrollTop = 1200;
  expect(dropSlot(list, 399)).toBe(20);
});
