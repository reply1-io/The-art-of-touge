// The ground, kerbs and barriers round a circuit, and their colliders. Rapier only, so it can be
// tested in Node.
import RAPIER from '@dimforge/rapier3d-compat';
import { STEP } from './road.js';
import { noise2 } from './terrain.js';

const mod = (a, n) => ((a % n) + n) % n;
const ease = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const CELL = 3;
export const VERGE_W = 5; // the strip beside the track that joins it to the ground (m)
export const KERB_W = 1.1;
export const KERB_H = 0.05;

export class CircuitGround {
  constructor(road, def) {
    this.road = this.main = road;
    this.def = def;
    this.cell = CELL;
    this.lakes = [];
    this.zones = [];
    this.town = { i: -1, x: 1e9, z: 1e9, r: 0, none: true };
    const { x, z, y } = road.base;
    const m = def.margin;
    this.x0 = Math.min(...x) - m;
    this.z0 = Math.min(...z) - m;
    this.nx = Math.ceil((Math.max(...x) + m - this.x0) / CELL) + 1;
    this.nz = Math.ceil((Math.max(...z) + m - this.z0) / CELL) + 1;
    this.mid = [this.x0 + ((this.nx - 1) * CELL) / 2, this.z0 + ((this.nz - 1) * CELL) / 2];
    this.few = [];
    for (let i = 0; i < road.lap; i += 6) this.few.push([x[i], z[i], y[i]]);
    this.heights = new Float32Array(this.nx * this.nz);
    this.edge = new Float32Array(this.nx * this.nz); // metres past the edge of the track
    for (let iz = 0; iz < this.nz; iz++)
      for (let ix = 0; ix < this.nx; ix++) {
        const k = iz * this.nx + ix;
        const px = this.x0 + ix * CELL;
        const pz = this.z0 + iz * CELL;
        const e = this.pastEdge(px, pz);
        this.edge[k] = e.d;
        this.heights[k] = this.#shape(px, pz, e);
      }
  }

  // How far (x, z) is past the edge of the nearest bit of track (negative: on it), and the track's
  // height there. (`h`: a mix of every bit of track close by, so the ground between two is a slope.)
  pastEdge(x, z) {
    const { x: X, z: Z, y: Y, l, r, bank, heading } = this.road.base;
    let d = Infinity;
    let near = 0;
    let ws = 0;
    let hs = 0;
    this.road.forEachNear(x, z, 40, (i) => {
      const dx = x - X[i];
      const dz = z - Z[i];
      const lat = dx * Math.cos(heading[i]) - dz * Math.sin(heading[i]);
      const hw = lat > 0 ? l[i] : r[i];
      const dd = Math.hypot(dx, dz) - hw;
      const h = Y[i] + Math.sign(lat) * Math.min(Math.abs(lat), hw + 1) * Math.tan(bank[i]);
      const w = 1 / (Math.max(0, dd) + 0.7) ** 4;
      ws += w;
      hs += w * h;
      if (dd < d) {
        d = dd;
        near = h;
      }
    });
    if (d === Infinity) {
      for (const [fx, fz] of this.few) d = Math.min(d, Math.hypot(x - fx, z - fz));
      return { d: Math.max(30, d - 6), h: null };
    }
    return { d, h: hs / ws, near };
  }

  // The lie of the land away from the track.
  natural(x, z, d = this.pastEdge(x, z).d) {
    let ws = 0;
    let hs = 0;
    for (const [fx, fz, y] of this.few) {
      const w = 1 / ((x - fx) ** 2 + (z - fz) ** 2 + 300) ** 1.5;
      ws += w;
      hs += w * y;
    }
    const n = noise2(x / 330 + 5, z / 330) * 0.6 + noise2(x / 120, z / 120 + 3) * 0.3 + noise2(x / 45, z / 45) * 0.1;
    return hs / ws - 0.35 + this.def.hills(x, z, d, n);
  }

  #shape(x, z, e) {
    const far = this.natural(x, z, e.d);
    if (e.h == null) return far;
    // Level with the track's edge as far as the verge goes, then off to the land.
    let h = e.h - 0.3 + (far - e.h + 0.3) * ease(VERGE_W + 1, VERGE_W + 17, e.d);
    if (e.d < VERGE_W) h = Math.min(h, e.near - 0.3);
    return h;
  }

  heightAt(x, z) {
    const fx = Math.max(0, Math.min(this.nx - 1.001, (x - this.x0) / CELL));
    const fz = Math.max(0, Math.min(this.nz - 1.001, (z - this.z0) / CELL));
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const tz = fz - iz;
    const H = this.heights;
    const k = iz * this.nx + ix;
    return H[k] * (1 - tx) * (1 - tz) + H[k + 1] * tx * (1 - tz) + H[k + this.nx] * (1 - tx) * tz + H[k + this.nx + 1] * tx * tz;
  }

  inLake() {
    return false;
  }
}

// Where the kerbs are: for each side, a flag a sample round the lap.
export function kerbsOf(road, def) {
  const N = road.lap;
  const out = { 1: new Uint8Array(N), [-1]: new Uint8Array(N) };
  if (def.kerbL) {
    for (const [side, list] of [[1, def.kerbL], [-1, def.kerbR]])
      for (const [a, b] of list) for (let m = a; m <= b; m++) out[side][mod(road.at(m), N)] = 1;
    return out;
  }
  // By rule: along the inside of every real corner, and where you run out wide after it.
  const k = road.base.kappa;
  for (let i = 0; i < N; i++) {
    if (Math.abs(k[i]) < 1 / 34) continue;
    const s = Math.sign(k[i]);
    for (let q = -2; q <= 2; q++) out[s][mod(i + q, N)] = 1;
    let e = 0;
    while (e < 60 && Math.abs(k[mod(i + e, N)]) > 1 / 40 && Math.sign(k[mod(i + e, N)]) === s) e++;
    for (let q = 0; q < 8; q++) out[-s][mod(i + e + q, N)] = 1;
  }
  return out;
}

// The barriers: runs of [x, y, z] points about 2 m apart, each { kind, h, fence, plain, side, pts, off }.
export function barriersOf(road, ground, def) {
  const N = road.lap;
  const at = { 1: new Float32Array(N), [-1]: new Float32Array(N) }; // barrier's distance from the middle (0: none)
  const runs = [];
  const special = new Array(N).fill(null);
  const point = (i, side, off) => {
    const p = road.pointAt(i, side * off);
    const past = off - road.half(i, side);
    // On the verge strip near the track, on the ground further out.
    const g = ground.heightAt(p[0], p[2]);
    return [p[0], past < VERGE_W ? Math.max(g, p[1] - 0.3 * (past / VERGE_W)) : g, p[2]];
  };
  for (const w of def.walls) {
    const a = road.at(w.from);
    const n = Math.round((w.to - w.from) / STEP);
    const pts = [];
    for (let q = 0; q <= n; q++) {
      const i = mod(a + q, N);
      const off = road.half(i, w.side) + w.off;
      at[w.side][i] = off;
      if (w.side === def.outer && !w.inner) special[i] = w;
      pts.push(point(i, w.side, off));
    }
    runs.push({ ...w, pts });
  }
  // The outer barrier everywhere else on the outside of the lap, left out where there's no room for
  // it (between two legs, inside a tight bend); the ends of each gap are joined straight across.
  const side = def.outer;
  const ok = [];
  for (let i = 0; i < N; i++) {
    const hw = road.half(i, side);
    const off = hw + def.runoff;
    const k = road.base.kappa[i] * side;
    ok[i] = !special[i] && !(k > 0 && 1 / k < off + 3) && road.clearance(i, side, hw + def.runoff * 2 + 9) >= hw + def.runoff * 2 + 8;
  }
  const kind = def.drift ? 'tyres' : 'armco';
  // Start from a stretch with a barrier on it, so no run is split across the join.
  let first = 0;
  while (first < N && (ok[first] || special[first])) first++;
  let run = null;
  let last = null;
  const all = [];
  for (let q = 0; q <= N; q++) {
    const i = mod(first + q, N);
    const p = ok[i] ? point(i, side, road.half(i, side) + def.runoff) : special[i] ? point(i, side, road.half(i, side) + special[i].off) : null;
    if (ok[i]) at[side][i] = road.half(i, side) + def.runoff;
    all.push({ i, p, mine: !!ok[i] });
  }
  void run;
  run = [];
  const flush = () => {
    if (run.length > 1) runs.push({ kind, h: kind === 'tyres' ? 0.95 : 0.8, side, pts: run });
    run = [];
  };
  const crosses = (a, b) => {
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    for (let d = 0; d <= len; d += 1.5) if (ground.pastEdge(a[0] + ((b[0] - a[0]) * d) / len, a[2] + ((b[2] - a[2]) * d) / len).d < 1) return true;
    return false;
  };
  const link = (a, b) => {
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const n = Math.max(1, Math.round(len / 2));
    for (let q = 1; q <= n; q++) {
      const x = a[0] + ((b[0] - a[0]) * q) / n;
      const z = a[2] + ((b[2] - a[2]) * q) / n;
      run.push([x, ground.heightAt(x, z), z]);
    }
  };
  let open = null; // where the last barrier (ours or a wall) ended
  for (const { p, mine } of [...all, ...all.slice(0, 1)]) {
    if (!p) continue;
    if (open && Math.hypot(p[0] - open[0], p[2] - open[2]) > 3.2 && !crosses(open, p)) {
      if (!run.length) run.push(open);
      link(open, p);
    } else if (mine) {
      if (!run.length && open) run.push(open);
      run.push(p);
    }
    if (!mine && run.length) {
      if (run[run.length - 1] !== p && Math.hypot(p[0] - run[run.length - 1][0], p[2] - run[run.length - 1][2]) < 14) run.push(p);
      flush();
    }
    open = p;
    last = p;
  }
  void last;
  flush();
  return { runs, at };
}

function trimesh(world, verts, idx) {
  return world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(verts), new Uint32Array(idx)).setFriction(1));
}

// The strips across the track at sample i, left to right: for each side the verge's outer edge.
export function vergeAt(road, ground, i, side) {
  const hw = road.half(i, side);
  const out = Math.min(VERGE_W, Math.max(0.35, (road.clearance(i, side, hw + 2 * VERGE_W + 2) - hw) / 2));
  const p = road.pointAt(i, side * (hw + out));
  const g = ground.heightAt(p[0], p[2]);
  // Down a little to the ground, or to the middle of the gap between two legs.
  return { out, p: [p[0], out < VERGE_W - 0.1 ? Math.max(g, ground.pastEdge(p[0], p[2]).h - 0.12) : Math.max(g + 0.02, p[1] - 0.32), p[2]] };
}

export function buildCircuitPhysics(world, road, ground, def) {
  const by = new Map();
  const N = road.lap;
  // Track: seven columns, flat across.
  const v = [];
  const idx = [];
  const C = 7;
  for (let i = 0; i <= N; i++) {
    const j = i % N;
    for (let c = 0; c < C; c++) v.push(...road.pointAt(j, road.l[j] - ((road.l[j] + road.r[j]) * c) / (C - 1)));
    if (i < N) for (let c = 0; c < C - 1; c++) {
      const a = i * C + c;
      idx.push(a, a + C, a + 1, a + 1, a + C, a + C + 1);
    }
  }
  by.set(trimesh(world, v, idx).handle, 'asphalt');
  const kerbs = kerbsOf(road, def);
  const verges = { 1: [], [-1]: [] };
  for (const side of [1, -1]) {
    const vv = [];
    const vi = [];
    const kv = [];
    const ki = [];
    for (let i = 0; i <= N; i++) {
      const j = i % N;
      const hw = road.half(j, side);
      const o = (verges[side][j] ??= vergeAt(road, ground, j, side));
      vv.push(...road.pointAt(j, side * hw), ...o.p);
      const kw = Math.min(KERB_W, o.out);
      kv.push(...road.pointAt(j, side * (hw - 0.02), 0.002), ...road.pointAt(j, side * (hw + kw * 0.45), KERB_H), ...road.pointAt(j, side * (hw + kw), 0.01));
      if (i < N) {
        const a = i * 2;
        vi.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        if (kerbs[side][j] && kerbs[side][(j + 1) % N]) for (const c of [0, 1]) {
          const b = i * 3 + c;
          ki.push(b, b + 3, b + 1, b + 1, b + 3, b + 4);
        }
      }
    }
    by.set(trimesh(world, vv, vi).handle, def.verge === 'apron' ? 'asphalt' : def.verge === 'dirt' ? 'gravel' : 'grass');
    if (ki.length) by.set(trimesh(world, kv, ki).handle, 'asphalt');
  }
  // Aprons: tarmac over the ground.
  const aprons = def.aprons.map((a) => apronMesh(road, ground, a));
  for (const a of aprons) by.set(trimesh(world, a.pos, a.idx).handle, 'asphalt');
  // The ground.
  const { nx, nz, heights } = ground;
  const hf = new Float32Array(nx * nz);
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) hf[iz + ix * nz] = heights[iz * nx + ix];
  const sx = (nx - 1) * CELL;
  const sz = (nz - 1) * CELL;
  by.set(
    world.createCollider(RAPIER.ColliderDesc.heightfield(nz - 1, nx - 1, hf, { x: sx, y: 1, z: sz }).setTranslation(ground.x0 + sx / 2, 0, ground.z0 + sz / 2).setFriction(0.8)).handle,
    'grass',
  );
  // Barriers, and an invisible fence round the lot.
  const yaw = (a) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
  const { runs, at } = barriersOf(road, ground, def);
  for (const r of runs)
    for (let k = 0; k < r.pts.length - 1; k++) {
      const [a, b] = [r.pts[k], r.pts[k + 1]];
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
      if (len < 0.05) continue;
      const H = r.h + 1.6; // (taller than it looks, so nothing hops it)
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(r.kind === 'tyres' ? 0.3 : 0.12, H / 2, len / 2 + 0.06)
          .setTranslation((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + H / 2 - 0.2, (a[2] + b[2]) / 2)
          .setRotation(yaw(Math.atan2(b[0] - a[0], b[2] - a[2])))
          .setFriction(r.kind === 'tyres' ? 0.5 : 0.12),
      );
    }
  for (const [x, z, hx, hz] of [[ground.x0 + 6, ground.mid[1], 0.3, sz / 2], [ground.x0 + sx - 6, ground.mid[1], 0.3, sz / 2], [ground.mid[0], ground.z0 + 6, sx / 2, 0.3], [ground.mid[0], ground.z0 + sz - 6, sx / 2, 0.3]])
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, 150, hz).setTranslation(x, 0, z));
  // Buildings on the inside, where you could reach them.
  for (const p of def.pits) {
    const m = Math.round((p.from + p.to) / 2);
    const i = road.at(m);
    const q = road.pointAt(i, p.side * (road.half(i, p.side) + p.off + p.deep / 2));
    world.createCollider(RAPIER.ColliderDesc.cuboid(p.deep / 2, 5, (p.to - p.from) / 2).setTranslation(q[0], q[1] + 4, q[2]).setRotation(yaw(road.heading[i])));
  }
  const none = new Uint8Array(road.count);
  return { rail: { 1: none, [-1]: none }, wall: at, wallAt: at, runs, kerbs, verges, aprons, zones: [], gap: { 1: none, [-1]: none }, surfaceOf: (h) => by.get(h) || 'asphalt' };
}

function apronMesh(road, ground, { side, from, to, a, b }) {
  const n = Math.round((to - from) / STEP);
  const i0 = road.at(from);
  const cols = Math.max(3, Math.round((b - a) / 3) + 1);
  const pos = [];
  const idx = [];
  for (let q = 0; q <= n; q++) {
    const i = mod(i0 + q, road.lap);
    const hw = road.half(i, side);
    for (let c = 0; c < cols; c++) {
      const past = a + ((b - a) * c) / (cols - 1);
      const p = road.pointAt(i, side * (hw + past));
      const flat = road.pointAt(i, side * (hw + Math.min(past, 1)))[1];
      // Level with the track beside it, then lying on the ground.
      pos.push(p[0], Math.max(past < VERGE_W + 1 ? flat - 0.02 : -1e9, ground.heightAt(p[0], p[2]) + 0.06), p[2]);
      if (q < n && c < cols - 1) {
        const k = q * cols + c;
        idx.push(k, k + cols, k + 1, k + 1, k + cols, k + cols + 1);
      }
    }
  }
  return { pos, idx };
}
