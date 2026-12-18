// Crash recovery. While a document has unsaved edits it is written to the app's local storage (IndexedDB) a few
// seconds after each change, in the same form as a saved file, so marks stay editable. If Inkly dies (crash, power
// cut, killed process) the next launch offers to bring those documents back. Nothing leaves this PC.
//
// Each window holds a Web Lock for as long as it lives. A snapshot whose window no longer holds its lock belongs to a
// window that is gone, so other open windows never mistake a live window's work for a crashed one's.
import { app, emit, on } from '../store';
import type { Doc } from '../types';
import { dialog, h, plural, uid } from '../util';
import { serializeDoc } from '../serialize';
import { liveSessions, lockName, orphanSnapshots } from '../recoveryrules';

interface Snapshot {
  id: string; // the document's id
  sid: string; // the window that wrote it
  name: string;
  bytes: Uint8Array;
  at: number;
}

const DB = 'inkly-recovery';
const STORE = 'snapshots';
const SAVE_AFTER_MS = 8000;
const sid = uid('w');

/* ---------- storage ---------- */
let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const store = (await db()).transaction(STORE, mode).objectStore(STORE);
  return new Promise((res, rej) => {
    const r = run(store);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const putSnap = (s: Snapshot) => tx('readwrite', (st) => st.put(s));
const delSnap = (id: string) => tx('readwrite', (st) => st.delete(id));
const allSnaps = () => tx<Snapshot[]>('readonly', (st) => st.getAll());

/* ---------- writing snapshots ---------- */
const saved = new Set<string>(); // ids this window has a snapshot for
const changed = new Set<string>(); // ids edited since their snapshot was written
let timer = 0;

async function writeSnapshots() {
  timer = 0;
  for (const d of [...app.docs]) {
    if (!d.dirty || !changed.has(d.id)) continue;
    changed.delete(d.id);
    try {
      const { bytes, name } = await serializeDoc(d);
      await putSnap({ id: d.id, sid, name, bytes, at: Date.now() });
      saved.add(d.id);
    } catch (e) {
      console.warn('Couldn’t write a recovery copy', e); // recovery is a safety net; never interrupt the user
    }
  }
}

/** Remove the snapshots of documents that are saved or closed. */
function pruneSnapshots() {
  const keep = new Set(app.docs.filter((d) => d.dirty).map((d) => d.id));
  for (const id of [...saved]) {
    if (keep.has(id)) continue;
    saved.delete(id);
    changed.delete(id);
    void delSnap(id).catch(() => {});
  }
}

/** The user chose to throw this window's unsaved work away (Quit anyway): forget it too. */
export function discardRecovery() {
  clearTimeout(timer);
  for (const id of saved) void delSnap(id).catch(() => {});
  saved.clear();
}

/* ---------- restoring ---------- */
async function held(): Promise<string[] | null> {
  if (!navigator.locks?.query) return null;
  return ((await navigator.locks.query()).held ?? []).map((l) => l.name ?? '');
}

/** Offer to bring back documents from a window that died. `open` opens files and returns the documents it made. */
export async function offerRecovery(open: (files: File[]) => Promise<Doc[]>) {
  try {
    if (!navigator.locks) return;
    if (!(await held())) return;
    // Only one window asks at a time, so two windows starting together don't both restore the same files.
    await navigator.locks.request('inkly-recovery-offer', { ifAvailable: true }, async (lock) => {
      if (!lock) return;
      const orphans = orphanSnapshots(await allSnaps(), liveSessions((await held()) ?? []));
      if (!orphans.length) return;
      const list = h('ul', { class: 'recover-list' }, ...orphans.map((s) => h('li', {}, h('b', {}, s.name), ` · ${new Date(s.at).toLocaleString()}`)));
      const body = h('div', {}, h('p', {}, `Inkly closed unexpectedly with ${plural(orphans.length, 'file')} that hadn’t been saved. Restore ${orphans.length === 1 ? 'it' : 'them'}? Your marks and page changes will be back and still editable.`), list);
      const r = await dialog('Restore unsaved work?', body, [
        { label: 'Discard', value: 'discard', danger: true },
        { label: 'Restore', value: 'restore', primary: true },
      ]);
      if (r !== 'restore' && r !== 'discard') return; // dismissed with Esc: ask again next time
      if (r === 'restore') {
        const files = orphans.map((s) => new File([s.bytes as BlobPart], s.name, { type: s.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png' }));
        const opened = await open(files);
        for (const d of opened) {
          d.dirty = true; // they still hold edits that were never exported
          changed.add(d.id);
        }
        if (opened.length) emit('dirty');
        schedule();
      }
      // Restored or discarded, those copies have done their job (restored files are snapshotted again as this window's own).
      await Promise.all(orphans.map((s) => delSnap(s.id).catch(() => {})));
    });
  } catch (e) {
    console.warn('Recovery check failed', e);
  }
}

/* ---------- wiring ---------- */
function schedule() {
  if (!timer) timer = window.setTimeout(() => void writeSnapshots(), SAVE_AFTER_MS);
}

export function initRecovery() {
  if (typeof indexedDB === 'undefined') return;
  // Hold this window's lock for its whole life; the browser releases it if the window dies.
  void navigator.locks?.request(lockName(sid), () => new Promise<never>(() => {}));
  const touch = () => {
    if (app.active?.dirty) changed.add(app.active.id);
    pruneSnapshots();
    if (changed.size) schedule();
  };
  for (const e of ['pages', 'annots', 'dirty', 'img'] as const) on(e, touch);
  on('docs', pruneSnapshots);
}
