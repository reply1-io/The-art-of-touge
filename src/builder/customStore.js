// Cars you build in the Car Builder, kept in this browser. No three.js here, so the car list
// (config.js) can read them.
//
// A design: { id: 'custom-…', name, base: 'e30' | 'rx7' (how it drives, and its wheels),
//   paint: '#rrggbb', parts: [part] }
// A part: { type: 'box' | 'wedge' | 'taper' | 'cyl' | 'ball',
//   p: [x, y, z] metres (x left, y up from the ground, z forward), s: [width, height, length],
//   r: [pitch, yaw, roll] degrees, mat: 'paint' | 'trim' | 'black' | 'chrome' | 'glass' | 'head' |
//   'tail' | 'color', color: '#rrggbb' (for 'color'), mirror: true (a copy on the other side),
//   k: [xy, xz, yz] slant (only on tilted shapes stretched as part of a group),
//   t: 0..1 (taper: how narrow the top is) }

export const STORE_KEY = 'touge.customCars.v1';
const DRAFT_KEY = 'touge.builderDraft.v1';

// Where the cars live. Browser "localStorage" only holds about 5 MB, and a car with sculpted
// shapes can be 1 MB on its own, so cars (and the builder's draft) are kept in IndexedDB, which
// holds hundreds of MB. initStore() loads them once when a page opens; after that everything
// reads from memory and every save writes through to IndexedDB. (Old saves in localStorage are
// moved over the first time, then cleared out to free the space.)
let cache = null; // the cars, once loaded
let draft = null; // the builder's last unsaved car
let db = null;

// (Safari on iPhone sometimes never answers the first open: give up after a moment and try again)
const within = (ms, promise) => Promise.race([promise, new Promise((_, fail) => setTimeout(() => fail(new Error('timeout')), ms))]);
async function openDb() {
  try {
    return await within(1500, openDbOnce());
  } catch {
    return await within(2500, openDbOnce());
  }
}
function openDbOnce() {
  return new Promise((ok, fail) => {
    const req = indexedDB.open('touge-cars', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('designs', { keyPath: 'id' });
      req.result.createObjectStore('kv');
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
    req.onblocked = () => fail(new Error('blocked'));
  });
}
function done(tx) {
  return new Promise((ok, fail) => {
    tx.oncomplete = () => ok(true);
    tx.onerror = tx.onabort = () => fail(tx.error);
  });
}
function readLocal(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

export async function initStore() {
  if (cache) return;
  try {
    db = await openDb();
    const tx = db.transaction(['designs', 'kv'], 'readonly');
    const all = await within(3000, new Promise((ok, fail) => {
      const r = tx.objectStore('designs').getAll();
      r.onsuccess = () => ok(r.result);
      r.onerror = () => fail(r.error);
    }));
    draft = await within(3000, new Promise((ok) => {
      const r = tx.objectStore('kv').get('draft');
      r.onsuccess = () => ok(r.result || null);
      r.onerror = () => ok(null);
    }));
    // Move anything still in localStorage over (it wins only for cars IndexedDB doesn't have).
    const old = readLocal(STORE_KEY);
    const oldDraft = readLocal(DRAFT_KEY);
    const have = new Set(all.map((d) => d.id));
    const moved = Array.isArray(old) ? old.filter((d) => d && d.id && Array.isArray(d.parts) && !have.has(d.id)) : [];
    if (!draft && oldDraft?.parts) draft = oldDraft;
    if (moved.length || (draft && oldDraft)) {
      const w = db.transaction(['designs', 'kv'], 'readwrite');
      for (const d of moved) w.objectStore('designs').put(d);
      if (draft) w.objectStore('kv').put(draft, 'draft');
      await within(5000, done(w));
    }
    if (old || oldDraft) {
      localStorage.removeItem(STORE_KEY);
      localStorage.removeItem(DRAFT_KEY);
    }
    cache = tidy([...all, ...moved].filter((d) => d && d.id && Array.isArray(d.parts)));
    // Ask the browser not to clear the cars when the phone runs low on space.
    navigator.storage?.persist?.().catch(() => {});
  } catch {
    // No IndexedDB (private browsing on some phones): fall back to localStorage.
    db = null;
    const list = readLocal(STORE_KEY);
    cache = Array.isArray(list) ? tidy(list.filter((d) => d && d.id && Array.isArray(d.parts))) : [];
    draft = readLocal(DRAFT_KEY);
  }
}

export function loadDesigns() {
  if (cache) return cache.slice();
  const list = readLocal(STORE_KEY); // (before initStore: the old way)
  return Array.isArray(list) ? list.filter((d) => d && d.id && Array.isArray(d.parts)) : [];
}

// One-time clean-ups (Dec 2026): remove every saved "My E30" and "My M3" (the M3 ships with the
// game as the E30 M3), then every "My S13" and "My E30" (the S13 ships as the 1991 Nissan S13).
// (tidy4: also any copies, like "My S13 2" or "my e30 (copy)".)
const TIDY_KEY = 'touge.customCars.tidy4';
const GONE = ['my e30', 'my m3', 'my s13'];
function tidy(list) {
  try {
    if (localStorage.getItem(TIDY_KEY)) return list;
    localStorage.setItem(TIDY_KEY, '1');
  } catch {
    return list;
  }
  const gone = list.filter((d) => {
    const n = (d.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
    return GONE.some((g) => n === g || n.startsWith(g + ' ') || n.startsWith(g + '('));
  });
  for (const d of gone) removeFromDb(d.id);
  return list.filter((d) => !gone.includes(d));
}
function removeFromDb(id) {
  if (!db) return;
  try {
    db.transaction('designs', 'readwrite').objectStore('designs').delete(id);
  } catch {
    // (it stays in the database; the list in memory no longer has it)
  }
}

// Saves a car. Resolves true once it is safely written, false if the browser refused.
export async function saveDesign(design) {
  if (!cache) await initStore();
  const copy = structuredClone(design);
  if (db) {
    try {
      const tx = db.transaction('designs', 'readwrite');
      tx.objectStore('designs').put(copy);
      await done(tx);
      cache = [...cache.filter((d) => d.id !== copy.id), copy];
      return true;
    } catch {
      return false;
    }
  }
  const list = [...cache.filter((d) => d.id !== copy.id), copy];
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(list));
    cache = list;
    return true;
  } catch {
    return false;
  }
}

export async function deleteDesign(id) {
  if (!cache) await initStore();
  cache = cache.filter((d) => d.id !== id);
  if (db) {
    try {
      const tx = db.transaction('designs', 'readwrite');
      tx.objectStore('designs').delete(id);
      return await done(tx);
    } catch {
      return false;
    }
  }
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(cache));
    return true;
  } catch {
    return false;
  }
}

// The builder's work in progress, kept between visits.
export function loadDraft() {
  return draft && Array.isArray(draft.parts) ? structuredClone(draft) : null;
}
let draftTimer = 0;
export function saveDraft(design) {
  draft = design;
  // (written a moment later, so a drag that changes the car 60 times a second writes it once)
  clearTimeout(draftTimer);
  draftTimer = setTimeout(writeDraft, 400);
}
export function flushDraft() {
  clearTimeout(draftTimer);
  writeDraft();
}
function writeDraft() {
  if (!draft) return;
  if (db) {
    try {
      db.transaction('kv', 'readwrite').objectStore('kv').put(structuredClone(draft), 'draft');
    } catch {
      // (kept in memory; the next change tries again)
    }
    return;
  }
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // The draft just isn't kept between visits.
  }
}

export function newId() {
  return 'custom-' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
}
