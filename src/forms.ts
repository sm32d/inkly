import type { Doc, PageRef } from './types';

/** A fillable field widget on one page, positioned as fractions of the displayed page. */
export type FieldKind = 'text' | 'check' | 'radio' | 'choice';
export interface Field {
  key: string;
  name: string;
  kind: FieldKind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Font size in PDF points; 0 means size to the box. */
  fs: number;
  multiline: boolean;
  password: boolean;
  maxLen: number;
  align: 'left' | 'center' | 'right';
  options: { value: string; label: string }[];
  /** Value a radio button or check box writes when chosen. */
  on: string;
  initial: string | boolean;
}

export type FormValues = Record<string, string | boolean>;

/** Values are keyed by source file index and the field's full name. */
export const fkey = (src: number, name: string) => `${src}|${name}`;

const raw = new Map<string, Promise<any[]>>();

function rawWidgets(d: Doc, p: PageRef): Promise<any[]> {
  const k = `${d.id}:${p.src}:${p.num}`;
  let hit = raw.get(k);
  if (!hit) {
    hit = (async () => {
      const page = await d.srcs[p.src].pdf.getPage(p.num);
      const all = await page.getAnnotations({ intent: 'display' });
      return all.filter((a: any) => a.subtype === 'Widget' && !a.hidden && !a.readOnly && a.fieldName && a.rect);
    })().catch(() => []);
    raw.set(k, hit);
  }
  return hit;
}

export function forgetForms(docId: string) {
  for (const k of [...raw.keys()]) if (k.startsWith(`${docId}:`)) raw.delete(k);
}

const str = (v: unknown) => (Array.isArray(v) ? String(v[0] ?? '') : v == null ? '' : String(v));

/** Fillable fields on a page, in the page's current display orientation. */
export async function fieldsOf(d: Doc, p: PageRef, rotation: number): Promise<Field[]> {
  const widgets = await rawWidgets(d, p);
  if (!widgets.length) return [];
  const page = await d.srcs[p.src].pdf.getPage(p.num);
  const vp = page.getViewport({ scale: 1, rotation });
  const out: Field[] = [];
  for (const a of widgets) {
    let kind: FieldKind;
    if (a.fieldType === 'Tx') kind = 'text';
    else if (a.fieldType === 'Ch') kind = 'choice';
    else if (a.fieldType === 'Btn' && a.checkBox) kind = 'check';
    else if (a.fieldType === 'Btn' && a.radioButton) kind = 'radio';
    else continue; // push buttons and signature fields are not fillable here
    const [x1, y1, x2, y2] = vp.convertToViewportRectangle(a.rect);
    const x = Math.min(x1, x2);
    const y = Math.min(y1, y2);
    const w = Math.abs(x2 - x1);
    const h = Math.abs(y2 - y1);
    if (w < 2 || h < 2) continue;
    const on = kind === 'radio' ? str(a.buttonValue) : str(a.exportValue) || 'Yes';
    const fv = str(a.fieldValue);
    let initial: string | boolean = fv;
    if (kind === 'check') initial = fv !== '' && fv !== 'Off';
    if (kind === 'radio') initial = fv;
    out.push({
      key: fkey(p.src, a.fieldName),
      name: a.fieldName,
      kind,
      x: x / vp.width,
      y: y / vp.height,
      w: w / vp.width,
      h: h / vp.height,
      fs: Number(a.defaultAppearanceData?.fontSize) || 0,
      multiline: !!a.multiLine,
      password: !!a.password,
      maxLen: Number(a.maxLen) || 0,
      align: a.textAlignment === 1 ? 'center' : a.textAlignment === 2 ? 'right' : 'left',
      options: (a.options ?? []).map((o: any) => ({ value: str(o.exportValue ?? o.displayValue), label: str(o.displayValue ?? o.exportValue) })),
      on,
      initial,
    });
  }
  return out;
}

/** Current value of a field: what the user typed, else what the PDF already holds. */
export function valueOf(d: Doc, f: Field): string | boolean {
  const v = d.form?.[f.key];
  return v === undefined ? f.initial : v;
}

export function setValue(d: Doc, key: string, v: string | boolean) {
  (d.form ??= {})[key] = v;
  d.dirty = true;
  d.exported = false;
}

export async function countFields(d: Doc): Promise<number> {
  const seen = new Set<string>();
  for (const p of d.pages) {
    for (const f of await fieldsOf(d, p, 0)) seen.add(f.key);
  }
  return seen.size;
}

/** Paint typed values onto a canvas, for exports that flatten pages to pictures. */
export async function drawFormValues(d: Doc, p: PageRef, rotation: number, ctx: CanvasRenderingContext2D, W: number, H: number) {
  if (!d.form || !Object.keys(d.form).length) return;
  const fields = await fieldsOf(d, p, rotation);
  for (const f of fields) {
    if (d.form[f.key] === undefined) continue;
    const v = d.form[f.key];
    const x = f.x * W;
    const y = f.y * H;
    const w = f.w * W;
    const h = f.h * H;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = '#fff';
    if (f.kind === 'check' || f.kind === 'radio') {
      const on = f.kind === 'check' ? v === true : v === f.on;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#222';
      ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.06);
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      if (on) {
        ctx.fillStyle = '#111';
        ctx.font = `${Math.min(w, h) * 0.9}px sans-serif`;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.fillText(f.kind === 'check' ? '✓' : '●', x + w / 2, y + h / 2);
      }
    } else {
      ctx.fillRect(x, y, w, h);
      const text = f.kind === 'choice' ? (f.options.find((o) => o.value === v)?.label ?? String(v)) : String(v);
      const size = f.fs ? (f.fs * W) / dispWidthPts(d, p, rotation) : Math.min(h * 0.7, W * 0.02);
      ctx.fillStyle = '#111';
      ctx.font = `${size}px Helvetica, Arial, sans-serif`;
      ctx.textBaseline = f.multiline ? 'top' : 'middle';
      ctx.textAlign = f.align;
      const tx = f.align === 'left' ? x + 2 : f.align === 'right' ? x + w - 2 : x + w / 2;
      if (f.multiline) {
        let ty = y + 2;
        for (const line of text.split(/\r?\n/)) {
          ctx.fillText(line, tx, ty);
          ty += size * 1.2;
        }
      } else ctx.fillText(text, tx, y + h / 2);
    }
    ctx.restore();
  }
}

function dispWidthPts(_d: Doc, p: PageRef, rotation: number) {
  return rotation % 180 === 0 ? p.w : p.h;
}
