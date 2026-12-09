// The wet road: where the puddles lie, and where the painted lines are (slippery when wet).
// Shared by the tyres (grip and aquaplaning), the puddles you see, and the splashes.

// Puddles sit in the dips and along the edges and the wheel tracks: about one every 30 m,
// a couple of metres long, some right across a lane.
export function puddlesFor(road) {
  let seed = 41;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const HALF = road.w.HALF;
  const len = road.count * 2; // metres (2 m a sample)
  const list = [];
  for (let s = 40; s < len - 40; s += 10 + rnd() * 26) {
    // Where across the road: mostly by the edges and in the wheel tracks.
    const pick = rnd();
    const l = pick < 0.35 ? (HALF - 0.6) * (rnd() < 0.5 ? 1 : -1) : pick < 0.8 ? HALF * (rnd() < 0.5 ? 0.62 : -0.62) + (rnd() - 0.5) * 0.6 : (rnd() - 0.5) * HALF;
    const length = 2 + rnd() * 4.5;
    const width = 0.9 + rnd() * 1.6;
    list.push({ s, l, length, width, depth: 0.35 + rnd() * 0.65 });
  }
  // Look-up by 20 m stretch.
  const buckets = new Map();
  for (const p of list) {
    for (let b = Math.floor((p.s - p.length) / 20); b <= Math.floor((p.s + p.length) / 20); b++) {
      if (!buckets.has(b)) buckets.set(b, []);
      buckets.get(b).push(p);
    }
  }
  return { list, buckets };
}

// How deep the water is at distance s along the road, lateral offset l (0 = dry .. 1 = deep).
export function puddleAt(puddles, s, l) {
  const near = puddles.buckets.get(Math.floor(s / 20));
  if (!near) return 0;
  let d = 0;
  for (const p of near) {
    const u = (s - p.s) / (p.length / 2);
    const v = (l - p.l) / (p.width / 2);
    const r = u * u + v * v;
    if (r < 1) d = Math.max(d, p.depth * (1 - r));
  }
  return d;
}

// Is (s, l) on the paint: the white edge lines, or a dash of the centre line (5 m on, 5 m off)?
export function onPaint(road, s, l) {
  const HALF = road.w.HALF;
  if (Math.abs(Math.abs(l) - HALF) < 0.12) return true;
  const m = ((s % 10) + 10) % 10;
  return Math.abs(l) < 0.09 && m > 0.16 && m < 5;
}
