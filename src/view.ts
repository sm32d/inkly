import 'pdfjs-dist/web/pdf_viewer.css';
import { pdfjs, dispPts, totalRot } from './pdfdoc';
import { drawImageDoc } from './imgdoc';
import { app, clonePages, edit, emit, on, setTool } from './store';
import type { Annot, Doc, PageRef } from './types';
import { FONTS, bboxOfPts, bboxOfRects, canResize, drawAnnots, getImg, hit, measureText, moveBy, resizeTo, setImgReadyHandler, stampBox } from './annot';
import { askNote } from './ui/note';
import { dateText } from './stamps';
import { createFmtBar, type FmtState } from './fmtbar';
import { $, clamp, h, uid } from './util';
import { bakeCrop } from './imgdoc';
import { findAll, locate } from './searchmatch';
import { fieldsOf, setValue, valueOf, type Field } from './forms';

const CSS_PER_PT = 4 / 3;
let stageEl: HTMLElement;
let pagesEl: HTMLElement;
const views = new Map<string, PageView>();
let io: IntersectionObserver;
let editingId: string | null = null;

const dpr = () => Math.min(window.devicePixelRatio || 1, 2.5);

/** New text boxes start from whatever was used last. */
function rememberFmt(p: Partial<FmtState>) {
  const { color, ...rest } = p;
  Object.assign(app.txt, rest);
  if (color) app.color = color;
}

class PageView {
  slot = h('section', { class: 'slot' });
  wrap = h('div', { class: 'pagewrap' });
  base = h('canvas', { class: 'base' });
  text = h('div', { class: 'textLayer' });
  ov = h('canvas', { class: 'ov' });
  forms = h('div', { class: 'formlayer' });
  inputs: { f: Field; el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement }[] = [];
  formsKey = '';
  rendered = '';
  visible = false;
  freeTimer = 0;
  task: { cancel(): void } | null = null;
  draft: Annot | null = null;
  fmt: ReturnType<typeof createFmtBar> | null = null;
  fmtId = '';
  ranges: Range[] = [];

  constructor(public p: PageRef) {
    this.slot.dataset.uid = p.uid;
    this.wrap.append(this.base, this.text, this.ov, this.forms);
    this.slot.append(this.wrap);
    this.wrap.addEventListener('pointerdown', (e) => this.down(e));
    this.wrap.addEventListener('dblclick', (e) => this.dbl(e));
    this.wrap.addEventListener('pointermove', (e) => this.hover(e));
    this.wrap.addEventListener('pointerleave', () => delete this.wrap.dataset.hover);
    io.observe(this.slot);
  }

  size() {
    const d = dispPts(this.p);
    return { W: d.w * app.scale, H: d.h * app.scale };
  }

  layout() {
    const { W, H } = this.size();
    // Name the page for screen readers; the picture itself is decoration (its text is in the text layer).
    const pages = app.active?.pages ?? [];
    this.slot.setAttribute('role', 'group');
    this.slot.setAttribute('aria-label', `Page ${pages.indexOf(this.p) + 1} of ${pages.length}`);
    this.base.setAttribute('aria-hidden', 'true');
    this.ov.setAttribute('aria-hidden', 'true');
    this.slot.style.width = `${W}px`;
    this.slot.style.height = `${H}px`;
    this.wrap.style.width = `${W}px`;
    this.wrap.style.height = `${H}px`;
    this.base.style.width = this.ov.style.width = `${W}px`;
    this.base.style.height = this.ov.style.height = `${H}px`;
    const k = dpr();
    this.ov.width = Math.max(1, Math.round(W * k));
    this.ov.height = Math.max(1, Math.round(H * k));
    this.forms.style.setProperty('--s', String(app.scale));
    this.drawOv();
    if (this.visible) {
      void this.renderBase();
      void this.buildForms();
    }
  }

  /** Real form fields of the PDF, drawn as inputs over the page. */
  async buildForms() {
    const d = app.active;
    if (!d || d.kind !== 'pdf') return;
    const rot = totalRot(this.p);
    const key = `${d.id}|${this.p.src}|${this.p.num}|${rot}`;
    if (key === this.formsKey) return;
    this.formsKey = key;
    const fields = await fieldsOf(d, this.p, rot);
    if (this.formsKey !== key) return;
    this.forms.replaceChildren();
    this.inputs = [];
    const group = uid('g');
    for (const f of fields) {
      const el = this.makeInput(d, f, group);
      el.classList.add('ff', `ff-${f.kind}`);
      el.setAttribute('aria-label', f.name);
      el.style.left = `${f.x * 100}%`;
      el.style.top = `${f.y * 100}%`;
      el.style.width = `${f.w * 100}%`;
      el.style.height = `${f.h * 100}%`;
      const pt = f.fs || Math.min(Math.max(f.h * dispPts(this.p).h * 0.62, 7), 14);
      el.style.setProperty('--fs', String(pt));
      this.forms.append(el);
      this.inputs.push({ f, el });
    }
  }

  makeInput(d: Doc, f: Field, group: string) {
    const changed = (v: string | boolean) => {
      setValue(d, f.key, v);
      emit('dirty');
      syncForm(f.key, this);
    };
    if (f.kind === 'text') {
      const el = f.multiline ? h('textarea', { spellcheck: 'false' }) : h('input', { type: f.password ? 'password' : 'text', spellcheck: 'false' });
      (el as HTMLInputElement).value = String(valueOf(d, f));
      if (f.maxLen) (el as HTMLInputElement).maxLength = f.maxLen;
      el.style.textAlign = f.align;
      el.addEventListener('input', () => changed((el as HTMLInputElement).value));
      return el as HTMLInputElement | HTMLTextAreaElement;
    }
    if (f.kind === 'choice') {
      const el = h('select', {}) as HTMLSelectElement;
      el.append(h('option', { value: '' }, ''));
      for (const o of f.options) el.append(h('option', { value: o.value }, o.label));
      el.value = String(valueOf(d, f));
      el.addEventListener('change', () => changed(el.value));
      return el;
    }
    const el = h('input', { type: f.kind === 'check' ? 'checkbox' : 'radio', name: `${group}:${f.key}` }) as HTMLInputElement;
    const v = valueOf(d, f);
    el.checked = f.kind === 'check' ? v === true : v === f.on;
    el.addEventListener('change', () => changed(f.kind === 'check' ? el.checked : f.on));
    return el;
  }

  /** Bring inputs in line with a value changed elsewhere (another widget of the same field, or an undo). */
  syncField(key: string) {
    const d = app.active;
    if (!d) return;
    for (const { f, el } of this.inputs) {
      if (f.key !== key) continue;
      const v = valueOf(d, f);
      if (f.kind === 'check') (el as HTMLInputElement).checked = v === true;
      else if (f.kind === 'radio') (el as HTMLInputElement).checked = v === f.on;
      else if ((el as HTMLInputElement).value !== v) (el as HTMLInputElement).value = String(v);
    }
  }

  key(d: Doc) {
    const i = d.img;
    return `${app.scale.toFixed(4)}|${totalRot(this.p)}|${i ? `${i.bright},${i.contrast},${i.sat},${i.bmp.width}x${i.bmp.height}` : ''}`;
  }

  async renderBase() {
    const d = app.active;
    if (!d) return;
    const key = this.key(d);
    if (key === this.rendered) return;
    this.rendered = key;
    this.task?.cancel();
    const { W, H } = this.size();
    const k = dpr();
    try {
      if (d.kind === 'image') {
        this.base.width = Math.round(W * k);
        this.base.height = Math.round(H * k);
        drawImageDoc(d, this.base.getContext('2d')!, this.base.width, this.base.height);
        return;
      }
      const page = await d.srcs[this.p.src].pdf.getPage(this.p.num);
      const rot = totalRot(this.p);
      const vp = page.getViewport({ scale: app.scale * k, rotation: rot });
      const buf = document.createElement('canvas');
      buf.width = Math.round(vp.width);
      buf.height = Math.round(vp.height);
      const task = page.render({ canvasContext: buf.getContext('2d')!, viewport: vp });
      this.task = task;
      await task.promise;
      if (this.rendered !== key) return;
      this.base.width = buf.width;
      this.base.height = buf.height;
      this.base.getContext('2d')!.drawImage(buf, 0, 0);
      const cssVp = page.getViewport({ scale: app.scale, rotation: rot });
      this.text.replaceChildren();
      this.text.style.width = `${cssVp.width}px`;
      this.text.style.height = `${cssVp.height}px`;
      this.text.style.setProperty('--scale-factor', String(app.scale));
      this.text.style.setProperty('--total-scale-factor', String(app.scale));
      const layer = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: this.text, viewport: cssVp });
      await layer.render();
      this.ocrSpans();
      this.marks();
    } catch (e: any) {
      if (e?.name !== 'RenderingCancelledException') {
        this.rendered = '';
        console.error(e);
      }
    }
  }

  /** Add invisible spans for words found by text recognition, so they can be selected, copied and searched. */
  ocrSpans() {
    this.text.querySelectorAll('.ocr').forEach((n) => n.remove());
    const words = this.p.ocr;
    if (!words?.length || !this.rendered) return;
    // pdf.js lays the text layer out in the page's native orientation and turns the whole layer to match the
    // page's rotation, so words go where they were on the scan, with no rotation of their own.
    const nw = this.p.w * app.scale;
    const nh = this.p.h * app.scale;
    const made = words.map((w) => {
      const s = h('span', { class: 'ocr' }, w.t);
      s.style.left = `${w.x * nw}px`;
      s.style.top = `${w.y * nh}px`;
      s.style.fontSize = `${w.h * nh}px`;
      return { s, want: w.w * nw };
    });
    this.text.append(...made.map((m) => m.s));
    // Measure after they are all in (one layout), then squeeze or stretch each word to the width it had on the scan.
    const have = made.map((m) => m.s.offsetWidth);
    made.forEach((m, i) => {
      if (have[i] > 0) m.s.style.transform = `scaleX(${m.want / have[i]})`;
    });
  }

  free() {
    this.task?.cancel();
    this.base.width = 1;
    this.base.height = 1;
    this.text.replaceChildren();
    this.ranges = [];
    this.rendered = '';
  }

  /** Work out the ranges of the searched word on this page (only the word, not its whole line). */
  marks(paint = true) {
    this.ranges = [];
    const q = app.search.q;
    if (q && this.text.childElementCount) {
      const nodes: { node: Text; start: number }[] = [];
      let joined = '';
      this.text.querySelectorAll('span').forEach((s) => {
        const node = [...s.childNodes].find((n): n is Text => n.nodeType === Node.TEXT_NODE);
        if (!node) return;
        if (nodes.length) joined += ' '; // same separator pageText() uses, so counts agree
        nodes.push({ node, start: joined.length });
        joined += node.data;
      });
      const at = (off: number) => {
        let j = nodes.length - 1;
        while (j > 0 && nodes[j].start > off) j--;
        const n = nodes[j];
        return [n.node, Math.min(Math.max(off - n.start, 0), n.node.length)] as const;
      };
      for (const i of findAll(joined, q)) {
        const [a, ao] = at(i);
        const [b, bo] = at(i + q.length);
        const r = new Range();
        r.setStart(a, ao);
        r.setEnd(b, bo);
        this.ranges.push(r);
      }
    }
    if (paint) {
      paintMatches();
      if (revealPending) revealSearch(false);
    }
  }

  drawOv() {
    const { W, H } = this.size();
    const k = dpr();
    const ctx = this.ov.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.ov.width, this.ov.height);
    ctx.scale(k, k);
    const sel = app.selAnnot?.uid === this.p.uid ? app.selAnnot.id : null;
    drawAnnots(ctx, this.draft ? [...this.p.annots, this.draft] : this.p.annots, W, H, { selected: sel, skip: editingId, accent: cssVar('--acc'), preview: true });
    this.syncFmt();
  }

  coords(e: { clientX: number; clientY: number }) {
    const r = this.wrap.getBoundingClientRect();
    const { W, H } = this.size();
    return { fx: (e.clientX - r.left) / r.width, fy: (e.clientY - r.top) / r.height, W, H };
  }

  styleOf(type: Annot['type']): Pick<Annot, 'color' | 'stroke' | 'size'> {
    const color = type === 'hl' ? app.hlColor : app.color;
    return { color, stroke: type === 'ul' || type === 'st' ? 0.0022 : app.strokeW, size: app.tool === 'form' ? 0.0185 : app.txt.size };
  }

  /** Cursor feedback: grab over a movable mark, a resize cursor over its handle. */
  hover(e: PointerEvent) {
    if (app.tool !== 'select' || e.buttons || (e.target as HTMLElement).closest('textarea,.fmtbar,.crop,.ff')) {
      delete this.wrap.dataset.hover;
      return;
    }
    const { fx, fy, W, H } = this.coords(e);
    const cur = app.selAnnot?.uid === this.p.uid ? this.p.annots.find((a) => a.id === app.selAnnot!.id) : undefined;
    let state = '';
    if (cur && canResize(cur)) {
      const r = this.wrap.getBoundingClientRect();
      if (Math.abs(e.clientX - r.left - ((cur.x + cur.w) * W + 4)) < 9 && Math.abs(e.clientY - r.top - ((cur.y + cur.h) * H + 4)) < 9) state = 'resize';
    }
    if (!state && this.p.annots.some((a) => hit(a, fx, fy, W, H))) state = 'move';
    if (state) this.wrap.dataset.hover = state;
    else delete this.wrap.dataset.hover;
  }

  down(e: PointerEvent) {
    const d = app.active;
    if (!d || e.button !== 0 || (e.target as HTMLElement).closest('textarea,.crop,.fmtbar,.ff')) return;
    const t = app.tool;
    const { fx, fy, W, H } = this.coords(e);
    if (t === 'select') return this.downSelect(e, d, fx, fy, W, H);
    if (t === 'pen') return this.downPen(e, d);
    if (t === 'shape') return app.shape === 'line' || app.shape === 'arrow' ? this.downLine(e, d) : this.downShape(e, d);
    if (t === 'note') {
      e.preventDefault();
      return void this.placeNote(d, fx, fy, W, H);
    }
    if (t === 'stamp') {
      e.preventDefault();
      return this.placeStamp(d, fx, fy, W, H);
    }
    if (t === 'redact') return this.downShape(e, d, 'redact');
    if (t === 'text' || t === 'form') {
      e.preventDefault();
      return this.editText(null, fx, fy);
    }
    if (t === 'sign') {
      e.preventDefault();
      if (app.armedKind === 'date') return this.placeDate(d, fx, fy, W, H);
      return void this.placeSig(d, fx, fy, W, H);
    }
  }

  downSelect(e: PointerEvent, d: Doc, fx: number, fy: number, W: number, H: number) {
    const cur = app.selAnnot?.uid === this.p.uid ? this.p.annots.find((a) => a.id === app.selAnnot!.id) : undefined;
    if (cur && canResize(cur)) {
      const hx = (cur.x + cur.w) * W + 4;
      const hy = (cur.y + cur.h) * H + 4;
      const r = this.wrap.getBoundingClientRect();
      if (Math.abs(e.clientX - r.left - hx) < 9 && Math.abs(e.clientY - r.top - hy) < 9) {
        e.preventDefault();
        return this.drag(e, d, cur, 'resize');
      }
    }
    const target = [...this.p.annots].reverse().find((a) => hit(a, fx, fy, W, H));
    if (!target) {
      if (app.selAnnot) {
        app.selAnnot = null;
        emit('annots');
      }
      return;
    }
    e.preventDefault();
    app.selAnnot = { uid: this.p.uid, id: target.id };
    emit('annots');
    this.drag(e, d, target, 'move');
  }

  drag(e: PointerEvent, d: Doc, a: Annot, mode: 'move' | 'resize') {
    let lx = e.clientX;
    let ly = e.clientY;
    let started = false;
    const sx = e.clientX;
    const sy = e.clientY;
    const mv = (m: PointerEvent) => {
      if (!started) {
        if (Math.hypot(m.clientX - sx, m.clientY - sy) < 3) return;
        started = true;
        document.body.dataset.drag = mode;
        d.undo.push({ pages: clonePages(d.pages), img: d.img ? { ...d.img } : undefined });
        d.redo.length = 0;
      }
      const { W, H } = this.size();
      const r = this.wrap.getBoundingClientRect();
      if (mode === 'move') moveBy(a, (m.clientX - lx) / r.width, (m.clientY - ly) / r.height);
      else resizeTo(a, (m.clientX - r.left) / r.width - a.x, (m.clientY - r.top) / r.height - a.y, W, H);
      lx = m.clientX;
      ly = m.clientY;
      this.drawOv();
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      delete document.body.dataset.drag;
      if (started) {
        d.dirty = true;
        d.exported = false;
        emit('annots');
        emit('dirty');
      }
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  }

  downPen(e: PointerEvent, d: Doc) {
    e.preventDefault();
    const first = this.coords(e);
    const a: Annot = { id: uid('a'), type: 'pen', x: 0, y: 0, w: 0, h: 0, ...this.styleOf('pen'), pts: [[first.fx, first.fy]] };
    this.draft = a;
    const mv = (m: PointerEvent) => {
      const c = this.coords(m);
      const last = a.pts![a.pts!.length - 1];
      if (Math.hypot((c.fx - last[0]) * c.W, (c.fy - last[1]) * c.H) < 1.2) return;
      a.pts!.push([clamp(c.fx, 0, 1), clamp(c.fy, 0, 1)]);
      this.drawOv();
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      this.draft = null;
      Object.assign(a, bboxOfPts(a.pts!));
      edit(d, () => this.p.annots.push(a));
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  }

  /** Drag out a rectangle, ellipse or redaction. Redactions stay armed so several boxes can be drawn in a row. */
  downShape(e: PointerEvent, d: Doc, kind: 'shape' | 'redact' = 'shape') {
    e.preventDefault();
    const s = this.coords(e);
    const a: Annot = { id: uid('a'), type: kind === 'redact' ? 'redact' : app.shape, x: s.fx, y: s.fy, w: 0, h: 0, ...this.styleOf('rect') };
    this.draft = a;
    const mv = (m: PointerEvent) => {
      const c = this.coords(m);
      let w = clamp(c.fx, 0, 1) - s.fx;
      let hh = clamp(c.fy, 0, 1) - s.fy;
      if (m.shiftKey) {
        const px = Math.max(Math.abs(w * c.W), Math.abs(hh * c.H));
        w = (Math.sign(w || 1) * px) / c.W;
        hh = (Math.sign(hh || 1) * px) / c.H;
      }
      a.x = Math.min(s.fx, s.fx + w);
      a.y = Math.min(s.fy, s.fy + hh);
      a.w = Math.abs(w);
      a.h = Math.abs(hh);
      this.drawOv();
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      this.draft = null;
      const { W, H } = this.size();
      if (a.w * W < 6 || a.h * H < 6) return this.drawOv();
      edit(d, () => this.p.annots.push(a));
      if (kind === 'redact') return;
      app.selAnnot = { uid: this.p.uid, id: a.id };
      setTool('select');
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  }

  /** Drag out a line or an arrow. Shift snaps it to a multiple of 45 degrees. */
  downLine(e: PointerEvent, d: Doc) {
    e.preventDefault();
    const s = this.coords(e);
    const a: Annot = { id: uid('a'), type: app.shape === 'arrow' ? 'arrow' : 'line', x: s.fx, y: s.fy, w: 0, h: 0, ...this.styleOf('rect'), pts: [[s.fx, s.fy], [s.fx, s.fy]] };
    this.draft = a;
    const mv = (m: PointerEvent) => {
      const c = this.coords(m);
      let x = clamp(c.fx, 0, 1);
      let y = clamp(c.fy, 0, 1);
      if (m.shiftKey) {
        const dx = (x - s.fx) * c.W;
        const dy = (y - s.fy) * c.H;
        const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
        const len = Math.hypot(dx, dy);
        x = clamp(s.fx + (Math.cos(ang) * len) / c.W, 0, 1);
        y = clamp(s.fy + (Math.sin(ang) * len) / c.H, 0, 1);
      }
      a.pts![1] = [x, y];
      Object.assign(a, bboxOfPts(a.pts!));
      this.drawOv();
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      this.draft = null;
      const { W, H } = this.size();
      if (Math.hypot(a.w * W, a.h * H) < 8) return this.drawOv();
      edit(d, () => this.p.annots.push(a));
      app.selAnnot = { uid: this.p.uid, id: a.id };
      setTool('select');
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  }

  /** Drop a sticky note where the page was clicked, after asking what it says. */
  async placeNote(d: Doc, fx: number, fy: number, W: number, H: number) {
    const text = await askNote('');
    if (text === null) return;
    const w = 0.03;
    const hh = (w * W) / H;
    const a: Annot = { id: uid('a'), type: 'note', x: clamp(fx - w / 2, 0, 1 - w), y: clamp(fy - hh / 2, 0, 1 - hh), w, h: hh, color: '#ffd84a', stroke: 0, size: 0, text };
    edit(d, () => this.p.annots.push(a));
    app.selAnnot = { uid: this.p.uid, id: a.id };
    setTool('select');
  }

  /** Place the armed stamp, centred on the click. */
  placeStamp(d: Doc, fx: number, fy: number, W: number, H: number) {
    const s = app.armedStamp;
    if (!s) return;
    const { w, h, ar } = stampBox(s.label, W, H);
    const a: Annot = { id: uid('a'), type: 'stamp', x: clamp(fx - w / 2, 0, 1 - w), y: clamp(fy - h / 2, 0, 1 - h), w, h, color: s.color, stroke: 0, size: 0, text: s.label, ar };
    edit(d, () => this.p.annots.push(a));
    app.selAnnot = { uid: this.p.uid, id: a.id };
    setTool('select');
  }

  dbl(e: MouseEvent) {
    if (app.tool !== 'select' || (e.target as HTMLElement).closest('.fmtbar,textarea,.ff')) return;
    const { fx, fy, W, H } = this.coords(e);
    const m = [...this.p.annots].reverse().find((a) => (a.type === 'note' || a.type === 'text') && hit(a, fx, fy, W, H));
    if (m) this.editMark(m);
  }

  /** Change a text box's words in place, or a note's in its dialog. */
  editMark(a: Annot) {
    const d0 = app.active;
    if (a.type === 'text') return this.editText(a, a.x, a.y);
    if (a.type !== 'note' || !d0) return;
    void askNote(a.text ?? '').then((t) => {
      if (t === null || t === a.text) return;
      edit(d0, () => ((this.p.annots.find((x) => x.id === a.id) ?? a).text = t));
    });
  }

  /** Bar for the selected text box (not while typing; editText has its own). */
  syncFmt() {
    const d = app.active;
    const a = !editingId && app.selAnnot?.uid === this.p.uid ? this.p.annots.find((x) => x.id === app.selAnnot!.id) : undefined;
    if (!d || !a || a.type !== 'text') {
      if (!editingId) this.dropFmt();
      return;
    }
    if (!this.fmt || this.fmtId !== a.id) {
      this.dropFmt();
      this.fmtId = a.id;
      const { W, H } = this.size();
      void W;
      void H;
      this.fmt = createFmtBar({
        get: () => ({ font: a.font ?? 'sans', bold: !!a.bold, italic: !!a.italic, ul: !!a.ul, align: a.align ?? 'left', size: a.size, color: a.color }),
        pt: dispPts(this.p).w,
        set: (patch) => {
          const live = this.p.annots.find((x) => x.id === a.id) ?? a;
          const { W: w, H: hh } = this.size();
          edit(d, () => {
            Object.assign(live, patch);
            const m = measureText(live.text ?? '', live.size, w, hh, live, live.wrap ? live.w : undefined);
            live.w = m.w;
            live.h = m.h;
          });
          rememberFmt(patch);
        },
      });
      this.wrap.append(this.fmt.el);
    }
    this.fmt.sync();
    this.placeFmt(a);
  }

  dropFmt() {
    this.fmt?.el.remove();
    this.fmt = null;
    this.fmtId = '';
  }

  placeFmt(box: { x: number; y: number; w: number; h: number }, el = this.fmt?.el) {
    if (!el) return;
    const { W, H } = this.size();
    const bw = el.offsetWidth || 430;
    const bh = el.offsetHeight || 40;
    const above = box.y * H - bh - 10;
    el.style.left = `${clamp(box.x * W - 4, 0, Math.max(0, W - bw))}px`;
    el.style.top = `${above >= 0 ? above : (box.y + box.h) * H + 12}px`;
  }

  editText(existing: Annot | null, fx: number, fy: number) {
    const d = app.active!;
    const { W, H } = this.size();
    this.dropFmt();
    const base = existing ?? { ...this.styleOf('text') };
    const f: FmtState = existing
      ? { font: existing.font ?? 'sans', bold: !!existing.bold, italic: !!existing.italic, ul: !!existing.ul, align: existing.align ?? 'left', size: existing.size, color: existing.color }
      : { ...app.txt, color: app.color };
    editingId = existing?.id ?? null;
    this.drawOv();
    const ta = h('textarea', { class: 'texted', rows: 1, 'aria-label': 'Text', spellcheck: 'true' }) as HTMLTextAreaElement;
    ta.value = existing?.text ?? '';
    const restyle = () => {
      const px = f.size * W;
      Object.assign(ta.style, {
        left: `${fx * W}px`,
        top: `${fy * H}px`,
        fontSize: `${px}px`,
        fontFamily: FONTS[f.font].css,
        fontWeight: f.bold ? '700' : '400',
        fontStyle: f.italic ? 'italic' : 'normal',
        textDecoration: f.ul ? 'underline' : 'none',
        textAlign: f.align,
        color: f.color,
        minWidth: `${px * 4}px`,
      });
      fit();
      this.placeFmt({ x: fx, y: fy, w: 0, h: ta.offsetHeight / H }, bar.el);
    };
    const fit = () => {
      const px = f.size * W;
      ta.style.height = 'auto';
      if (existing?.wrap) {
        // Fixed-width box: wrap inside it and grow downward.
        Object.assign(ta.style, { whiteSpace: 'pre-wrap', overflowWrap: 'break-word', width: `${existing.w * W}px`, minWidth: '0' });
        ta.style.height = `${ta.scrollHeight}px`;
        return;
      }
      ta.style.height = `${ta.scrollHeight}px`;
      ta.style.width = `${Math.max(px * 4, ta.scrollWidth)}px`;
    };
    const bar = createFmtBar({
      get: () => f,
      pt: dispPts(this.p).w,
      set: (patch) => {
        Object.assign(f, patch);
        rememberFmt(patch);
        restyle();
      },
      refocus: () => ta.focus(),
    });
    let done = false;
    const finish = (commit: boolean) => {
      if (done) return;
      done = true;
      ta.remove();
      bar.el.remove();
      editingId = null;
      const text = ta.value.replace(/\s+$/, '');
      const fm = { font: f.font, bold: f.bold, italic: f.italic, ul: f.ul, align: f.align, color: f.color, size: f.size };
      if (commit && text) {
        const m = measureText(text, f.size, W, H, fm, existing?.wrap ? existing.w : undefined);
        if (existing) edit(d, () => Object.assign(existing, fm, { text, w: m.w, h: m.h }));
        else {
          const a: Annot = { id: uid('a'), type: 'text', x: fx, y: fy, w: m.w, h: m.h, stroke: base.stroke, text, ...fm };
          edit(d, () => this.p.annots.push(a));
          app.selAnnot = { uid: this.p.uid, id: a.id };
        }
      } else if (commit && existing && !text) {
        edit(d, () => (this.p.annots = this.p.annots.filter((a) => a !== existing)));
      }
      if (!existing) setTool('select');
      this.drawOv();
    };
    ta.addEventListener('input', fit);
    ta.addEventListener('blur', (ev) => {
      // Moving into the format bar (font list, size box) must not end the edit.
      const to = ev.relatedTarget as HTMLElement | null;
      if (bar.el.contains(to) || to?.closest?.('.colorpop')) return;
      finish(true);
    });
    ta.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      const mod = ev.ctrlKey || ev.metaKey;
      const k = ev.key.toLowerCase();
      if (ev.key === 'Escape') finish(false);
      else if (ev.key === 'Enter' && mod) finish(true);
      else if (mod && (k === 'b' || k === 'i' || k === 'u')) {
        ev.preventDefault();
        bar.toggle(k === 'b' ? 'bold' : k === 'i' ? 'italic' : 'ul')();
      }
    });
    this.wrap.append(ta, bar.el);
    restyle();
    setTimeout(() => ta.focus(), 0);
  }

  /** Write today's date as a text box, in the page's usual text style, centred on the click. */
  placeDate(d: Doc, fx: number, fy: number, W: number, H: number) {
    const text = dateText();
    const f = app.txt;
    const m = measureText(text, f.size, W, H, f);
    const a: Annot = { id: uid('a'), type: 'text', x: clamp(fx - m.w / 2, 0, 1 - m.w), y: clamp(fy - m.h / 2, 0, 1 - m.h), w: m.w, h: m.h, ...this.styleOf('text'), color: '#14213d', text, font: f.font, bold: f.bold, italic: f.italic, ul: f.ul, align: f.align };
    edit(d, () => this.p.annots.push(a));
    app.selAnnot = { uid: this.p.uid, id: a.id };
    setTool('select');
  }

  async placeSig(d: Doc, fx: number, fy: number, W: number, H: number) {
    const src = app.armedSig;
    if (!src) return;
    const im = new Image();
    im.src = src;
    await im.decode();
    getImg(src);
    const ar = im.naturalHeight / im.naturalWidth;
    const w = app.armedKind === 'initials' ? 0.09 : 0.26;
    const hh = (w * W * ar) / H;
    const a: Annot = {
      id: uid('a'), type: 'sig', x: clamp(fx - w / 2, 0, 1 - w), y: clamp(fy - hh / 2, 0, 1 - hh), w, h: hh,
      color: '#14213d', stroke: 0, size: 0, img: src, ar,
    };
    edit(d, () => this.p.annots.push(a));
    app.selAnnot = { uid: this.p.uid, id: a.id };
    setTool('select');
  }
}

/** Keep other widgets of the same field in step with an edit. */
function syncForm(key: string, except: PageView) {
  views.forEach((v) => {
    if (v !== except) v.syncField(key);
  });
}

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#17806e';
}

export function computeScale() {
  const d = app.active;
  if (!d) return;
  if (d.fit) {
    const maxW = Math.max(...d.pages.map((p) => dispPts(p).w));
    let s = (stageEl.clientWidth - 2 * 28) / maxW;
    if (d.mode === 'single') {
      const cur = d.pages[d.cur] ?? d.pages[0];
      s = Math.min(s, (stageEl.clientHeight - 2 * 20) / dispPts(cur).h);
    }
    // Fit never blows a page up past 100%, so a wide window doesn't make the text huge.
    app.scale = clamp(s, 0.2, 1 * CSS_PER_PT);
    d.zoom = app.scale / CSS_PER_PT;
  } else {
    app.scale = clamp(d.zoom, 0.1, 6) * CSS_PER_PT;
  }
}

export function setZoom(z: number | 'fit') {
  const d = app.active;
  if (!d) return;
  const anchor = currentAnchor();
  if (z === 'fit') d.fit = true;
  else {
    d.fit = false;
    d.zoom = clamp(z, 0.1, 6);
  }
  relayout();
  restoreAnchor(anchor);
  emit('view');
}

export const zoomBy = (f: number) => app.active && setZoom((app.active.zoom || 1) * f);

function currentAnchor() {
  const d = app.active;
  const v = d && views.get(d.pages[d.cur]?.uid);
  if (!v) return null;
  return { v, off: (stageEl.scrollTop - v.slot.offsetTop) / Math.max(1, v.slot.offsetHeight) };
}
function restoreAnchor(a: ReturnType<typeof currentAnchor>) {
  if (a) stageEl.scrollTop = a.v.slot.offsetTop + a.off * a.v.slot.offsetHeight;
}

function relayout() {
  computeScale();
  const d = app.active;
  if (!d) return;
  d.pages.forEach((p, i) => {
    const v = views.get(p.uid);
    if (!v) return;
    v.p = p;
    v.slot.hidden = d.mode === 'single' && i !== d.cur;
    v.layout();
  });
}

export function rebuild() {
  const d = app.active;
  const keep = stageEl.scrollTop;
  if (!d) {
    views.forEach((v) => {
      io.unobserve(v.slot);
      v.slot.remove();
    });
    views.clear();
    return;
  }
  pagesEl.dataset.kind = d.kind;
  const live = new Set(d.pages.map((p) => p.uid));
  for (const [id, v] of views)
    if (!live.has(id)) {
      io.unobserve(v.slot);
      v.slot.remove();
      views.delete(id);
    }
  // A different document has entirely different pages; reset.
  for (const p of d.pages) {
    let v = views.get(p.uid);
    if (!v) {
      v = new PageView(p);
      views.set(p.uid, v);
    }
    v.p = p;
    pagesEl.append(v.slot);
  }
  d.cur = clamp(d.cur, 0, d.pages.length - 1);
  relayout();
  stageEl.scrollTop = keep;
  emit('view');
}

export function refresh() {
  relayout();
}

export function resetStage() {
  views.forEach((v) => {
    io.unobserve(v.slot);
    v.slot.remove();
  });
  views.clear();
  stageEl.scrollTop = 0;
}

export function goPage(i: number, smooth = true) {
  const d = app.active;
  if (!d) return;
  i = clamp(i, 0, d.pages.length - 1);
  if (d.mode === 'single') {
    d.cur = i;
    relayout();
    stageEl.scrollTop = 0;
  } else {
    const v = views.get(d.pages[i].uid);
    if (v) stageEl.scrollTo({ top: v.slot.offsetTop - 20, behavior: smooth ? 'smooth' : 'auto' });
    d.cur = i;
  }
  emit('view');
}

export function goUid(u: string) {
  const d = app.active;
  const i = d?.pages.findIndex((p) => p.uid === u) ?? -1;
  if (i >= 0) goPage(i);
}

export function redrawOverlays() {
  views.forEach((v) => v.drawOv());
}

/** Recognised text changed (or was undone): rebuild those spans on every page that is drawn. */
export function refreshOcr() {
  views.forEach((v) => {
    v.ocrSpans();
    v.marks(false);
  });
  paintMatches();
}

export function redrawMarks() {
  views.forEach((v) => v.marks(false));
  paintMatches();
}

/** Show every match of the search word, with the current one stronger (CSS Custom Highlight API: no DOM changes). */
function paintMatches() {
  const hl = (CSS as any).highlights;
  if (!hl) return;
  const cur = locate(app.search.hits, app.search.i);
  const all: Range[] = [];
  const now: Range[] = [];
  views.forEach((v) => {
    all.push(...v.ranges);
    if (cur && v.p.uid === cur.uid && v.ranges[cur.k]) now.push(v.ranges[cur.k]);
  });
  const mk = (rs: Range[], priority: number) => Object.assign(new (window as any).Highlight(...rs), { priority });
  hl.set('inkly-match', mk(all, 0));
  hl.set('inkly-cur', mk(now, 1));
}

let revealPending = false;
/** Scroll the current search match to the middle of the stage; waits for the page to render if it has to. */
export function revealSearch(fresh = true) {
  const cur = locate(app.search.hits, app.search.i);
  if (!cur) return;
  if (fresh) revealPending = true;
  const r = views.get(cur.uid)?.ranges[cur.k];
  if (!r) {
    if (fresh) goUid(cur.uid);
    return;
  }
  revealPending = false;
  const a = r.getBoundingClientRect();
  const s = stageEl.getBoundingClientRect();
  if (!a.width && !a.height) return;
  stageEl.scrollBy({ top: a.top - s.top - s.height / 2, left: a.left - s.left - s.width / 2, behavior: 'auto' });
}

function onScroll() {
  const d = app.active;
  if (!d || d.mode === 'single') return;
  const probe = stageEl.scrollTop + stageEl.clientHeight * 0.3;
  let best = d.cur;
  d.pages.forEach((p, i) => {
    const v = views.get(p.uid);
    if (v && v.slot.offsetTop <= probe) best = i;
  });
  if (best !== d.cur) {
    d.cur = best;
    emit('view');
  }
}

/** What a right-click landed on: the page, the mark under the pointer (if any) and where on the page it was. */
export function pageHit(e: { clientX: number; clientY: number; target: EventTarget | null }) {
  for (const v of views.values()) {
    if (!v.wrap.contains(e.target as Node)) continue;
    const c = v.coords(e);
    const a = [...v.p.annots].reverse().find((x) => hit(x, c.fx, c.fy, c.W, c.H)) ?? null;
    return { view: v, page: v.p, mark: a, at: c };
  }
  return null;
}

/** Highlight / underline / strike through the current text selection, for the tool named or the active one. */
export function selectionToMarks(kind?: 'highlight' | 'underline' | 'strike') {
  const d = app.active;
  const tool = kind ?? app.tool;
  if (!d || (tool !== 'highlight' && tool !== 'underline' && tool !== 'strike')) return;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return;
  const rects = Array.from(sel.getRangeAt(0).getClientRects()).filter((r) => r.width > 1 && r.height > 1);
  const type = tool === 'highlight' ? 'hl' : tool === 'strike' ? 'st' : 'ul';
  const adds: { p: PageRef; a: Annot }[] = [];
  for (const v of views.values()) {
    const wr = v.wrap.getBoundingClientRect();
    const mine: [number, number, number, number][] = [];
    for (const r of rects) {
      const ix = Math.max(wr.left, r.left);
      const iy = Math.max(wr.top, r.top);
      const ax = Math.min(wr.right, r.right);
      const ay = Math.min(wr.bottom, r.bottom);
      if (ax - ix < 1 || ay - iy < 1) continue;
      if ((ax - ix) * (ay - iy) < 0.6 * r.width * r.height) continue;
      mine.push([(ix - wr.left) / wr.width, (iy - wr.top) / wr.height, (ax - ix) / wr.width, (ay - iy) / wr.height]);
    }
    if (mine.length) adds.push({ p: v.p, a: { id: uid('a'), type, ...bboxOfRects(mine), ...v.styleOf(type), rects: mine } });
  }
  if (adds.length) {
    sel.removeAllRanges();
    edit(d, () => adds.forEach(({ p, a }) => p.annots.push(a)));
  }
}

/* ---------- Crop mode (images) ---------- */
let cropEl: HTMLElement | null = null;
export function inCrop() {
  return !!cropEl;
}
export function cancelCrop() {
  cropEl?.remove();
  cropEl = null;
  emit('img');
}
export function startCrop() {
  const d = app.active;
  const v = d && views.get(d.pages[0].uid);
  if (!d || !v || cropEl) return;
  const c = { x: 0.06, y: 0.06, w: 0.88, h: 0.88 };
  const box = h('div', { class: 'crop' });
  const shade = h('div', { class: 'crop-box', tabindex: 0, 'aria-label': 'Crop area' });
  const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((k) => h('i', { class: `hd ${k}`, dataset: { k } }));
  shade.append(...handles);
  const bar = h(
    'div',
    { class: 'crop-bar' },
    h('button', { class: 'btn', type: 'button', onclick: () => cancelCrop() }, 'Cancel'),
    h(
      'button',
      {
        class: 'btn pri',
        type: 'button',
        onclick: async () => {
          edit(d, () => {});
          await bakeCrop(d, c);
          cancelCrop();
          d.exported = false;
          emit('pages');
          emit('img');
        },
      },
      'Crop',
    ),
  );
  box.append(shade, bar);
  const paint = () => {
    Object.assign(shade.style, { left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, height: `${c.h * 100}%` });
  };
  paint();
  shade.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const k = (e.target as HTMLElement).dataset.k ?? 'move';
    const r = v.wrap.getBoundingClientRect();
    const start = { ...c };
    const sx = e.clientX;
    const sy = e.clientY;
    const mv = (m: PointerEvent) => {
      const dx = (m.clientX - sx) / r.width;
      const dy = (m.clientY - sy) / r.height;
      let { x, y, w, h: hh } = start;
      if (k === 'move') {
        x = clamp(x + dx, 0, 1 - w);
        y = clamp(y + dy, 0, 1 - hh);
      } else {
        if (k.includes('w')) {
          const nx = clamp(x + dx, 0, x + w - 0.05);
          w += x - nx;
          x = nx;
        }
        if (k.includes('e')) w = clamp(w + dx, 0.05, 1 - x);
        if (k.includes('n')) {
          const ny = clamp(y + dy, 0, y + hh - 0.05);
          hh += y - ny;
          y = ny;
        }
        if (k.includes('s')) hh = clamp(hh + dy, 0.05, 1 - y);
      }
      Object.assign(c, { x, y, w, h: hh });
      paint();
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  });
  v.wrap.append(box);
  cropEl = box;
  shade.focus();
  emit('img');
}

export function initStage() {
  stageEl = $('#stage');
  pagesEl = $('#pages');
  io = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        const v = views.get((en.target as HTMLElement).dataset.uid!);
        if (!v) continue;
        v.visible = en.isIntersecting;
        clearTimeout(v.freeTimer);
        if (en.isIntersecting) {
          void v.renderBase();
          void v.buildForms();
        }
        else v.freeTimer = window.setTimeout(() => !v.visible && v.free(), 2500);
      }
    },
    { root: stageEl, rootMargin: '900px 0px' },
  );
  stageEl.addEventListener('scroll', () => requestAnimationFrame(onScroll), { passive: true });
  new ResizeObserver(() => {
    if (app.active?.fit) {
      const a = currentAnchor();
      relayout();
      restoreAnchor(a);
      emit('view');
    }
  }).observe(stageEl);
  stageEl.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1);
    },
    { passive: false },
  );
  document.addEventListener('pointerup', () => setTimeout(selectionToMarks, 0));
  setImgReadyHandler(redrawOverlays);
  on('annots', redrawOverlays);
  on('tool', () => (pagesEl.dataset.tool = app.tool));
  on('search', redrawMarks);
  pagesEl.dataset.tool = app.tool;
}
