// The shape of a mountain takes seconds to work out and never changes, so once made it is kept on
// the phone (IndexedDB) and the next load of that road (a car change, say) just reads it back.
// Everything here may fail quietly: then the land is simply worked out again.
const DB = 'touge.land';
const BUILD = typeof __BUILD__ === 'undefined' ? 'dev' : __BUILD__; // eslint-disable-line no-undef
const KEEP = 5; // roads kept

const open = () =>
  new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('land');
    r.onsuccess = () => ok(r.result);
    r.onerror = r.onblocked = () => no(r.error);
  });
const within = (ms, p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('slow')), ms))]);

export async function loadLand(map) {
  try {
    return await within(
      1500,
      open().then(
        (db) =>
          new Promise((ok, no) => {
            const q = db.transaction('land').objectStore('land').get(map);
            q.onsuccess = () => {
              db.close();
              ok(q.result?.build === BUILD ? q.result : null);
            };
            q.onerror = () => no(q.error);
          }),
      ),
    );
  } catch {
    return null;
  }
}

export async function keepLand(map, terrain) {
  // (Copied at once: the map-making after this may touch them up.)
  const land = { build: BUILD, at: Date.now(), nx: terrain.nx, nz: terrain.nz, heights: terrain.heights.slice(), roadDist: terrain.roadDist.slice() };
  try {
    const db = await open();
    const t = db.transaction('land', 'readwrite');
    const s = t.objectStore('land');
    s.put(land, map);
    t.oncomplete = () => {
      // Drop what an older version of the game left, and the longest unused past the limit.
      const c = db.transaction('land', 'readwrite').objectStore('land');
      const seen = [];
      c.openCursor().onsuccess = (e) => {
        const cur = e.target.result;
        if (cur) {
          if (cur.value.build !== BUILD) cur.delete();
          else seen.push([cur.value.at, cur.key]);
          cur.continue();
        } else {
          for (const [, k] of seen.sort((a, b) => b[0] - a[0]).slice(KEEP)) c.delete(k);
          db.close();
        }
      };
    };
  } catch {
    // (no room, or a private window)
  }
}
