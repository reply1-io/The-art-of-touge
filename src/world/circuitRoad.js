// A circuit's road: a closed lap, with its own width at every point. Pure JavaScript.
//
// Everything that races (the rivals, the timing, the ghosts) thinks of a road as something with a
// start and a finish far along it. So a circuit is handed to them as its lap laid end to end several
// times over: the same ground, but sample numbers that keep counting up, lap after lap. The start
// line is one lap in, so there is road behind it too.
import { STEP } from './road.js';

const mod = (a, n) => ((a % n) + n) % n;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// Smooth a closed list.
export function ring(a, half, passes = 1) {
  let v = Float64Array.from(a);
  const n = v.length;
  for (let p = 0; p < passes; p++) {
    const o = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = -half; k <= half; k++) s += v[mod(i + k, n)];
      o[i] = s / (2 * half + 1);
    }
    v = o;
  }
  return v;
}

export class CircuitRoad {
  // pts: [{ x, z, y, l, r, bank }] round the lap (l, r: half-widths), evenly or not; the start line is
  // `line` metres from the first. laps: how many a race is.
  constructor(pts, { line = 0, laps = 3 } = {}) {
    // Resample to about STEP apart, starting 60 m before the line.
    const P = [...pts, pts[0]];
    const cum = [0];
    for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
    const total = cum[cum.length - 1];
    const N = Math.round(total / STEP);
    this.lap = N; // samples in a lap
    this.lapLength = total;
    this.line = 30; // the start line's sample in the lap
    const base = {};
    for (const k of ['x', 'z', 'y', 'l', 'r', 'bank']) base[k] = new Float64Array(N);
    let j = 0;
    for (let i = 0; i < N; i++) {
      const s = mod(line + ((i - this.line) * total) / N, total);
      if (cum[j] > s) j = 0;
      while (cum[j + 1] < s) j++;
      const f = (s - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]);
      for (const k in base) base[k][i] = (P[j][k] ?? 0) + ((P[j + 1][k] ?? 0) - (P[j][k] ?? 0)) * f;
    }
    for (const k of ['x', 'z']) base[k] = ring(base[k], 1, 1);
    base.y = ring(base.y, 3, 2);
    base.bank = ring(base.bank, 3, 1);
    const low = Math.min(...base.y);
    for (let i = 0; i < N; i++) base.y[i] -= low;
    base.heading = new Float64Array(N);
    const kap = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const a = mod(i - 1, N);
      const b = mod(i + 1, N);
      base.heading[i] = Math.atan2(base.x[b] - base.x[a], base.z[b] - base.z[a]);
    }
    for (let i = 0; i < N; i++) {
      let d = base.heading[mod(i + 1, N)] - base.heading[mod(i - 1, N)];
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      kap[i] = d / (2 * STEP);
    }
    base.kappa = ring(kap, 1);
    base.grade = new Float64Array(N);
    for (let i = 0; i < N; i++) base.grade[i] = (base.y[mod(i - 1, N)] - base.y[i]) / STEP;
    this.base = base;

    const copies = laps + 3;
    this.laps = laps;
    this.count = N * copies;
    for (const k of ['x', 'z', 'y', 'l', 'r', 'bank', 'heading', 'kappa', 'grade']) {
      this[k] = new Float64Array(this.count);
      for (let c = 0; c < copies; c++) this[k].set(base[k], c * N);
    }
    this.gutterLeft = this.gutterRight = new Float64Array(this.count);
    this.bumps = [];
    this.length = (this.count - 1) * STEP;
    this.top = Math.max(...base.y);
    this.loop = true;
    this.circuit = true;
    // The width everything that needs just one number goes by: a bit under the usual.
    const half = Float64Array.from(base.l, (l, i) => Math.min(l, base.r[i])).sort()[Math.floor(N * 0.2)];
    this.w = { HALF: half, PAVED: half + 0.2, SHOULDER: half + 0.9, RAIL: half + 4, GUTTER_IN: half + 0.3, GUTTER_OUT: half + 0.7, LANE: 1.9 };
    this.startIndex = N + this.line;
    this.finishIndex = this.startIndex + laps * N;
    // Spatial hash of one lap.
    this.cell = 24;
    this.hash = new Map();
    for (let i = 0; i < N; i++) {
      const k = this.#key(Math.floor(base.x[i] / this.cell), Math.floor(base.z[i] / this.cell));
      if (!this.hash.has(k)) this.hash.set(k, []);
      this.hash.get(k).push(i);
    }
  }

  #key(cx, cz) {
    return cx * 73856093 + cz * 19349663;
  }

  // (Samples of the first lap.)
  forEachNear(x, z, radius, fn) {
    const c = this.cell;
    const r = Math.ceil(radius / c);
    const cx = Math.floor(x / c);
    const cz = Math.floor(z / c);
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) for (const i of this.hash.get(this.#key(cx + dx, cz + dz)) ?? []) fn(i);
  }

  // Nearest sample, in the lap nearest to the hint (the last known sample), so it counts on past the
  // line. No hint: the lap that starts at the start line.
  nearestIndex(x, z, hint = -1) {
    const N = this.lap;
    const { x: X, z: Z } = this.base;
    const from = hint >= 0 ? hint : N;
    let best = -1;
    let bestD = Infinity;
    if (hint >= 0) {
      for (let k = -30; k <= 30; k++) {
        const i = mod(hint + k, N);
        const d = (x - X[i]) ** 2 + (z - Z[i]) ** 2;
        if (d < bestD) {
          bestD = d;
          best = hint + k;
        }
      }
      if (Math.abs(best - hint) < 30 && bestD < 13 * 13) return clamp(best, 0, this.count - 1);
    }
    best = -1;
    bestD = Infinity;
    const see = (i) => {
      let g = Math.abs(i - mod(from, N));
      g = Math.min(g, N - g);
      const d = (x - X[i]) ** 2 + (z - Z[i]) ** 2 + (hint >= 0 ? g * 0.05 : 0);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    };
    this.forEachNear(x, z, 40, see);
    if (best < 0) for (let i = 0; i < N; i++) see(i);
    if (hint < 0) return best + N;
    let i = best + N * Math.round((hint - best) / N);
    if (i < 0) i += N;
    if (i > this.count - 1) i -= N;
    return i;
  }

  query(x, z, hint, out = {}) {
    let i = Math.min(this.count - 2, this.nearestIndex(x, z, hint));
    let t = this.#project(i, x, z);
    if (t < 0 && i > 0) t = this.#project(--i, x, z);
    t = clamp(t, 0, 1);
    const lerp = (a) => a[i] + (a[i + 1] - a[i]) * t;
    const h = this.heading[i];
    out.index = i;
    out.s = (i + t) * STEP;
    out.lateral = (x - lerp(this.x)) * Math.cos(h) - (z - lerp(this.z)) * Math.sin(h);
    out.heading = h;
    out.height = lerp(this.y) + out.lateral * Math.tan(lerp(this.bank));
    return out;
  }

  #project(i, x, z) {
    const dx = this.x[i + 1] - this.x[i];
    const dz = this.z[i + 1] - this.z[i];
    return ((x - this.x[i]) * dx + (z - this.z[i]) * dz) / (dx * dx + dz * dz);
  }

  pointAt(i, l, dy = 0) {
    const h = this.heading[i];
    return [this.x[i] + Math.cos(h) * l, this.y[i] + l * Math.tan(this.bank[i]) + dy, this.z[i] - Math.sin(h) * l];
  }

  normalAt(i) {
    const h = this.heading[i];
    const g = -this.grade[i];
    const tl = Math.hypot(1, g);
    const t = [Math.sin(h) / tl, g / tl, Math.cos(h) / tl];
    const b = this.bank[i];
    const l = [Math.cos(h) * Math.cos(b), Math.sin(b), -Math.sin(h) * Math.cos(b)];
    return [t[1] * l[2] - t[2] * l[1], t[2] * l[0] - t[0] * l[2], t[0] * l[1] - t[1] * l[0]];
  }

  // Half the road's width at sample i on a side (+ left).
  half(i, side) {
    return side > 0 ? this.l[i] : this.r[i];
  }

  // How far from the middle of the road, on `side`, before the edge of another part of the lap.
  clearance(i, side, maxDist) {
    const N = this.lap;
    const at = mod(i, N);
    const h = this.heading[i];
    const lx = Math.cos(h) * side;
    const lz = -Math.sin(h) * side;
    for (let d = this.half(i, side) + 0.5; d <= maxDist; d += 1) {
      const px = this.x[i] + lx * d;
      const pz = this.z[i] + lz * d;
      let hit = false;
      this.forEachNear(px, pz, 12, (k) => {
        if (hit) return;
        let g = Math.abs(k - at);
        g = Math.min(g, N - g);
        const w = Math.max(this.l[k], this.r[k]) + 0.4;
        if ((g > 14 || d > 25) && (px - this.x[k]) ** 2 + (pz - this.z[k]) ** 2 < w * w) hit = true;
      });
      if (hit) return d;
    }
    return maxDist;
  }

  // A distance round the lap from the start line (m) as a sample of the first full lap.
  at(m) {
    return this.lap + mod(this.line + Math.round((m / this.lapLength) * this.lap), this.lap);
  }
}
