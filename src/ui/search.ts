// Find in document: the search box, the match counter and stepping through matches.
import { app, emit, on } from '../store';
import { $ } from '../util';
import { searchDoc } from '../pdfdoc';
import { revealSearch } from '../view';

const searchEl = () => $<HTMLInputElement>('#search');

export async function runSearch() {
  const d = app.active;
  const q = searchEl().value.trim();
  if (!d || d.kind !== 'pdf') return;
  const { hits, total } = await searchDoc(d, q);
  app.search = { q, hits, i: hits.length ? 0 : -1, total };
  updateSearchUi();
  emit('search');
  revealSearch();
}

/** Move to the next or previous occurrence of the word, wrapping around, across pages. */
export function stepSearch(dir: 1 | -1) {
  const s = app.search;
  if (!s.total) return;
  s.i = (s.i + dir + s.total) % s.total;
  updateSearchUi();
  emit('search');
  revealSearch();
}

/** Put the cursor in the search box (Ctrl+F, Edit → Find). */
export function focusSearch() {
  searchEl().focus();
  searchEl().select();
}

function updateSearchUi() {
  const s = app.search;
  const some = s.total > 0;
  $('#search-prev').hidden = $('#search-next').hidden = !some;
  $('#search-count').textContent = !s.q ? '' : some ? `${s.i + 1} of ${s.total}` : 'No matches';
}

export function initSearch() {
  const el = searchEl();
  let timer = 0;
  el.addEventListener('input', () => {
    clearTimeout(timer);
    timer = window.setTimeout(runSearch, 220);
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      stepSearch(e.shiftKey ? -1 : 1);
    } else if (e.key === 'Escape') {
      el.value = '';
      void runSearch();
      $('#stage').focus();
    }
  });
  $('#ic-search').addEventListener('click', focusSearch);
  $('#search-prev').addEventListener('click', () => stepSearch(-1));
  $('#search-next').addEventListener('click', () => stepSearch(1));
  on('active', () => {
    el.value = '';
    updateSearchUi();
  });
}
