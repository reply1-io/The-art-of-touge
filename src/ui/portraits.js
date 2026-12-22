// Pixel portraits for the story, drawn from a description (see `face` in game/story.js): original
// characters on a 24 x 24 grid.
const cache = new Map();

export function portrait(f) {
  const key = JSON.stringify(f);
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 24;
  const g = c.getContext('2d');
  const r = (col, x, y, w = 1, h = 1) => {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  };
  const shade = (hex, k) => {
    const n = parseInt(hex.slice(1), 16);
    const ch = (s) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * k)));
    return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
  };
  const w = f.wide || 0; // a broader face
  r(f.bg, 0, 0, 24, 24);
  r(shade(f.bg, 1.5), 0, 15, 24, 1);
  r(shade(f.bg, 0.7), 0, 16, 24, 8);
  if (f.long) r(f.hair, 5, 6, 14, 14); // hair behind
  // Shoulders and neck.
  r(shade(f.shirt, 0.75), 2, 20, 20, 4);
  r(f.shirt, 3, 19, 18, 5);
  r(shade(f.skin, 0.75), 10, 17, 4, 3);
  if (f.chain) {
    r('#e2b93b', 9, 20);
    r('#e2b93b', 10, 21);
    r('#e2b93b', 11, 22, 2);
    r('#e2b93b', 13, 21);
    r('#e2b93b', 14, 20);
  }
  // Head, lit from the left.
  const x0 = 7 - w;
  const fw = 10 + 2 * w;
  r(f.skin, x0, 6, fw, 10);
  r(f.skin, x0 + 1, 16, fw - 2, 2);
  r(shade(f.skin, 0.8), x0 + fw - 2, 7, 2, 9);
  r(shade(f.skin, 0.8), x0 - 1, 10, 1, 3);
  r(shade(f.skin, 0.7), x0 + fw, 10, 1, 3);
  if (f.stubble) {
    r(f.stubble, x0, 14, 2, 2);
    r(f.stubble, x0 + fw - 2, 14, 2, 2);
    r(f.stubble, x0 + 1, 16, fw - 2, 2);
    r(f.stubble, 9, 13, 6, 1);
  }
  // Eyes and brows.
  for (const ex of [8, 13]) {
    r('#f2ede4', ex, 10, 3, 2);
    r('#20191a', ex + 1, 10, 1, 2);
    r(f.brow, ex, 8, 3, 1);
    if (f.lashes) r('#120d0c', ex, 9, 3, 1);
  }
  r(shade(f.skin, 0.7), 12, 11, 1, 3); // nose
  // Mouth.
  r('#7a3b34', 10, 15, 4, 1);
  if (f.smirk) r('#7a3b34', 14, 14, 1, 1);
  // Hair or hat.
  if (f.hat) {
    r(f.hair, x0, 7, 1, 4);
    r(f.hair, x0 + fw - 1, 7, 1, 4);
    r(f.hat, x0, 2, fw, 5);
    r(shade(f.hat, 0.7), x0 - 2, 6, fw + 2, 1);
    if (f.hatText) r('#f0e6d0', 10, 3, 4, 2);
  } else {
    r(f.hair, x0 - 1, 3, fw + 2, 4);
    r(f.hair, x0, 2, fw - 1, 1);
    r(f.hair, x0 - 1, 6, 2, f.long ? 11 : 4);
    r(f.hair, x0 + fw - 1, 6, 2, f.long ? 11 : 4);
    r(shade(f.hair, 1.5), x0 + 1, 3, 4, 1);
    if (f.smirk) r(f.hair, 13, 7, 4, 1); // a loose fringe
  }
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}
// Somebody you haven't met.
export const UNKNOWN = { skin: '#22242c', hair: '#15161c', shirt: '#1b1d25', bg: '#0c0d12', brow: '#15161c' };
