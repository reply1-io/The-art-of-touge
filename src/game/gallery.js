// The photo gallery: the shots you take in photo mode, kept on this device (in IndexedDB, as
// pictures), newest first, until you delete them.
const DB = 'touge-photos';
const STORE = 'photos';
const MAX = 80;

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(db, mode, run) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const out = run(t.objectStore(STORE));
    t.oncomplete = () => resolve(out?.result ?? out);
    t.onerror = () => reject(t.error);
  });
}

export const gallery = {
  // Keep a shot (a PNG blob).
  async add(blob) {
    const db = await open();
    const id = Date.now();
    await tx(db, 'readwrite', (s) => s.put({ id, blob }));
    // Only the newest MAX are kept.
    const all = await this.list(db);
    if (all.length > MAX) await tx(db, 'readwrite', (s) => all.slice(MAX).forEach((p) => s.delete(p.id)));
    return id;
  },
  // Every shot, newest first: [{ id, blob }].
  async list(db) {
    db ??= await open();
    const req = await tx(db, 'readonly', (s) => s.getAll());
    return (req || []).sort((a, b) => b.id - a.id);
  },
  async remove(id) {
    const db = await open();
    await tx(db, 'readwrite', (s) => s.delete(id));
  },
};
