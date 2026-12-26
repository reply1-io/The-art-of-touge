// A race circuit's world: what Mountain is to the touge roads, for the closed tracks. The same outside
// (road, layout, terrain, spawn, update...), so the rest of the game needn't know the difference.
import * as THREE from 'three';
import { STEP } from './road.js';
import { noise2 } from './terrain.js';
import { CIRCUITS } from './circuits.js';
import { ring } from './circuitRoad.js';
import { CircuitGround, buildCircuitPhysics, KERB_W, KERB_H } from './circuitGround.js';
import { raceDay } from './circuitScenery.js';
import { softTexture } from '../render/softTexture.js';
import { ROAD_WET, retroReflect, parkedCar } from './mountain.js';
import { addPhotoDetail } from './photoDetail.js';
import { sunAzimuth } from './wilds.js';
import { spruceCrown, broadCrown, broadTrunk, coniferTrunk, needleTexture, leafTexture, foliageMaterial } from './treeShapes.js';

const mod = (a, n) => ((a % n) + n) % n;
const CHUNK = 40; // samples a chunk of track (80 m)
const TILE = 24; // ground cells a tile
const SHIRTS = [0xc8c4b8, 0x2c4f8a, 0xa8322a, 0x2d2f33, 0xd9a13a, 0x4d6b4a, 0x7d8892, 0xe6e2d6];
const hash = (a, b) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export class Circuit {
  constructor(world, scene, trackId, track) {
    this.scene = scene;
    this.treeDetail = 1;
    scene.userData.plainTrees = (on) => this.#lod(on ? true : null);
    this.track = track;
    this.circuit = CIRCUITS[trackId];
    const def = this.circuit;
    this.road = def.make();
    this.lapLength = this.road.lapLength;
    this.links = [];
    this.stage = -1;
    this.mapTrees = [];
    this.chunks = [];
    this.lampGlows = [];
    this.lampSpots = [];
    this.standsAt = [];
    this.terrain = new CircuitGround(this.road, def);
    this.layout = buildCircuitPhysics(world, this.road, this.terrain, def);
    this.sunAz = sunAzimuth({ x: this.road.base.x, z: this.road.base.z, count: this.road.lap });
    this.#track();
    this.#rubber();
    this.#verges();
    this.#ground();
    // Where the far-off town lights sit at night.
    this.ranges = { cx: this.road.base.x[0], cz: this.road.base.z[0], heightAt: (x, z) => this.terrain.heightAt(x, z) };
    this.#horizon();
    this.#barriers();
    this.#line();
    this.#buildings();
    this.keep = []; // [x, z, r]: where no tree may stand
    if (def.raceDay) this.dayMat = raceDay({ road: this.road, terrain: this.terrain, world, runoff: def.runoff, keep: this.keep, stand: (x, z) => this.standsAt.push([x, z]), add: (g, x, z, r, ground) => this.#add(g, x, z, r, ground) }).lit;
    this.#trees();
    this.#lights();
  }

  // ---- What the game asks of a road ----
  setStage() {}
  setRun() {}
  stageRange() {
    return { start: this.road.startIndex, finish: this.road.finishIndex };
  }
  get spawn() {
    return this.recoverAt(this.road.startIndex - 12);
  }
  recoverAt(i) {
    const r = this.road;
    const k = Math.max(0, Math.min(r.count - 1, i));
    const p = r.pointAt(k, 0);
    return { pos: [p[0], p[1] + 0.8, p[2]], yaw: r.heading[k], index: k };
  }
  inZone() {
    return false;
  }
  rangeHeightAt() {
    return -1e3;
  }
  // Metres from the side of the car to the barrier (or the edge of the track where there's none).
  wallDistance(q) {
    const side = q.lateral > 0 ? 1 : -1;
    const i = q.index % this.road.lap;
    const off = this.layout.wallAt[side][i];
    return Math.max(0, (off || this.road.half(i, side)) - Math.abs(q.lateral) - 0.95);
  }

  // People in the stands near (x, z), for the cheering.
  cheerAt(x, z) {
    return this.standsAt.some((s) => Math.hypot(s[0] - x, s[1] - z) < 24) ? 9 : 0;
  }

  // Bake a group's plain-coloured parts into one mesh (one thing to draw, not dozens).
  #bake(g) {
    const parts = g.children.filter((o) => o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material) && o.material.isMeshLambertMaterial && !o.material.map && !o.material.vertexColors && !o.children.length);
    if (parts.length < 2) return g;
    const pos = [];
    const nor = [];
    const col = [];
    for (const o of parts) {
      o.updateMatrix();
      const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix);
      for (const v of geo.attributes.position.array) pos.push(v);
      for (const v of geo.attributes.normal.array) nor.push(v);
      const { r, g: gg, b } = o.material.color;
      for (let k = 0; k < geo.attributes.position.count; k++) col.push(r, gg, b);
      g.remove(o);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.baked ??= new THREE.MeshLambertMaterial({ vertexColors: true });
    const m = new THREE.Mesh(geo, this.baked);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return g;
  }

  #add(group, x, z, r, ground = false) {
    this.scene.add(group);
    this.chunks.push({ group, x, z, r, ground });
  }

  // ---- The track ----
  #track() {
    const road = this.road;
    const { l, r, x, z } = road.base;
    const N = road.lap;
    const W = l.reduce((a, b, i) => a + b + r[i], 0) / N;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 1024;
    const g = c.getContext('2d');
    g.fillStyle = this.circuit.drift ? '#4b4c4e' : '#515255';
    g.fillRect(0, 0, 128, 1024);
    // Patches and joins in the tarmac, then the white edge lines.
    for (let k = 0; k < 46; k++) {
      g.fillStyle = `rgba(${k % 2 ? '20,20,22' : '120,120,120'},${0.05 + hash(k, 1) * 0.09})`;
      g.fillRect(hash(k, 2) * 128, hash(k, 3) * 1024, 10 + hash(k, 4) * 50, 20 + hash(k, 5) * 200);
    }
    g.fillStyle = '#dedfd8';
    g.fillRect(1, 0, 2, 1024);
    g.fillRect(125, 0, 2, 1024);
    for (let k = 0; k < 500; k++) {
      g.fillStyle = `rgba(60,60,62,${0.3 + hash(k, 7) * 0.4})`;
      g.fillRect(k % 2 ? 1 + hash(k, 8) * 2 : 125 + hash(k, 8) * 2, hash(k, 9) * 1024, 1, 1 + hash(k, 10) * 5);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const mat = new THREE.MeshLambertMaterial({ map: tex });
    retroReflect(mat, [W, 60]);
    const reps = Math.round(road.lapLength / 60); // (a whole number of repeats, so the join is unseen)
    const C = 7;
    for (let i0 = 0; i0 < N; i0 += CHUNK) {
      const i1 = Math.min(N, i0 + CHUNK);
      const pos = [];
      const uv = [];
      const idx = [];
      for (let i = i0; i <= i1; i++) {
        const j = i % N;
        for (let k = 0; k < C; k++) {
          pos.push(...road.pointAt(j, l[j] - ((l[j] + r[j]) * k) / (C - 1), 0.005));
          uv.push(k / (C - 1), (i / N) * reps);
        }
        if (i < i1) for (let k = 0; k < C - 1; k++) {
          const a = (i - i0) * C + k;
          idx.push(a, a + 1, a + C, a + 1, a + C + 1, a + C);
        }
      }
      const m = Math.min(N - 1, (i0 + i1) >> 1);
      const mesh = this.#mesh(pos, idx, mat, uv);
      this.#add(mesh, x[m], z[m], CHUNK * STEP * 0.7, true);
    }
  }

  #mesh(pos, idx, mat, uv = null, col = null) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (col) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    if (idx) geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    return m;
  }

  // The dark line of rubber where everybody drives, and (on the drift tracks) the black arcs of all
  // the cars that went round sideways.
  #rubber() {
    const road = this.road;
    const { x, z, l, r, heading, kappa } = road.base;
    const N = road.lap;
    // The racing line: a band pulled tight round the lap inside its edges.
    let o = new Float64Array(N);
    for (const [k, times] of [[16, 80], [8, 80], [4, 80]])
      for (let t = 0; t < times; t++)
        for (let i = 0; i < N; i++) {
          const a = mod(i - k, N);
          const b = mod(i + k, N);
          const P = (j) => [x[j] + Math.cos(heading[j]) * o[j], z[j] - Math.sin(heading[j]) * o[j]];
          const [ax, az] = P(a);
          const [bx, bz] = P(b);
          const want = ((ax + bx) / 2 - x[i]) * Math.cos(heading[i]) - ((az + bz) / 2 - z[i]) * Math.sin(heading[i]);
          o[i] = Math.max(1.3 - r[i], Math.min(l[i] - 1.3, o[i] + (want - o[i]) * 0.6));
        }
    o = ring(o, 3);
    this.racingLine = o;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 4;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 64, 0);
    for (const [s, a] of [[0, 0], [0.22, 0.75], [0.36, 0.95], [0.5, 0.6], [0.64, 0.95], [0.78, 0.75], [1, 0]]) grad.addColorStop(s, `rgba(14,14,16,${a})`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 4);
    const soft = new THREE.CanvasTexture(c);
    const strip = (from, n, lat, wide, alpha, map, lift) => {
      const pos = [];
      const uv = [];
      const col = [];
      const idx = [];
      for (let q = 0; q <= n; q++) {
        const i = mod(from + q, N);
        const mid = lat(q / n, i);
        for (const s of [1, -1]) {
          pos.push(...road.pointAt(i, Math.max(-r[i] + 0.1, Math.min(l[i] - 0.1, mid + (s * wide) / 2)), lift));
          uv.push(s > 0 ? 0 : 1, 0.5);
          col.push(1, 1, 1, alpha(q / n, i));
        }
        if (q < n) idx.push(q * 2, q * 2 + 1, q * 2 + 2, q * 2 + 1, q * 2 + 3, q * 2 + 2);
      }
      const m = this.#mesh(pos, idx, map ? this.softMat : this.markMat, uv);
      m.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
      const j = mod(from + (n >> 1), N);
      this.#add(m, x[j], z[j], n * STEP * 0.6 + 5);
    };
    const over = { transparent: true, depthWrite: false, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
    this.softMat = new THREE.MeshLambertMaterial({ map: soft, ...over });
    this.markMat = new THREE.MeshLambertMaterial({ color: 0x0c0c0e, ...over });
    for (let i = 0; i < N; i += CHUNK) strip(i, Math.min(CHUNK, N - i), (f, j) => o[j], 3, (f, j) => 0.3 + Math.min(0.35, Math.abs(kappa[j]) * 9), true, 0.012);
    if (!this.circuit.drift) return;
    let n = 0;
    for (let i = 0; i < N; i++) {
      if (Math.abs(kappa[i]) < 1 / 45 || i % 5) continue;
      const s = Math.sign(kappa[i]); // + : a left-hander, the tail hangs out to the right
      for (let k = 0; k < 2; k++, n++) {
        const len = 12 + Math.floor(hash(n, 1) * 14);
        const a = -s * (hash(n, 2) * 3.4 - 0.6);
        const b = s * (hash(n, 3) * 3 - 0.8);
        const dark = 0.25 + hash(n, 5) * 0.4;
        for (const w of [0, 1.45]) strip(i - Math.floor(len / 2), len, (f, j) => a * Math.cos(f * Math.PI * 2) * 0.9 + b * Math.sin(f * Math.PI) + w * 0.9 - 0.7, 0.2, (f) => dark * Math.sin(f * Math.PI), false, 0.016 + (n % 5) * 0.0015);
      }
    }
  }

  // Kerbs, and the ground beside the track down to the land.
  #verges() {
    const road = this.road;
    const N = road.lap;
    const kind = this.circuit.verge;
    const base = { grass: [0.23, 0.33, 0.12], dirt: [0.33, 0.29, 0.2], apron: [0.3, 0.3, 0.3] }[kind];
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    if (kind === 'apron') addPhotoDetail(mat, 'concrete_photo.jpg', { size: 1.4 });
    const kerbMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const { x, z } = road.base;
    for (let i0 = 0; i0 < N; i0 += CHUNK) {
      const vp = [];
      const vc = [];
      const kp = [];
      const kc = [];
      for (let i = i0; i < Math.min(N, i0 + CHUNK); i++) {
        const j = (i + 1) % N;
        for (const side of [1, -1]) {
          const [a, b] = [this.layout.verges[side][i], this.layout.verges[side][j]];
          const tri = (P, C, list, col) => {
            const o = side > 0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2];
            for (const k of o) {
              P.push(...list[k]);
              C.push(...col[k]);
            }
          };
          const shade = (q) => {
            const n = 0.82 + noise2(q * 0.31, side * 7) * 0.36;
            return base.map((v) => v * n);
          };
          const [ha, hb] = [road.half(i, side), road.half(j, side)];
          // (near edge, far edge) at this sample and the next
          tri(vp, vc, [road.pointAt(i, side * ha), a.p, road.pointAt(j, side * hb), b.p], [shade(i), shade(i + 9), shade(i + 1), shade(i + 10)]);
          if (this.layout.kerbs[side][i] && this.layout.kerbs[side][j]) {
            const red = Math.floor(i / 1) % 2;
            const c = red ? [0.62, 0.07, 0.05] : [0.8, 0.8, 0.77];
            const [wa, wb] = [Math.min(KERB_W, a.out), Math.min(KERB_W, b.out)];
            const cs = [c, c, c, c];
            tri(kp, kc, [road.pointAt(i, side * (ha - 0.02), 0.008), road.pointAt(i, side * (ha + wa * 0.45), KERB_H), road.pointAt(j, side * (hb - 0.02), 0.008), road.pointAt(j, side * (hb + wb * 0.45), KERB_H)], cs);
            tri(kp, kc, [road.pointAt(i, side * (ha + wa * 0.45), KERB_H), road.pointAt(i, side * (ha + wa), 0.015), road.pointAt(j, side * (hb + wb * 0.45), KERB_H), road.pointAt(j, side * (hb + wb), 0.015)], cs);
          }
        }
      }
      const g = new THREE.Group();
      g.add(this.#mesh(vp, null, mat, null, vc));
      if (kp.length) g.add(this.#mesh(kp, null, kerbMat, null, kc));
      const m = Math.min(N - 1, i0 + CHUNK / 2);
      this.#add(g, x[m], z[m], CHUNK * STEP * 0.7, true);
    }
    // Paddock and pit lane.
    const tar = new THREE.MeshLambertMaterial({ color: 0x5b5c5e, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });
    addPhotoDetail(tar, 'asphalt_photo.jpg', { size: 1, contrast: 1.6 });
    for (const a of this.layout.aprons) this.#add(this.#mesh(a.pos, a.idx, tar), a.pos[0], a.pos[2], 400, true);
  }

  // The colour of the land at a point: mown grass by the track, then fields or forest floor.
  #landColour(x, z, d, slope) {
    const n = noise2(x / 9, z / 9);
    const m = noise2(x / 60, z / 60);
    const def = this.circuit;
    if (def.fields) {
      let c = [0.21 + n * 0.05 + m * 0.03, 0.31 + n * 0.06, 0.11 + n * 0.03];
      if (d > 48) {
        // Paddies and vegetable plots, about 50 by 90 m, with paths between.
        const u = x * 0.93 + z * 0.36;
        const v = -x * 0.36 + z * 0.93;
        const k = hash(Math.floor(u / 52), Math.floor(v / 94));
        c = [[0.42, 0.4, 0.16], [0.26, 0.37, 0.12], [0.35, 0.29, 0.19], [0.5, 0.45, 0.22], [0.2, 0.32, 0.12]][Math.floor(k * 5)].map((q) => q * (0.9 + n * 0.2));
        if (mod(u, 52) < 4 || mod(v, 94) < 4) c = [0.2, 0.25, 0.11];
      }
      return c;
    }
    if (slope > 0.8) return [0.33 + n * 0.08, 0.29 + n * 0.06, 0.21];
    if (d < 13) return def.verge === 'apron' ? [0.3 + n * 0.05, 0.3 + n * 0.05, 0.28 + n * 0.05] : [0.29 + n * 0.08, 0.29 + n * 0.06, 0.16];
    if (d < 24) return [0.22 + n * 0.08, 0.27 + n * 0.07, 0.12];
    return [0.09 + m * 0.05, 0.15 + m * 0.07, 0.07 + m * 0.03];
  }

  #ground() {
    const t = this.terrain;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !this.circuit.fields });
    for (let tz = 0; tz < t.nz - 1; tz += TILE)
      for (let tx = 0; tx < t.nx - 1; tx += TILE) {
        const w = Math.min(t.nx - 1 - tx, TILE) + 1;
        const h = Math.min(t.nz - 1 - tz, TILE) + 1;
        const pos = [];
        const col = [];
        const idx = [];
        for (let r = 0; r < h; r++)
          for (let c = 0; c < w; c++) {
            const k = (tz + r) * t.nx + tx + c;
            const x = t.x0 + (tx + c) * t.cell;
            const z = t.z0 + (tz + r) * t.cell;
            pos.push(x, t.heights[k], z);
            const sx = t.heights[Math.min(k + 1, t.heights.length - 1)] - t.heights[k];
            const sz = t.heights[Math.min(k + t.nx, t.heights.length - 1)] - t.heights[k];
            col.push(...this.#landColour(x, z, t.edge[k], Math.hypot(sx, sz) / t.cell));
            if (r < h - 1 && c < w - 1) {
              const a = r * w + c;
              idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
            }
          }
        this.#add(this.#mesh(pos, idx, mat, null, col), t.x0 + (tx + w / 2) * t.cell, t.z0 + (tz + h / 2) * t.cell, TILE * t.cell * 0.75, true);
      }
  }

  // The land out to the horizon: rings, each wider than the last, tucked under the ground near by.
  #horizon() {
    const t = this.terrain;
    const [cx, cz] = t.mid;
    const A = 144;
    const pos = [];
    const col = [];
    const idx = [];
    const hx = ((t.nx - 1) * t.cell) / 2;
    const hz = ((t.nz - 1) * t.cell) / 2;
    const near = Math.min(hx, hz) - 25;
    let R = 0;
    for (let r = near; r < 6500; r *= 1.09, R++) {
      for (let k = 0; k <= A; k++) {
        const a = (k / A) * Math.PI * 2;
        const x = cx + Math.sin(a) * r;
        const z = cz + Math.cos(a) * r;
        const inside = Math.max(Math.abs(x - cx) - hx, Math.abs(z - cz) - hz) < -2;
        const d = Math.max(30, r - near * 0.6);
        pos.push(x, inside ? t.heightAt(x, z) - 9 : t.natural(x, z, t.pastEdge(x, z).d) - (Math.max(Math.abs(x - cx) - hx, Math.abs(z - cz) - hz) < 6 ? 0.5 : 0), z);
        const c = this.#landColour(x, z, d, 0);
        const f = this.circuit.fields ? Math.min(1, r / 2600) : 0; // (fields blur into one green, and the mountain is forest)
        const far = [0.17, 0.25, 0.14];
        col.push(...c.map((v, q) => v + (far[q] - v) * f));
        if (k < A) {
          const i = R * (A + 1) + k;
          idx.push(i, i + A + 1, i + 1, i + 1, i + A + 1, i + A + 2);
        }
      }
    }
    idx.length = (R - 1) * A * 6;
    const m = this.#mesh(pos, idx, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), null, col);
    m.frustumCulled = false;
    this.scene.add(m);
  }

  // ---- Walls, armco and tyres ----
  #barriers() {
    const concrete = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    addPhotoDetail(concrete, 'concrete_photo.jpg', { size: 1.3 });
    const steel = new THREE.MeshLambertMaterial({ color: 0xb9bdc0, side: THREE.DoubleSide, flatShading: true });
    const post = new THREE.BoxGeometry(0.1, 1, 0.1).translate(0, 0.5, 0);
    const tyre = new THREE.TorusGeometry(0.24, 0.11, 4, 7).rotateX(Math.PI / 2);
    const fc = document.createElement('canvas');
    fc.width = fc.height = 32;
    const g = fc.getContext('2d');
    g.strokeStyle = '#aeb4b8';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(32, 32);
    g.moveTo(32, 0);
    g.lineTo(0, 32);
    g.stroke();
    const ft = new THREE.CanvasTexture(fc);
    ft.wrapS = ft.wrapT = THREE.RepeatWrapping;
    const mesh = new THREE.MeshLambertMaterial({ map: ft, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide });
    const inst = (geo, mat, list, colour, shadow = true) => {
      const m = new THREE.InstancedMesh(geo, mat, list.length);
      const M = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const c = new THREE.Color();
      list.forEach(([x, y, z, sy = 1], k) => {
        m.setMatrixAt(k, M.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, sy, 1)));
        if (colour) m.setColorAt(k, c.setHex(colour(k)));
      });
      m.castShadow = shadow;
      return m;
    };
    const rubber = new THREE.MeshLambertMaterial({ color: 0xffffff });
    for (const run of this.layout.runs)
      for (let a = 0; a < run.pts.length - 1; a += 30) {
        const pts = run.pts.slice(a, a + 31);
        const grp = new THREE.Group();
        const strip = (list, cols, mat, uvs) => {
          // list: for each point, the profile [y, sideways] across; joined into a skin along the run
          const pos = [];
          const col = [];
          const uv = [];
          const idx = [];
          const P = list.length;
          pts.forEach((p, k) => {
            const b = pts[Math.min(pts.length - 1, k + 1)];
            const c = pts[Math.max(0, k - 1)];
            const len = Math.hypot(b[0] - c[0], b[2] - c[2]) || 1;
            const nx = -(b[2] - c[2]) / len;
            const nz = (b[0] - c[0]) / len;
            list.forEach(([y, o], n) => {
              pos.push(p[0] + nx * o, p[1] + y, p[2] + nz * o);
              const v = cols ? cols(n, a + k) : [1, 1, 1];
              col.push(...v);
              uv.push((a + k) * (uvs ?? 1), y * 3);
            });
            if (k < pts.length - 1) for (let n = 0; n < P - 1; n++) {
              const i = k * P + n;
              idx.push(i, i + P, i + 1, i + 1, i + P, i + P + 1);
            }
          });
          const m = this.#mesh(pos, idx, mat, uv, col);
          m.castShadow = true;
          grp.add(m);
        };
        if (run.kind === 'concrete') {
          const w = 0.14;
          const H = run.h;
          // White, scuffed grey low down; the drift walls are striped with rubber.
          strip([[-0.4, w + 0.06], [0.12, w + 0.06], [0.3, w], [H, w], [H, -w], [0.3, -w], [0.12, -w - 0.06], [-0.4, -w - 0.06]], (n, k) => {
            const s = 0.62 + hash(k >> 1, n) * 0.12 - (n === 2 || n === 5 || n === 1 || n === 6 ? 0.22 : 0);
            return run.plain || this.circuit.drift ? [s, s, s * 0.97] : [s * 1.1, s * 1.1, s * 1.08];
          }, concrete);
        } else if (run.kind === 'armco') {
          strip([[0.36, 0], [0.42, 0.07], [0.5, 0.01], [0.6, 0.07], [0.68, 0]], null, steel);
          grp.add(inst(post, steel, pts.filter((p, k) => k % 2 === 0).map((p) => [p[0], p[1] - 0.25, p[2], 0.95])));
        } else {
          // Stacks of old tyres, painted white here and there, close together.
          const list = [];
          for (let k = 0; k < pts.length - 1; k++) {
            const [p, b] = [pts[k], pts[k + 1]];
            const n = Math.max(1, Math.round(Math.hypot(b[0] - p[0], b[2] - p[2]) / 0.68));
            for (let q = 0; q < n; q++) for (let y = 0; y < 4; y++) list.push([p[0] + ((b[0] - p[0]) * q) / n, p[1] + 0.05 + y * 0.22, p[2] + ((b[2] - p[2]) * q) / n]);
          }
          grp.add(inst(tyre, rubber, list, (k) => ((Math.floor(k / 4 / 6) + a) % 4 === 0 ? 0xd8d6cc : (Math.floor(k / 4 / 6) + a) % 4 === 2 ? 0x8f2a22 : 0x1b1b1d), false));
        }
        if (run.fence) {
          strip([[run.h, -0.05], [run.h + 2.2, -0.05]], null, mesh, 6);
          grp.add(inst(post, steel, pts.filter((p, k) => k % 2 === 0).map((p) => [p[0], p[1] + run.h, p[2], 2.25])));
        }
        const m = pts[pts.length >> 1];
        this.#add(grp, m[0], m[2], 36);
      }
  }

  // The start line: a white line and a chequered band, and the grid boxes behind it.
  #line() {
    const road = this.road;
    const i = road.line;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 8;
    const g = c.getContext('2d');
    for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) {
      g.fillStyle = (x + y) % 2 ? '#141414' : '#e8e8e4';
      g.fillRect(x * 4, y * 4, 4, 4);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    const over = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };
    const chequer = new THREE.MeshLambertMaterial({ map: tex, ...over });
    const white = new THREE.MeshLambertMaterial({ color: 0xdcdcd6, ...over });
    const band = (k, a, b, half, mat) => {
      const h = road.heading[k];
      const f = [Math.sin(h) * half, Math.cos(h) * half];
      const P = road.pointAt(k, a, 0.02);
      const Q = road.pointAt(k, b, 0.02);
      const up = -road.grade[k] * half;
      const m = this.#mesh([P[0] - f[0], P[1] - up, P[2] - f[1], Q[0] - f[0], Q[1] - up, Q[2] - f[1], Q[0] + f[0], Q[1] + up, Q[2] + f[1], P[0] + f[0], P[1] + up, P[2] + f[1]], [0, 1, 2, 0, 2, 3], mat, [0, 0, 1, 0, 1, 1, 0, 1]);
      this.scene.add(m);
    };
    band(i, road.l[i] - 0.15, -road.r[i] + 0.15, this.circuit.drift ? 0.2 : 0.55, this.circuit.drift ? white : chequer);
    if (!this.circuit.drift) for (let k = 0; k < 10; k++) {
      const j = i - 5 - k * 4;
      if (j < 1) break;
      const o = k % 2 ? -2.4 : 2.4;
      band(j, o + 1.2, o - 1.2, 0.08, white);
    }
  }

  // ---- What is built round it ----
  // A frame beside the track: x along it, z out from it.
  #beside(side, m, past) {
    const i = this.road.at(m);
    const p = this.road.pointAt(i, side * (this.road.half(i, side) + past));
    const h = this.road.heading[i];
    const g = new THREE.Group();
    g.position.set(p[0], this.terrain.heightAt(p[0], p[2]), p[2]);
    g.rotation.y = Math.atan2(Math.cos(h) * side, -Math.sin(h) * side); // +z points out from the track
    return g;
  }

  #buildings() {
    const def = this.circuit;
    const mats = new Map();
    const lam = (c) => {
      if (!mats.has(c)) mats.set(c, new THREE.MeshLambertMaterial({ color: c }));
      return mats.get(c);
    };
    const box = (g, w, h, d, c, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(c));
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
      return m;
    };
    const lap = this.road.lapLength;
    const person = new THREE.BoxGeometry(0.42, 0.85, 0.3).translate(0, 0.42, 0);
    const head = new THREE.BoxGeometry(0.22, 0.24, 0.22).translate(0, 0.98, 0);
    const flat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    let seed = 0;
    // Stands in blocks 10 m long, so they step round the bends and up the hills with the track.
    for (const s of def.stands) {
      const dir = Math.sign(s.to - s.from);
      for (let m = s.from; dir * (s.to - m) >= 9; m += dir * 10.4) {
        const g = this.#beside(s.side, mod(m + dir * 5, lap), s.off);
        const L = 10;
        const spots = [];
        for (let r = 0; r < s.rows; r++) {
          const y = 0.5 + r * 0.42;
          box(g, L, y + 1.5, 0.85, r % 2 ? 0x9b9d9c : 0xa9aba8, 0, (y - 1.5) / 2, 0.4 + r * 0.85);
          box(g, L - 0.3, 0.06, 0.34, 0x2f5f8f, 0, y + 0.3, 0.55 + r * 0.85);
          for (let k = 0; k < 14; k++) if (hash(seed++, 3) < 0.42) spots.push([(k - 6.5) * 0.7 + hash(seed, 4) * 0.2, y + 0.32, 0.5 + r * 0.85]);
        }
        const D = s.rows * 0.85;
        const top = 0.5 + s.rows * 0.42;
        box(g, L, top + 2.4, 0.15, 0x7f8a92, 0, (top + 0.4) / 2, D + 0.1);
        if (s.roof) {
          const roof = box(g, L + 0.4, 0.14, D + 1.6, 0xd4d7d8, 0, top + 2.6, D / 2 + 0.2);
          roof.rotation.x = -0.1;
          for (const px of [-L / 2 + 0.3, L / 2 - 0.3]) for (const pz of [0.3, D]) box(g, 0.14, top + 3.2, 0.14, 0x8d9498, px, (top + 2.2) / 2, pz);
        }
        const body = new THREE.InstancedMesh(person, flat, spots.length);
        const heads = new THREE.InstancedMesh(head, lam(0xc99a74), spots.length);
        const M = new THREE.Matrix4();
        const c = new THREE.Color();
        spots.forEach((p, k) => {
          M.makeTranslation(...p);
          body.setMatrixAt(k, M);
          heads.setMatrixAt(k, M);
          body.setColorAt(k, c.setHex(SHIRTS[Math.floor(hash(seed + k, 9) * SHIRTS.length)]));
        });
        g.add(body, heads);
        this.standsAt.push([g.position.x, g.position.z]);
        this.#add(this.#bake(g), g.position.x, g.position.z, 12);
      }
    }
    // Pit garages: a row of open shutters under an upper floor of windows.
    for (const p of def.pits) {
      const L = p.to - p.from;
      const g = this.#beside(p.side, mod((p.from + p.to) / 2, lap), p.off);
      const H = 3.6;
      const D = p.deep;
      box(g, L, H + 1, D - 0.5, 0xc9cac6, 0, H / 2 - 0.5, D / 2 + 0.3);
      const n = Math.floor(L / 5);
      for (let k = 0; k < n; k++) {
        const x = (k - (n - 1) / 2) * 5;
        const open = hash(k, 21) < 0.55;
        box(g, 4.1, open ? 2.9 : 2.95, 0.1, open ? 0x1d1f22 : 0x8fa0a8, x, 1.45, 0.02);
        box(g, 0.5, 0.36, 0.06, 0xf0efe8, x, 3.25, 0);
      }
      if (p.floors > 1) {
        box(g, L, 0.25, D + 2.6, 0xe4e4df, 0, H + 0.1, D / 2 - 1);
        box(g, L - 6, 2.7, D - 1.5, 0xb9bdbd, 0, H + 1.5, D / 2 + 0.6);
        box(g, L - 7, 1.3, 0.08, 0x26323c, 0, H + 1.65, 1.3);
        box(g, L, 0.2, D + 1.4, 0x6d747a, 0, H + 2.95, D / 2);
        for (let k = 0; k <= n; k++) box(g, 0.06, 1, 0.06, 0xd8d8d2, (k - n / 2) * 5, H + 0.7, -2.2);
        box(g, L, 0.05, 0.06, 0xd8d8d2, 0, H + 1.2, -2.2);
      } else box(g, L + 0.8, 0.2, D + 1.4, 0x5d6d62, 0, H + 0.1, D / 2 - 0.2);
      this.#add(this.#bake(g), g.position.x, g.position.z, L / 2 + 8);
    }
    // The control tower: glass all round the top.
    for (const w of def.towers) {
      const g = this.#beside(w.side, mod(w.at, lap), w.off);
      const F = def.drift ? 1 : 3;
      box(g, 5.4, F * 3 + 1, 5, 0xd3d3cd, 0, (F * 3 - 1) / 2, 2.6);
      for (let k = 1; k < F; k++) box(g, 3.6, 1, 0.06, 0x2a3640, 0, k * 3 - 1.3, 0.09);
      box(g, 6, 1.5, 5.6, 0x24303a, 0, F * 3 + 0.85, 2.6);
      box(g, 6.5, 0.22, 6.1, 0xe2e2dc, 0, F * 3 + 1.7, 2.6);
      box(g, 6.2, 0.35, 5.8, 0xc8c8c2, 0, F * 3 + 0.05, 2.6);
      this.#add(this.#bake(g), g.position.x, g.position.z, 9);
    }
    // Cars in the paddock, and canopies.
    for (const c of def.cars)
      for (let k = 0; k < c.n; k++) {
        if (hash(k, 31) < 0.15) continue;
        const g = this.#beside(c.side, mod(c.from + ((c.to - c.from) * (k + 0.5)) / c.n, lap), c.off);
        const car = parkedCar(Math.floor(hash(k, 33) * 6));
        car.rotation.y = hash(k, 34) < 0.3 ? Math.PI : 0;
        this.#bake(car);
        g.add(car);
        this.#add(this.#bake(g), g.position.x, g.position.z, 4);
      }
    for (const t of def.tents)
      for (let k = 0; k < t.n; k++) {
        const g = this.#beside(t.side, mod(t.from + ((t.to - t.from) * (k + 0.5)) / t.n, lap), t.off);
        const top = new THREE.Mesh(new THREE.ConeGeometry(2.5, 0.9, 4).rotateY(Math.PI / 4), lam([0xe9e7de, 0x2f5f8f, 0xb03a2c, 0xe9e7de][k % 4]));
        top.position.y = 2.75;
        top.castShadow = true;
        g.add(top);
        for (const x of [-1.6, 1.6]) for (const z of [-1.6, 1.6]) box(g, 0.06, 2.4, 0.06, 0xc8c8c4, x, 1.15, z);
        box(g, 2.2, 0.75, 0.7, 0x4a4e52, 0, 0.37, 0.8);
        this.#add(this.#bake(g), g.position.x, g.position.z, 5);
      }
  }

  // Is (x, z) too near something built? (kept clear of trees)
  #built(x, z) {
    for (const c of this.chunks) if (!c.ground && c.r <= 80 && c.built !== false && Math.hypot(c.x - x, c.z - z) < Math.min(c.r, 40) * 0.75 + 4 && !c.group.isMesh && this.solid.has(c.group)) return true;
    return false;
  }

  #trees() {
    const t = this.terrain;
    const T = this.circuit.trees;
    this.solid = new Set(this.chunks.filter((c) => !c.ground && !c.group.isMesh).map((c) => c.group));
    // (barriers aren't in the way: only what stands past them)
    const near = { spruce: [], broad: [] };
    const far = [];
    const step = 7;
    // Is it inside the lap?
    const { x: X, z: Z } = this.road.base;
    const inside_ = (x, z) => {
      let odd = false;
      for (let i = 0, j = X.length - 1; i < X.length; j = i++) if (Z[i] > z !== Z[j] > z && x < ((X[j] - X[i]) * (z - Z[i])) / (Z[j] - Z[i]) + X[i]) odd = !odd;
      return odd;
    };
    const W = (t.nx - 1) * t.cell;
    const H = (t.nz - 1) * t.cell;
    const out = this.circuit.fields ? 0 : 150;
    const base = Math.min(...this.road.base.y);
    for (let a = -out; a < H + out; a += step)
      for (let b = -out; b < W + out; b += step) {
        const x = t.x0 + b + hash(a, b) * step;
        const z = t.z0 + a + hash(b, a + 3) * step;
        const d = t.pastEdge(x, z).d;
        if (d < (T.infield ?? T.from) || (d < T.from && !inside_(x, z))) continue;
        const thick = T.density * (this.circuit.fields ? (noise2(x / 70, z / 70) > 0.62 ? 3 : 0.35) : 0.75 + 0.5 * noise2(x / 40, z / 40));
        if (hash(x, z) > thick) continue;
        if (this.keep.some((k) => (k[0] - x) ** 2 + (k[1] - z) ** 2 < (k[2] + 2) ** 2)) continue;
        if (d < 45 && !this.circuit.raceDay && this.#built(x, z)) continue;
        const inside = x > t.x0 + 2 && x < t.x0 + W - 2 && z > t.z0 + 2 && z < t.z0 + H - 2;
        const y = inside ? t.heightAt(x, z) : t.natural(x, z, d) - 0.5;
        void base;
        const kind = T.kinds[noise2(x / 55 + 9, z / 55) + (hash(z, x) - 0.5) * 0.5 > 0.5 ? T.kinds.length - 1 : 0];
        const h = (kind === 'spruce' ? 12 : 8) + hash(x + 1, z) * 8;
        if (d < 55) near[kind].push([x, y, z, h]);
        else far.push([x, y, z, h, kind]);
        if (hash(x, z + 2) < 0.12) this.mapTrees.push([x, z, 0]);
      }
    const M = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Color();
    // In squares, so what is out of sight isn't drawn.
    const squares = (list, size, make) => {
      const by = new Map();
      for (const p of list) {
        const k = `${Math.floor(p[0] / size)},${Math.floor(p[2] / size)}`;
        if (!by.has(k)) by.set(k, []);
        by.get(k).push(p);
      }
      for (const l of by.values()) {
        const g = make(l);
        this.#add(g, l.reduce((s, p) => s + p[0], 0) / l.length, l.reduce((s, p) => s + p[2], 0) / l.length, size * 0.75);
      }
    };
    const set = (mesh, l, scale, tint) => {
      l.forEach(([x, y, z, h, kind], k) => {
        q.setFromAxisAngle(up, hash(x, z) * 6.28);
        mesh.setMatrixAt(k, M.compose(new THREE.Vector3(x, y - 0.2, z), q, new THREE.Vector3(...scale(h, x, z, kind))));
        if (tint) mesh.setColorAt(k, tint(x, z, kind));
      });
      mesh.castShadow = !!tint;
      return mesh;
    };
    const cone = new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0);
    const blob = new THREE.IcosahedronGeometry(1, 0).translate(0, 0.9, 0);
    const plain = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    // The near trees get simple stand-ins too, shown when they're a way off (see #lod).
    const both = (g, simple) => {
      simple.visible = simple.castShadow = false;
      g.userData.lod = [g.children.slice(), simple];
      g.add(simple);
      return g;
    };
    const trunk = new THREE.MeshLambertMaterial({ vertexColors: true, color: 0x8a6f55 });
    const needle = foliageMaterial(needleTexture());
    const leaf = foliageMaterial(leafTexture());
    const sc = spruceCrown().translate(0, 0, 0);
    const st = coniferTrunk();
    const green = (r, g, b) => (x, z) => c.setRGB(...[r, g, b].map((v) => v * (0.75 + noise2(x * 3, z * 3) * 0.5)));
    squares(near.spruce, 60, (l) => {
      const g = new THREE.Group();
      g.add(set(new THREE.InstancedMesh(st, trunk, l.length), l, (h) => [1, h * 0.5, 1]));
      g.add(set(new THREE.InstancedMesh(sc, needle, l.length), l.map(([x, y, z, h]) => [x, y + h * 0.16, z, h]), (h) => [h * 0.2, h * 0.84, h * 0.2], green(0.1, 0.2, 0.11)));
      return both(g, set(new THREE.InstancedMesh(cone, plain, l.length), l, (h) => [h * 0.21, h, h * 0.21], green(0.075, 0.15, 0.085)));
    });
    const bt = broadTrunk(5);
    const bc = broadCrown(5);
    squares(near.broad, 60, (l) => {
      const g = new THREE.Group();
      g.add(set(new THREE.InstancedMesh(bt, trunk, l.length), l, (h) => [h, h, h]));
      g.add(set(new THREE.InstancedMesh(bc, leaf, l.length), l, (h) => [h, h, h], green(0.17, 0.3, 0.1)));
      return both(g, set(new THREE.InstancedMesh(blob, plain, l.length), l, (h) => [h * 0.36, h * 0.5, h * 0.36], green(0.13, 0.23, 0.08)));
    });
    squares(far.filter((p) => p[4] === 'spruce'), 130, (l) => set(new THREE.InstancedMesh(cone, plain, l.length), l, (h) => [h * 0.21, h, h * 0.21], green(0.075, 0.15, 0.085)));
    squares(far.filter((p) => p[4] !== 'spruce'), 130, (l) => set(new THREE.InstancedMesh(blob, plain, l.length), l, (h) => [h * 0.36, h * 0.5, h * 0.36], green(0.13, 0.23, 0.08)));
  }

  // Floodlights: tall poles outside the barrier, for night driving.
  #lights() {
    const road = this.road;
    const def = this.circuit;
    const steel = new THREE.MeshLambertMaterial({ color: 0x8b9094 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff6e2 });
    const glow = softTexture([255, 236, 200], [[0, 0.9], [0.12, 0.4], [0.35, 0.1], [1, 0]]);
    const every = def.drift ? 21 : 34; // samples
    for (let i = Math.round(every / 2); i < road.lap; i += every) {
      const side = def.outer;
      const off = this.layout.wallAt[side][i];
      if (!off) continue;
      const p = road.pointAt(i, side * (off + 1.4));
      const y = this.terrain.heightAt(p[0], p[2]);
      const H = 10;
      const aim = road.pointAt(i, 0);
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.15, H + 1, 7), steel);
      pole.position.y = H / 2 - 0.5;
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 0.3), lampMat);
      head.position.y = H;
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      halo.scale.set(7, 7, 1);
      halo.position.y = H;
      g.add(pole, head, halo);
      g.position.set(p[0], y, p[2]);
      g.rotation.y = Math.atan2(aim[0] - p[0], aim[2] - p[2]);
      pole.castShadow = true;
      this.lampGlows.push(halo);
      this.lampSpots.push({ pos: [p[0], y + H, p[2]], aim });
      this.#add(g, p[0], p[2], 6);
    }
    this.lampLights = [];
    for (let k = 0; k < 2; k++) {
      const l = new THREE.SpotLight(0xfff0d8, 0, 48, 0.95, 0.9, 1.6);
      this.scene.add(l, l.target);
      this.lampLights.push(l);
    }
  }

  setTime(preset) {
    ROAD_WET.value = preset.wet ? 1 : 0;
    for (const o of this.lampGlows) o.visible = preset.lights;
    this.lampsOn = !!preset.lights;
    this.dayMat?.color.setScalar(preset.lights ? 1 : 0.4); // (windows, drinks machines)
  }

  update(cam, detailRange, groundRange = detailRange) {
    const near = this.lampSpots.map((p) => [p, (p.pos[0] - cam.x) ** 2 + (p.pos[2] - cam.z) ** 2]).sort((a, b) => a[1] - b[1]);
    this.lampLights.forEach((l, k) => {
      l.visible = !!this.lampsOn; // (even a dark light costs every pixel)
      const hit = near[k];
      if (!hit || !this.lampsOn) {
        l.intensity = 0;
        return;
      }
      l.position.set(...hit[0].pos);
      l.target.position.set(...hit[0].aim);
      l.intensity = 620 * Math.min(1, Math.max(0, (160 - Math.sqrt(hit[1])) / 50));
    });
    for (const c of this.chunks) {
      const lim = (c.ground ? groundRange : detailRange) + c.r;
      const d2 = (c.x - cam.x) ** 2 + (c.z - cam.z) ** 2;
      c.group.visible = d2 < lim * lim;
      if (c.group.userData.lod) c.near = d2 < (95 * this.treeDetail + c.r * 0.5) ** 2;
    }
    this.#lod(null);
  }

  // Full trees near by, stand-ins further off (or, for the tiny reflections, everywhere).
  #lod(simple) {
    for (const c of this.chunks) {
      const lod = c.group.userData.lod;
      if (!lod || !c.group.visible) continue;
      const near = !simple && c.near;
      if (lod[1].visible === !near) continue;
      for (const o of lod[0]) o.visible = near;
      lod[1].visible = !near;
    }
  }
}
