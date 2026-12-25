// Mt. Haruna (Gunma Prefectural Road 33), the real mountain behind "Akina": from Lake Haruna along
// the marsh straight to the Yaseone pass, then the 30 numbered corners down to Ikaho.
//
// From published guides and photo reports: the numbers run down from 30 at the pass to 1 at the
// bottom, about 7.5 km; corner 30 is a right straight into a tight left; 23 (R25) is at the Takane
// overlook, 1,029 m; the hairpins are 17 to 14 (four of them: the comic made it five); speed bumps
// from there on; a deep gutter at 13 and 12. The way the other corners turn, how tight they are and
// the gaps between them are not published: those are laid out here to fit. Pure JavaScript.

// [number, degrees (+ left, - right), radius (m), metres to the next one]
export const CORNERS = [
  [30, -70, 45, 50], [29, 125, 22, 190], [28, -60, 60, 160], [27, 45, 80, 250], [26, -75, 45, 150],
  [25, 60, 55, 210], [24, -50, 60, 170], [23, 85, 25, 240], [22, -70, 50, 170], [21, 55, 70, 300],
  [20, -60, 55, 150], [19, 40, 90, 170], [18, -40, 60, 40],
  [17, 168, 13, 165], [16, -168, 15, 175], [15, 168, 14, 165], [14, -168, 15, 190],
  [13, 75, 32, 110], [12, -100, 24, 170], [11, 60, 50, 250], [10, -45, 70, 200], [9, 70, 40, 270],
  [8, -80, 35, 170], [7, 50, 65, 230], [6, -65, 48, 190], [5, 55, 60, 270], [4, -45, 85, 210],
  [3, 70, 45, 310], [2, -60, 60, 230], [1, 45, 75, 60],
];

// The way between two corners: long gaps bend a little one way and back, as a road cut round a
// hillside does; the hairpins' legs are dead straight.
function gap(len, k) {
  if (len < 150 || len === 165 || len === 175 || len === 190) return [{ S: len }];
  const a = 9 + (k % 3) * 3;
  const r = 170;
  const arc = 2 * a * (Math.PI / 180) * r;
  const s = Math.max(10, (len - arc) / 3);
  const d = k % 2 ? 1 : -1;
  return [{ S: s }, { T: d * a, r }, { S: s }, { T: -d * a, r }, { S: s }];
}

export const PIECES = [
  // The lake shore, then the straight across the marsh (Numanohara).
  { S: 150, b: 0.3, sc: 'caldera', mark: 'lake' },
  { T: -28, r: 160 }, { S: 90 }, { T: 40, r: 120 }, { S: 70 }, { T: -12, r: 150 },
  { S: 60, sc: 'marsh', mark: 'straight' },
  { S: 190, mark: 'tune0' }, { S: 280, mark: 'tune1' }, { S: 170 },
  // Up through the birches to the pass.
  { T: 35, r: 90, sc: 'beech', b: 0.7 }, { S: 120 }, { T: -55, r: 70 }, { S: 150 }, { T: 45, r: 65 }, { S: 130 }, { T: -30, r: 90 }, { S: 90 },
  { E: 120 },
  { S: 90, mark: 'pass', b: 1 },
  ...CORNERS.flatMap(([n, deg, r, len], k) => [
    ...(n === 17 ? [{ E: 60 }, { S: 175, sc: 'cedarMix', mark: 'pins' }] : []),
    { S: 1, mark: `c${n}`, ...(n === 22 ? { sc: 'cedarMix' } : n === 10 ? { sc: 'ikaho' } : {}) },
    { T: deg, r },
    { S: 1, mark: `e${n}` },
    ...gap(len, k),
  ]),
  { S: 150, mark: 'town', b: 0.3 },
];

// Heights (m) at those marks.
export const HEIGHTS = [['lake', 1084], ['straight', 1086], ['tune1', 1090], ['pass', 1160], ['c23', 1029], ['pins', 962], ['e14', 896], ['c8', 836], ['c1', 752], ['end', 742]];

// The road that plays a tune: grooves cut across the lane hum as the tyres cross them, a wider gap
// for a low note and a closer one for a high one. At 50 km/h it is in tune; faster, it is higher and
// quicker. (Our own little tune, not the one on the real road.)
const N = { C: 261.6, D: 293.7, E: 329.6, G: 392, A: 440, c: 523.3, d: 587.3, _: 0 };
const TUNE = 'E G A A G E D _ E G A c A G G _ c c d c A G E _ D E G E D C C _'.split(' ');
export const TUNE_SPEED = 50 / 3.6;
// The note at fraction f (0..1) of the tune: { k: which one, hz }.
export function tuneAt(f) {
  const k = Math.floor(f * TUNE.length);
  return k >= 0 && k < TUNE.length ? { k, hz: N[TUNE[k]] } : null;
}
export const TUNE_NOTES = TUNE.length;
