// The stamp library menu: pick a stamp, then click the page to place it.
import { app, setTool } from '../store';
import { dateStamp, dateText, STAMPS, type StampDef } from '../stamps';
import { toast } from '../util';
import { menu, popover, type MenuItem } from './popover';

export function armStamp(s: StampDef) {
  setTool('stamp');
  app.armedStamp = s; // setTool clears the armed stamp when the tool changes, so set it after
  toast('Click on the page where it should go.');
}

const nice = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

/** The stamps as menu items, shared by the toolbar's Stamp button and the Tools menu. */
export const stampItems = (): MenuItem[] => [
  ...STAMPS.map((s) => ({ label: nice(s.label), icon: 'stamp', run: () => armStamp(s) })),
  { label: '', sep: true },
  { label: `Today’s date (${dateText()})`, icon: 'calendar', run: () => armStamp(dateStamp()) },
];

export function stampMenu(anchor: HTMLElement) {
  popover(anchor, (close) => menu(stampItems(), close));
}
