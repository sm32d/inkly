import type { Doc, Fmt, ShapeKind, Snap, Tool, PageRef } from './types';
import type { StampDef } from './stamps';
import { emitter } from './util';

export type Evt = 'docs' | 'active' | 'pages' | 'annots' | 'tool' | 'view' | 'dirty' | 'search' | 'sel' | 'style' | 'img';
const bus = emitter<Evt>();
export const on = bus.on;
export const emit = bus.emit;

export const app = {
  docs: [] as Doc[],
  active: null as Doc | null,
  tool: 'select' as Tool,
  shape: 'rect' as ShapeKind,
  color: '#c62828',
  hlColor: '#ffe84d',
  strokeW: 0.0035,
  /** Defaults for new text boxes; size is a fraction of page width (0.0196 is about 12 pt on Letter). */
  txt: { font: 'sans', bold: false, italic: false, ul: false, align: 'left', size: 0.0245 } as Fmt,
  /** Annotation currently selected: page uid + annotation id. */
  selAnnot: null as { uid: string; id: string } | null,
  /** Signature (data URL) armed for placement. */
  armedSig: null as string | null,
  /** What the Sign tool places next: a signature, initials, or today's date as text. */
  armedKind: 'sig' as 'sig' | 'initials' | 'date',
  /** Stamp armed for placement. */
  armedStamp: null as StampDef | null,
  search: { q: '', hits: [] as { uid: string; n: number }[], i: -1, total: 0 },
  scale: 1,
};

export const clonePages = (pages: PageRef[]): PageRef[] => pages.map((p) => ({ ...p, annots: structuredClone(p.annots) }));

function snap(d: Doc): Snap {
  return { srcs: [...d.srcs], sourceValues: {...d.form}, pages: clonePages(d.pages), img: d.img ? { ...d.img } : undefined };
}

function restore(d: Doc, s: Snap) {
  d.pages = clonePages(s.pages);
  // Keep edits to surviving fields. Restore values only for sources brought back by Redo.
  if (s.srcs && s.srcs.length !== d.srcs.length) {
    const boundary = Math.min(d.srcs.length, s.srcs.length);
    const values = d.form ??= {};
    for (const key of Object.keys(values)) if (Number(key.split('|')[0]) >= boundary) delete values[key];
    for (const [key,value] of Object.entries(s.sourceValues ?? {}))
      if (Number(key.split('|')[0]) >= boundary) values[key] = value;
    d.srcs = [...s.srcs];
  }
  if (s.img) d.img = { ...s.img };
}

/** Record an undoable edit. `structural` rebuilds the page list; otherwise only overlays redraw. */
export function edit(d: Doc, fn: () => void, structural = false) {
  d.undo.push(snap(d));
  if (d.undo.length > 60) d.undo.shift();
  d.redo.length = 0;
  fn();
  d.dirty = true;
  d.exported = false;
  emit(structural ? 'pages' : 'annots');
  emit('dirty');
}

export function undo(d: Doc) {
  const s = d.undo.pop();
  if (!s) return;
  d.redo.push(snap(d));
  restore(d, s);
  after(d);
}

export function redo(d: Doc) {
  const s = d.redo.pop();
  if (!s) return;
  d.undo.push(snap(d));
  restore(d, s);
  after(d);
}

function after(d: Doc) {
  d.dirty = true;
  d.sel = d.sel.filter((u) => d.pages.some((p) => p.uid === u));
  app.selAnnot = null;
  emit('pages');
  emit('dirty');
}

export function setTool(t: Tool) {
  app.tool = t;
  if (t !== 'select') app.selAnnot = null;
  if (t !== 'sign') {
    app.armedSig = null;
    app.armedKind = 'sig';
  }
  if (t !== 'stamp') app.armedStamp = null;
  emit('tool');
  emit('annots');
}

export function activate(d: Doc | null) {
  app.active = d;
  app.selAnnot = null;
  app.search = { q: '', hits: [], i: -1, total: 0 };
  emit('active');
}

export const SIG_KEY = 'inkly.signatures';
export const INITIALS_KEY = 'inkly.initials';
function readList(key: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
function writeList(key: string, s: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(s.slice(0, 6)));
  } catch {
    /* storage may be unavailable */
  }
}
export const loadSigs = () => readList(SIG_KEY);
export const saveSigs = (s: string[]) => writeList(SIG_KEY, s);
/** Saved initials, kept apart from signatures so each has its own slot in the Sign menu. */
export const loadInitials = () => readList(INITIALS_KEY);
export const saveInitials = (s: string[]) => writeList(INITIALS_KEY, s);
