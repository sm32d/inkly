// Keeps the fixed chrome (toolbar buttons, status bar, window title) in step with the active document.
import { app } from '../store';
import { $ } from '../util';
import { outputSize } from '../imgdoc';

export function syncChrome() {
  const d = app.active;
  const has = !!d;
  $('#empty').hidden = has;
  $('#pages').hidden = !has;
  for (const id of ['btn-zoom-out', 'btn-zoom-in', 'btn-zoom', 'btn-rotl', 'btn-rotr', 'btn-markup', 'btn-sign-quick', 'btn-export', 'search'])
    ($(`#${id}`) as HTMLButtonElement).disabled = !has;
  $('#btn-undo').toggleAttribute('disabled', !d?.undo.length);
  $('#btn-redo').toggleAttribute('disabled', !d?.redo.length);
  $('#shell').classList.toggle('no-doc', !has);
  const sideless = !has;
  $('#side').hidden = sideless;
  if (!has) {
    $('#tools').hidden = true;
    $('#st-page').textContent = '';
    $('#st-zoom').textContent = '';
    $('#st-state').textContent = '';
    document.title = 'Inkly';
    return;
  }
  document.title = `${d.dirty ? '• ' : ''}${d.name} · Inkly`;
  const signed = d.pages.some((p) => p.annots.some((a) => a.type === 'sig'));
  $('#btn-export').firstElementChild!.textContent = signed ? 'Export signed copy' : 'Export';
  $('#zoom-val').textContent = `${Math.round(d.zoom * 100)}%`;
  $('#st-zoom').textContent = `${Math.round(d.zoom * 100)}%`;
  $('#st-page').textContent = d.kind === 'pdf' ? `Page ${d.cur + 1} of ${d.pages.length}` : `${outputSize(d).nw} × ${outputSize(d).nh} px`;
  $('#st-state').textContent = d.dirty ? 'Edited · not exported yet' : d.exported ? 'Exported' : 'No changes';
  $('#btn-rotl').setAttribute('title', d.kind === 'pdf' ? 'Rotate selected pages left' : 'Rotate left');
  $('#btn-rotr').setAttribute('title', d.kind === 'pdf' ? 'Rotate selected pages right' : 'Rotate right');
  $('#btn-share').hidden = !(typeof navigator.canShare === 'function' && typeof navigator.share === 'function');
  const sideBtn = $('#btn-sidebar');
  sideBtn.setAttribute('aria-pressed', String(!$('#shell').classList.contains('no-side')));
}
