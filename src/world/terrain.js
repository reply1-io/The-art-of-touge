// Mountain terrain as a height grid around the road. Pure JavaScript, testable in Node.
//
// Height away from the road comes from a plane fitted through the whole road (so the mountain has
// one consistent downhill direction), corrected toward each nearby leg's actual height, plus noise.
// Near the road the ground is pulled just under the road and verge, then rises or falls to the
// natural slope: the uphill side becomes a steep cut (rock), the downhill side a drop.

import { HALF, VERGE, STEP } from './road.js';
import { stopsFor, ZONE_INNER } from './stops.js';
import { RoadSet } from './roadSet.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function hash2(x, z) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function noise2(x, z) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fz = z - zi;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash2(xi, zi);
  const b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1);
  const d = hash2(xi + 1, zi + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

export function fbm(x, z) {
  return noise2(x / 90, z / 90) * 0.55 + noise2(x / 33, z / 33) * 0.3 + noise2(x / 11, z / 11) * 0.15 - 0.5;
}

// Ridged noise in 0..1: sharp crests and soft valleys, like eroded mountains.
export function ridged(x, z, scales, seed = 0) {
  let sum = 0;
  let norm = 0;
  let amp = 1;
  for (const sc of scales) {
    const n = 1 - Math.abs(2 * noise2(x / sc + seed, z / sc - seed) - 1);
    sum += n * n * amp;
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

export class Terrain {
  // lakes: optional (road) => [{ x, z, r, level }] in place of the lake behind the start;
  // peak: optional { x, z, r, rise } cone that tops out the mountain the road circles.
  // links: other roads joining this one ([{ road, a, b }]); the ground is shaped round them too.
  constructor(main, { cell = 4, margin = 260, relief = 110, lakes = null, peak = null, stops = {}, level = false, blend = false, town = null, links = [], bridges = [], creek = null, valleys = [], land = null } = {}) {
    // A creek beside the road ({ i0, i1, side, off }), and deep valleys (bowls) on one side.
    this.creek = creek;
    this.valleys = valleys;
    // `road` is every road (the loop and its links); `this.main` is the loop itself, which the
    // lots, the town and the lake placement follow.
    const road = links.length ? new RoadSet(main, links) : main;
    this.road = road;
    this.main = main;
    this.cell = cell;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < road.count; i++) {
      minX = Math.min(minX, road.x[i]);
      maxX = Math.max(maxX, road.x[i]);
      minZ = Math.min(minZ, road.z[i]);
      maxZ = Math.max(maxZ, road.z[i]);
    }
    this.nx = Math.ceil((maxX - minX + 2 * margin) / cell) + 1;
    this.nz = Math.ceil((maxZ - minZ + 2 * margin) / cell) + 1;
    this.x0 = minX - margin;
    this.z0 = minZ - margin;

    // Plane fitted through the road: h = a x + b z + c (least squares).
    let sxx = 0, sxz = 0, szz = 0, sx = 0, sz = 0, sy = 0, sxy = 0, szy = 0;
    const n = road.count;
    for (let i = 0; i < n; i++) {
      const x = road.x[i], z = road.z[i], y = road.y[i];
      sxx += x * x; sxz += x * z; szz += z * z; sx += x; sz += z; sy += y; sxy += x * y; szy += z * y;
    }
    const M = [
      [sxx, sxz, sx],
      [sxz, szz, sz],
      [sx, sz, n],
    ];
    const v = [sxy, szy, sy];
    const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const D = det(M);
    const solve = (col) => det(M.map((row, r) => row.map((val, c) => (c === col ? v[r] : val)))) / D;
    this.plane = [solve(0), solve(1), solve(2)];
    // A route that loops round (the world map) has no single downhill direction: tilting the land
    // to fit it throws up cliffs at the edges. Keep it level and let the nearby road set the height.
    if (level) this.plane = [0, 0, sy / n];
    this.level = level;

    // Coarse residual samples for blending toward each leg's real height.
    this.residuals = [];
    for (let i = 0; i < n; i += 10) {
      this.residuals.push([road.x[i], road.z[i], road.y[i] - this.planeAt(road.x[i], road.z[i])]);
    }
    this.resCell = 60;
    this.resHash = new Map();
    for (const r of this.residuals) {
      const k = `${Math.floor(r[0] / this.resCell)},${Math.floor(r[1] / this.resCell)}`;
      if (!this.resHash.has(k)) this.resHash.set(k, []);
      this.resHash.get(k).push(r);
    }

    // On a looping route the road heights differ a lot across the map, so the local lookup above
    // (which only reaches about 200 m) would leave cliffs where it runs out. Instead blend every
    // road sample into a smooth 32 m grid covering the whole map.
    // (blend: the same, but keeping the tilt of the land.)
    if (level || blend) this.#buildCoarse();

    // Features: the lake behind the summit start and the town around the finish.
    const h0 = road.heading[0];
    this.lakes = lakes
      ? lakes(main, this)
      : [
          {
            x: road.x[0] - Math.sin(h0) * 120 + Math.cos(h0) * 50,
            z: road.z[0] - Math.cos(h0) * 120 - Math.sin(h0) * 50,
            r: 95,
            level: road.y[0] - 5,
          },
        ];
    this.lake = this.lakes[0] || { x: 1e9, z: 1e9, r: 0, level: 0 };
    this.peak = peak;
    // The town: at the end of the road, or where `town` ({ i, r }) puts it.
    const f = town ? town.i : main.count - 1;
    this.town = { i: f, x: main.x[f], z: main.z[f], r: town?.r ?? 140, level: main.y[f] - 0.3 };
    // No town on this road: put it far out of the way.
    if (town?.none) this.town = { i: -1, x: 1e9, z: 1e9, r: 0, level: 0, none: true };
    // Bridges: a gorge cut across the land under the road from sample i0 to i1.
    this.bridges = bridges.map((b) => {
      const m = Math.round((b.i0 + b.i1) / 2);
      const h = main.heading[m];
      const half = ((b.i1 - b.i0) * STEP) / 2;
      return { ...b, m, x: main.x[m], z: main.z[m], fx: Math.sin(h), fz: Math.cos(h), half, floor: Math.min(main.y[b.i0], main.y[b.i1]) - b.depth };
    });

    // Coarse distance to the road (chamfer transform on a 16 m grid). Far from the road the land
    // rises into wooded ridges and falls into valleys; near it, nothing changes.
    this.relief = relief;
    this.#buildFarDistance();

    // Pull-offs, the gas station and the car-show lot: the ground is levelled under them.
    this.zones = stopsFor(main, stops);

    // Worked out before, and kept (see landCache.js)?
    if (land && land.nx === this.nx && land.nz === this.nz && land.heights?.length === this.nx * this.nz) {
      this.heights = land.heights;
      this.roadDist = land.roadDist;
      this.kept = true;
      return;
    }
    this.heights = new Float32Array(this.nx * this.nz);
    this.roadDist = new Float32Array(this.nx * this.nz);
    const none = { d: Infinity, i: -1, h: 0 };
    for (let iz = 0; iz < this.nz; iz++) {
      for (let ix = 0; ix < this.nx; ix++) {
        const x = this.x0 + ix * cell;
        const z = this.z0 + iz * cell;
        // (well clear of the road by the rough map: no need to look for it)
        const near = this.roadDistance(x, z) > 130 ? none : this.nearestRoad(x, z, 60);
        const k = iz * this.nx + ix;
        this.roadDist[k] = near.d;
        this.heights[k] = this.#height(x, z, near);
      }
    }
  }

  #buildFarDistance() {
    const road = this.road;
    const c = 16;
    const fx = Math.ceil(((this.nx - 1) * this.cell) / c) + 2;
    const fz = Math.ceil(((this.nz - 1) * this.cell) / c) + 2;
    const D = new Float32Array(fx * fz).fill(1e9);
    for (let i = 0; i < road.count; i += 2) {
      const ix = Math.round((road.x[i] - this.x0) / c);
      const iz = Math.round((road.z[i] - this.z0) / c);
      if (ix >= 0 && iz >= 0 && ix < fx && iz < fz) D[iz * fx + ix] = 0;
    }
    const d1 = c;
    const d2 = c * Math.SQRT2;
    for (let iz = 0; iz < fz; iz++) {
      for (let ix = 0; ix < fx; ix++) {
        const k = iz * fx + ix;
        let v = D[k];
        if (ix > 0) v = Math.min(v, D[k - 1] + d1);
        if (iz > 0) {
          v = Math.min(v, D[k - fx] + d1);
          if (ix > 0) v = Math.min(v, D[k - fx - 1] + d2);
          if (ix < fx - 1) v = Math.min(v, D[k - fx + 1] + d2);
        }
        D[k] = v;
      }
    }
    for (let iz = fz - 1; iz >= 0; iz--) {
      for (let ix = fx - 1; ix >= 0; ix--) {
        const k = iz * fx + ix;
        let v = D[k];
        if (ix < fx - 1) v = Math.min(v, D[k + 1] + d1);
        if (iz < fz - 1) {
          v = Math.min(v, D[k + fx] + d1);
          if (ix < fx - 1) v = Math.min(v, D[k + fx + 1] + d2);
          if (ix > 0) v = Math.min(v, D[k + fx - 1] + d2);
        }
        D[k] = v;
      }
    }
    this.far = { D, fx, fz, c };
  }

  // Approximate distance (m) from (x, z) to the road centreline, good to about 16 m.
  roadDistance(x, z) {
    const { D, fx, fz, c } = this.far;
    const gx = clamp((x - this.x0) / c, 0, fx - 1.001);
    const gz = clamp((z - this.z0) / c, 0, fz - 1.001);
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const tx = gx - ix;
    const tz = gz - iz;
    const a = D[iz * fx + ix];
    const b = D[iz * fx + ix + 1];
    const cc = D[(iz + 1) * fx + ix];
    const d = D[(iz + 1) * fx + ix + 1];
    // Outside the grid, keep counting the distance past its edge.
    const out = Math.hypot(Math.max(0, this.x0 - x, x - (this.x0 + (fx - 1) * c)), Math.max(0, this.z0 - z, z - (this.z0 + (fz - 1) * c)));
    return a + (b - a) * tx + (cc - a) * tz + (a - b - cc + d) * tx * tz + out;
  }

  // Ridges and valleys away from the road.
  reliefAt(x, z, dRoad = this.roadDistance(x, z)) {
    const w = smoothstep(70, 420, dRoad);
    if (w <= 0) return 0;
    return (ridged(x, z, [520, 230, 95], 3.7) - 0.3) * this.relief * w;
  }

  planeAt(x, z) {
    const [a, b, c] = this.plane;
    return a * x + b * z + c;
  }

  #buildCoarse() {
    const c = 32;
    const nx = Math.ceil(((this.nx - 1) * this.cell) / c) + 2;
    const nz = Math.ceil(((this.nz - 1) * this.cell) / c) + 2;
    const H = new Float32Array(nx * nz);
    const R = this.residuals;
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const x = this.x0 + ix * c;
        const z = this.z0 + iz * c;
        let ws = 0;
        let hs = 0;
        for (const [rx, rz, r] of R) {
          const w = 1 / ((x - rx) ** 2 + (z - rz) ** 2 + 3600) ** 1.5;
          ws += w;
          hs += w * r;
        }
        H[iz * nx + ix] = hs / ws;
      }
    }
    this.coarse = { H, nx, nz, c };
  }

  #coarseAt(x, z) {
    const { H, nx, nz, c } = this.coarse;
    const gx = clamp((x - this.x0) / c, 0, nx - 1.001);
    const gz = clamp((z - this.z0) / c, 0, nz - 1.001);
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const tx = gx - ix;
    const tz = gz - iz;
    const a = H[iz * nx + ix];
    const b = H[iz * nx + ix + 1];
    const d = H[(iz + 1) * nx + ix];
    const e = H[(iz + 1) * nx + ix + 1];
    return a + (b - a) * tx + (d - a) * tz + (a - b - d + e) * tx * tz;
  }

  // Natural mountain height, ignoring the road cut.
  natural(x, z) {
    if (this.coarse) return this.planeAt(x, z) + this.#coarseAt(x, z) + fbm(x, z) * 16 + 2;
    let wsum = 0;
    let rsum = 0;
    const cx = Math.floor(x / this.resCell);
    const cz = Math.floor(z / this.resCell);
    // (The samples round each square, gathered once: this runs for every point of the land.)
    const key = cx * 65536 + cz;
    if (this.resKey !== key) {
      this.resKey = key;
      this.resNear ??= new Map();
      let flat = this.resNear.get(key);
      if (!flat) {
        const all = [];
        for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) for (const r of this.resHash.get(`${cx + dx},${cz + dz}`) ?? []) all.push(...r);
        flat = Float64Array.from(all);
        this.resNear.set(key, flat);
      }
      this.resFlat = flat;
    }
    const R = this.resFlat;
    for (let k = 0; k < R.length; k += 3) {
      const ex = x - R[k];
      const ez = z - R[k + 1];
      const w = 1 / (ex * ex + ez * ez + 400);
      wsum += w;
      rsum += w * R[k + 2];
    }
    const resid = wsum > 0 ? rsum / wsum : 0;
    return this.planeAt(x, z) + resid + fbm(x, z) * 16 + 2;
  }

  // Nearest point on the road centreline within `radius` (d = Infinity if none).
  nearestRoad(x, z, radius) {
    const road = this.road;
    let best = -1;
    let bestD = Infinity;
    const see = (i) => {
      const d = (x - road.x[i]) ** 2 + (z - road.z[i]) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    };
    // Look close by first: anything found within 24 m is the nearest there is.
    if (radius > 24) road.forEachNear(x, z, 24, see);
    if (bestD > 24 * 24) road.forEachNear(x, z, radius, see);
    if (best < 0) return { d: Infinity, i: -1, h: 0 };
    const h = road.heading[best];
    const lat = (x - road.x[best]) * Math.cos(h) - (z - road.z[best]) * Math.sin(h);
    return { d: Math.sqrt(bestD), i: best, h: road.y[best] + clamp(lat, -VERGE, VERGE) * Math.tan(road.bank[best]) };
  }

  // In front of an overlook the land falls away and stays low, out to the far mountains.
  openView(x, z, h) {
    if (!this.zones) return h;
    this.views ??= this.zones
      .filter((q) => q.lot?.view)
      .map((q) => {
        const i = Math.round((q.i0 + q.i1) / 2);
        const hd = this.main.heading[i];
        return { x: this.main.x[i], z: this.main.z[i], y: this.main.y[i], ox: Math.cos(hd) * q.side, oz: -Math.sin(hd) * q.side };
      });
    for (const v of this.views) {
      const out = (x - v.x) * v.ox + (z - v.z) * v.oz;
      if (out < 4 || out > 5200) continue;
      const across = Math.abs((x - v.x) * v.oz - (z - v.z) * v.ox);
      const half = 45 + out * 0.55;
      const w = smoothstep(half * 1.5, half, across) * smoothstep(4, 22, out) * smoothstep(5200, 3400, out);
      if (!(w > 0)) continue;
      const target = v.y - 4 - 235 * (1 - Math.exp(-out / 260)) + fbm(x, z) * 10;
      if (target < h) h += (target - h) * w;
    }
    return h;
  }

  #height(x, z, near) {
    let h = this.openView(x, z, this.natural(x, z) + this.reliefAt(x, z));
    // Valleys: the land falls away steeply into a deep bowl beside the road.
    for (const v of this.valleys) {
      const dx = x - v.x;
      const dz = z - v.z;
      if (Math.abs(dx) > v.r || Math.abs(dz) > v.r) continue;
      const dv = Math.hypot(dx, dz);
      if (dv >= v.r) continue;
      const u = dv / v.r;
      const target = v.floor + u * u * (Math.max(v.top, h) - v.floor) + fbm(x, z) * 10; // (meeting the land at the rim)
      if (target < h) h = target;
    }
    // The peak the road spirals around.
    const pk = this.peak;
    if (pk) {
      const dp = Math.hypot(x - pk.x, z - pk.z);
      if (dp < pk.r) h = Math.max(h, pk.top + pk.rise * (1 - dp / pk.r) ** 1.4 - 8 * (dp / pk.r));
    }
    // Lake basins and the flat town.
    for (const lk of this.lakes) {
      const dl = Math.hypot(x - lk.x, z - lk.z);
      if (dl < lk.r + 50) {
        const basin = lk.level - 2.5 - 4 * clamp(1 - dl / lk.r, 0, 1);
        h += (Math.min(h, basin) - h) * smoothstep(lk.r + 50, lk.r - 10, dl);
      }
    }
    const tw = this.town;
    const dt = Math.hypot(x - tw.x, z - tw.z);
    if (dt < tw.r + 60) h += (tw.level - 0.4 - h) * smoothstep(tw.r + 60, tw.r - 20, dt);
    // Road cut: just under the verge next to the road, then out to the natural slope.
    if (near.d < Infinity) {
      const t = smoothstep(VERGE - 0.5, VERGE + 16, near.d);
      h = near.h - 0.7 + (h - (near.h - 0.7)) * t;
      h = this.#levelZones(x, z, near.i, h);
      // The creek's bed, out past the verge.
      const cr = this.creek;
      if (cr && near.i >= cr.i0 - 10 && near.i <= cr.i1 + 10) {
        const road = this.road;
        const hd = road.heading[near.i];
        const lat = (x - road.x[near.i]) * Math.cos(hd) - (z - road.z[near.i]) * Math.sin(hd);
        const dl = Math.abs(lat * cr.side - cr.off);
        if (lat * cr.side > 0 && dl < 7) {
          const fade = smoothstep(cr.i0 - 10, cr.i0 + 10, near.i) * smoothstep(cr.i1 + 10, cr.i1 - 10, near.i);
          const bed = road.y[near.i] - 2.8 + (dl / 7) ** 2 * 3.4;
          if (bed < h) h += (bed - h) * fade;
        }
      }
    }
    // Gorges under the bridges: steep rock sides down to the creek, running across the road.
    for (const b of this.bridges) {
      const along = (x - b.x) * b.fx + (z - b.z) * b.fz;
      const across = Math.abs((x - b.x) * b.fz - (z - b.z) * b.fx);
      const w = b.half - 6;
      if (Math.abs(along) > w + 40 || across > 900) continue;
      const u = Math.abs(along) / w;
      const g = b.floor + (u < 1 ? Math.pow(u, 3) * (b.depth - 6) : b.depth - 6 + (Math.abs(along) - w) * 2) + fbm(x, z) * 4;
      const fade = smoothstep(900, 500, across);
      if (g < h) h += (g - h) * fade;
    }
    return h;
  }

  // Level the ground just under a zone's surface, blending back to the hillside around it.
  #levelZones(x, z, i, h) {
    const road = this.main;
    if (i >= road.count) return h; // beside a link road: no lots there
    const hd = road.heading[i];
    const lat = (x - road.x[i]) * Math.cos(hd) - (z - road.z[i]) * Math.sin(hd);
    const side = lat >= 0 ? 1 : -1;
    const l = Math.abs(lat);
    if (l < 3) return h;
    for (const zn of this.zones) {
      if (zn.side !== side || i < zn.i0 - 8 || i > zn.i1 + 8) continue;
      const k = clamp(i, zn.i0, zn.i1);
      const outer = zn.outerAt(k);
      // Past either end of the lot, follow the road's own rise and fall rather than the lot's level.
      const target = zn.heightAt(road, k, l) - 0.25 + (road.y[i] - road.y[k]);
      const along = smoothstep(8, 0, i < zn.i0 ? zn.i0 - i : i > zn.i1 ? i - zn.i1 : 0);
      const t = smoothstep(outer + 9, outer + 1, l) * along;
      h += (target - h) * t;
    }
    return h;
  }

  // Is sample i on a bridge (or its approach)?
  bridgeAt(i) {
    for (const b of this.bridges ?? []) if (i >= b.i0 - 4 && i <= b.i1 + 4) return b;
    return null;
  }

  // Is (x, z) in or right by water?
  inLake(x, z, pad = 10) {
    for (const lk of this.lakes) if (Math.hypot(x - lk.x, z - lk.z) < lk.r + pad) return true;
    return this.inCreek(x, z, Math.min(pad, 3));
  }

  // Is (x, z) in the creek (or within pad of its banks)?
  inCreek(x, z, pad = 1) {
    const cr = this.creek;
    if (!cr) return false;
    const near = this.nearestRoad(x, z, cr.off + 8);
    if (near.i < cr.i0 - 10 || near.i > cr.i1 + 10) return false;
    const road = this.road;
    const hd = road.heading[near.i];
    const lat = (x - road.x[near.i]) * Math.cos(hd) - (z - road.z[near.i]) * Math.sin(hd);
    return lat * cr.side > 0 && Math.abs(lat * cr.side - cr.off) < 3.2 + pad;
  }

  // Bilinear height of the grid at (x, z).
  heightAt(x, z) {
    const fx = clamp((x - this.x0) / this.cell, 0, this.nx - 1.001);
    const fz = clamp((z - this.z0) / this.cell, 0, this.nz - 1.001);
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const tz = fz - iz;
    const H = this.heights;
    const a = H[iz * this.nx + ix];
    const b = H[iz * this.nx + ix + 1];
    const c = H[(iz + 1) * this.nx + ix];
    const d = H[(iz + 1) * this.nx + ix + 1];
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
  }

  // Which sides of road sample i drop away (guardrail) or rise (cut): +1 rises, -1 drops, 0 neither.
  // A real drop beside the road (a guardrail is needed): the ground 8 m out is more than 5 m
  // below the road, or it is a bridge.
  dropAt(i, side) {
    const road = this.main;
    if (this.bridgeAt(i)) return true;
    const [x, , z] = road.pointAt(i, side * 8);
    return this.natural(x, z) - road.y[i] < -5;
  }

  sideProfile(i, side) {
    const road = this.main;
    if (this.bridgeAt(i)) return -1;
    const [x, , z] = road.pointAt(i, side * 22);
    const dh = this.natural(x, z) - road.y[i];
    return dh > 2.5 ? 1 : dh < -2.5 ? -1 : 0;
  }
}

export { STEP, HALF };
