// Solo Drive's ghost: your best timed run down each road, in each car, kept on the device and
// raced as a see-through car the next time you cross the start line. The HUD shows how far ahead
// (green, -) or behind (red, +) of it you are at this point of the road.
import { saveKey } from './profile.js';
import * as THREE from 'three';
import { ghostModel } from './race.js';

const KEY = saveKey('touge.soloGhosts.v1');
const DT = 0.15; // seconds between samples
const KEEP = 8; // ghosts kept (the most recent roads and cars)

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}
function save(all) {
  const keys = Object.keys(all).sort((a, b) => (all[b].at || 0) - (all[a].at || 0));
  for (const k of keys.slice(KEEP)) delete all[k];
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // (storage full: the ghost lasts for this visit)
  }
}

export class SoloGhost {
  // key: which road and car; look(): the car's setup, for the see-through copy
  constructor(scene, key, look) {
    this.scene = scene;
    this.key = key;
    this.look = look;
    this.all = load();
    this.model = null;
    this.samples = null;
    this.acc = 0;
    this.idx = 0;
    this.on = true;
  }

  get best() {
    return this.all[this.key]?.best ?? null;
  }

  // Crossing the start line: show the best run's ghost (if there is one) and start recording.
  start() {
    this.samples = [];
    this.acc = DT;
    this.idx = 0;
    const g = this.all[this.key];
    if (this.on && g?.ghost?.length) {
      if (!this.model) {
        this.model = ghostModel(g.look || {});
        this.scene.add(this.model.root);
      }
      this.model.root.visible = true;
    } else if (this.model) this.model.root.visible = false;
  }

  // Each step of a timed run: time, where the car is, and how far down the road.
  record(dt, time, body, s) {
    if (!this.samples) return;
    this.acc += dt;
    if (this.acc < DT) return;
    this.acc = 0;
    const p = body.translation();
    const r = body.rotation();
    const f = (v) => Math.round(v * 100) / 100;
    const q = (v) => Math.round(v * 1000) / 1000;
    this.samples.push([f(time), f(p.x), f(p.y), f(p.z), q(r.x), q(r.y), q(r.z), q(r.w), Math.round(s)]);
  }

  // Over the line: keep this run if it's the best.
  finish(time) {
    const best = this.best == null || time < this.best;
    if (best && this.samples?.length > 10) {
      this.all[this.key] = { best: time, ghost: this.samples, look: this.look?.() || {}, at: Date.now() };
      save(this.all);
    }
    this.stop();
    return best;
  }

  // Run cancelled or finished: the ghost goes.
  stop() {
    this.samples = null;
    if (this.model) this.model.root.visible = false;
  }

  // Each frame of a timed run.
  render(time) {
    const d = this.all[this.key]?.ghost;
    if (!this.model?.root.visible || !d?.length) return;
    while (this.idx < d.length - 2 && d[this.idx + 1][0] < time) this.idx++;
    const a = d[this.idx];
    const b = d[Math.min(d.length - 1, this.idx + 1)];
    const f = b[0] > a[0] ? Math.min(1, Math.max(0, (time - a[0]) / (b[0] - a[0]))) : 0;
    const root = this.model.root;
    root.position.set(a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f);
    root.quaternion.slerpQuaternions(new THREE.Quaternion(a[4], a[5], a[6], a[7]), new THREE.Quaternion(b[4], b[5], b[6], b[7]), f);
    if (time > d[d.length - 1][0] + 1) root.visible = false;
  }

  // Ahead (-) or behind (+) the best run at this point of the road, in seconds.
  delta(time, s) {
    const d = this.all[this.key]?.ghost;
    if (!this.samples || !d?.length) return null;
    let lo = 0;
    let hi = d.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (d[mid][8] < s) lo = mid + 1;
      else hi = mid;
    }
    if (lo >= d.length - 1 && d[lo][8] < s) return null;
    return time - d[lo][0];
  }
}
