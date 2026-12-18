// Signatures: draw one, or turn a photo of one into transparent ink, and the Sign menu that lists the saved ones.
import { app, loadSigs, saveSigs, setTool } from '../store';
import { dialog, h, toast } from '../util';
import { ic } from '../icons';
import { popover } from './popover';

/** Arm a signature so the next click on a page places it. */
function armSignature(sig: string) {
  setTool('sign');
  app.armedSig = sig; // setTool clears the armed signature when the tool changes, so set it after
  toast('Click on the page where it should go.');
}

/** Run a way of getting a new signature, keep it in the saved list and arm it. */
async function addSignature(get: () => Promise<string | null>) {
  const s = await get();
  if (!s) return;
  saveSigs([s, ...loadSigs()]);
  armSignature(s);
}

export function signMenu(anchor: HTMLElement) {
  popover(anchor, (close) => {
    const sigs = loadSigs();
    const wrap = h('div', { class: 'menu sigmenu' });
    const item = (icon: string, label: string, get: () => Promise<string | null>) =>
      h('button', { type: 'button', role: 'menuitem', onclick: () => (close(), void addSignature(get)) }, h('span', { class: 'mi', html: ic(icon, 16) }), h('span', { class: 'ml' }, label));
    if (sigs.length) {
      wrap.append(h('p', { class: 'mh' }, 'Saved signatures'));
      sigs.forEach((s, i) =>
        wrap.append(
          h(
            'div',
            { class: 'sigrow' },
            h('button', { class: 'sigpick', type: 'button', title: 'Place this signature', onclick: () => (close(), armSignature(s)) }, h('img', { src: s, alt: `Signature ${i + 1}` })),
            h('button', { class: 'ib sm', type: 'button', 'aria-label': `Delete signature ${i + 1}`, html: ic('trash', 14), onclick: () => (saveSigs(sigs.filter((_, j) => j !== i)), close(), signMenu(anchor)) }),
          ),
        ),
      );
      wrap.append(h('hr'));
    }
    wrap.append(item('image', 'Use a photo of your signature…', signatureFromPhoto), item('plus', 'Create a signature…', signaturePad));
    return wrap;
  });
}

async function signaturePad(): Promise<string | null> {
  const cv = h('canvas', { class: 'sigpad', width: 1040, height: 340, 'aria-label': 'Draw your signature here' }) as HTMLCanvasElement;
  const ctx = cv.getContext('2d')!;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#14213d';
  let drawing = false;
  let any = false;
  let last: [number, number] | null = null;
  const pt = (e: PointerEvent): [number, number] => {
    const r = cv.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * cv.width, ((e.clientY - r.top) / r.height) * cv.height];
  };
  cv.addEventListener('pointerdown', (e) => {
    drawing = true;
    any = true;
    cv.setPointerCapture(e.pointerId);
    last = pt(e);
    ctx.beginPath();
    ctx.arc(last[0], last[1], 2.5, 0, 7);
    ctx.fillStyle = '#14213d';
    ctx.fill();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drawing || !last) return;
    const p = pt(e);
    ctx.beginPath();
    ctx.moveTo(last[0], last[1]);
    ctx.lineTo(p[0], p[1]);
    ctx.stroke();
    last = p;
  });
  const end = () => (drawing = false);
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  const clear = h('button', { class: 'btn', type: 'button', onclick: () => (ctx.clearRect(0, 0, cv.width, cv.height), (any = false)) }, 'Clear');
  const body = h('div', { class: 'padwrap' }, h('p', {}, 'Draw with a mouse, trackpad, pen or finger.'), h('div', { class: 'padbox' }, cv, h('span', { class: 'padline', 'aria-hidden': 'true' })), clear);
  const r = await dialog('Create a signature', body, [
    { label: 'Cancel', value: 'cancel' },
    { label: 'Use signature', value: 'ok', primary: true },
  ]);
  if (r !== 'ok' || !any) return null;
  return trimToInk(cv);
}

/** Crop a transparent canvas to its visible ink and return it as a PNG data URL. */
function trimToInk(cv: HTMLCanvasElement, pad = 8): string | null {
  const data = cv.getContext('2d')!.getImageData(0, 0, cv.width, cv.height).data;
  let x1 = cv.width, y1 = cv.height, x2 = -1, y2 = -1;
  for (let y = 0; y < cv.height; y++)
    for (let x = 0; x < cv.width; x++)
      if (data[(y * cv.width + x) * 4 + 3] > 8) {
        x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y);
      }
  if (x2 < 0) return null;
  x1 = Math.max(0, x1 - pad); y1 = Math.max(0, y1 - pad); x2 = Math.min(cv.width, x2 + pad); y2 = Math.min(cv.height, y2 + pad);
  const out = document.createElement('canvas');
  out.width = x2 - x1;
  out.height = y2 - y1;
  out.getContext('2d')!.drawImage(cv, x1, y1, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

function pickImage(): Promise<File | null> {
  return new Promise((res) => {
    const inp = h('input', { type: 'file', accept: 'image/*' }) as HTMLInputElement;
    inp.addEventListener('change', () => res(inp.files?.[0] ?? null));
    inp.addEventListener('cancel', () => res(null));
    inp.click();
  });
}

/** Turn a photo of a signature on paper into a transparent signature. */
async function signatureFromPhoto(): Promise<string | null> {
  const file = await pickImage();
  if (!file) return null;
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    toast('That image couldn’t be read.', 'error');
    return null;
  }
  const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k));
  const hh = Math.max(1, Math.round(bmp.height * k));
  const src = document.createElement('canvas');
  src.width = w;
  src.height = hh;
  const sctx = src.getContext('2d', { willReadFrequently: true })!;
  // Transparent PNGs (from signature makers) would read as solid black; lay them on white paper first.
  sctx.fillStyle = '#fff';
  sctx.fillRect(0, 0, w, hh);
  sctx.drawImage(bmp, 0, 0, w, hh);
  const px = sctx.getImageData(0, 0, w, hh).data;
  // Estimate the paper's brightness by heavy blur, so uneven phone-photo lighting doesn't matter.
  const bg = document.createElement('canvas');
  bg.width = w;
  bg.height = hh;
  const bctx = bg.getContext('2d', { willReadFrequently: true })!;
  bctx.filter = `blur(${Math.round(Math.max(w, hh) / 18)}px)`;
  bctx.drawImage(src, 0, 0);
  const bpx = bctx.getImageData(0, 0, w, hh).data;
  const lum = (d: Uint8ClampedArray, i: number) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

  const out = document.createElement('canvas');
  out.width = w;
  out.height = hh;
  const octx = out.getContext('2d')!;
  const render = (thr: number) => {
    const img = octx.createImageData(w, hh);
    for (let i = 0; i < px.length; i += 4) {
      const rel = lum(px, i) / Math.max(40, lum(bpx, i));
      const a = Math.max(0, Math.min(1, (thr - rel) / 0.14));
      img.data[i] = 0x14;
      img.data[i + 1] = 0x21;
      img.data[i + 2] = 0x3d;
      img.data[i + 3] = Math.round(a * 255);
    }
    octx.putImageData(img, 0, 0);
  };
  const slider = h('input', { type: 'range', min: 50, max: 95, value: 80, 'aria-label': 'Ink sensitivity' }) as HTMLInputElement;
  const prev = h('canvas', { class: 'photoprev', width: w, height: hh, 'aria-label': 'Signature preview' }) as HTMLCanvasElement;
  const paint = () => {
    render(Number(slider.value) / 100);
    const c = prev.getContext('2d')!;
    c.clearRect(0, 0, w, hh);
    c.drawImage(out, 0, 0);
  };
  slider.addEventListener('input', paint);
  paint();
  const body = h(
    'div',
    { class: 'padwrap' },
    h('p', {}, 'Sign on plain white paper in good light and photograph it straight on. Adjust until the ink is clean.'),
    h('div', { class: 'padbox photobox' }, prev),
    h('label', { class: 'fld' }, h('span', { class: 'lab' }, 'Ink sensitivity'), slider),
  );
  const r = await dialog('Signature from a photo', body, [
    { label: 'Cancel', value: 'cancel' },
    { label: 'Use signature', value: 'ok', primary: true },
  ]);
  if (r !== 'ok') return null;
  render(Number(slider.value) / 100);
  const data = trimToInk(out);
  if (!data) toast('No ink was found. Try raising the sensitivity.', 'error');
  return data;
}
