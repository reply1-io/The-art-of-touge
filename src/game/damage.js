// Scrapes and dents that stay on your car (per car, saved) until it's repaired in the garage.
//
// Hits come in as contact points in car space (x left, y up from the ground, z forward), with
// how hard and which way the car was moving against what it touched. A brush along a rail leaves
// bright scratches through the paint and a dark scuff of rail paint and rubber; a proper hit
// leaves a dent (the panel pushed in) with scratches round it.

const MAX_STROKES = 220;
const MAX_DENTS = 24;

export class Damage {
  constructor(carId) {
    this.key = `touge.damage.${carId}`;
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(this.key) || 'null');
    } catch {
      saved = null;
    }
    this.strokes = saved?.strokes || [];
    this.dents = saved?.dents || [];
    this.dirty = false;
    this.saveTimer = 0;
  }

  get count() {
    return this.dents.length + Math.ceil(this.strokes.length / 3);
  }

  // What a repair costs: a little for scrapes, more for each dent.
  get repairCost() {
    if (!this.strokes.length && !this.dents.length) return 0;
    return Math.round((60 + this.strokes.length * 4 + this.dents.reduce((a, d) => a + 120 + d.s * 280, 0)) / 10) * 10;
  }

  // Which way the body faces at a point on it (roughly: the side, end or top it's on).
  static normal(p) {
    const ax = Math.abs(p[0]) / 0.85;
    const az = Math.abs(p[2]) / 2.15;
    if (p[1] > 1.15 && ax < 0.8 && az < 0.8) return [0, 1, 0];
    return ax >= az ? [Math.sign(p[0]) || 1, 0, 0] : [0, 0, Math.sign(p[2]) || 1];
  }

  // A scrape: the paint scored along `dir` (car space, unit) at p, `len` metres, strength 0..1.
  scrape(p, dir, len, strength) {
    const n = Damage.normal(p);
    // Keep it on the body's surface plane (slide along the side, not into it).
    const d = [dir[0] * (1 - Math.abs(n[0])), dir[1] * 0.2, dir[2] * (1 - Math.abs(n[2]))];
    const dl = Math.hypot(...d) || 1;
    const u = d.map((x) => x / dl);
    const at = (t, off) => [p[0] + u[0] * t + (n[0] ? 0 : off * 0), p[1] + off, p[2] + u[2] * t, ...n];
    const L = Math.min(1.2, len);
    // A dark scuff under it all.
    this.#add({ c: '#2a2b2e', r: 0.03 + strength * 0.03, h: 0, d: [at(0, 0), at(L, 0)] });
    // Bright scratches through to the primer, a few lines side by side.
    const lines = 1 + Math.round(strength * 3);
    for (let k = 0; k < lines; k++) {
      const off = (k - (lines - 1) / 2) * 0.018 + (Math.random() - 0.5) * 0.01;
      const a = Math.random() * 0.15 * L;
      this.#add({ c: k % 2 ? '#d9d9d2' : '#b9bcbf', r: 0.0035 + Math.random() * 0.003, h: 1, d: [at(a, off), at(L - Math.random() * 0.15 * L, off + (Math.random() - 0.5) * 0.02)] });
    }
    this.dirty = true;
  }

  // A dent at p, strength 0..1: the panel pushed in, a crumple of shadow, scratches round it.
  dent(p, strength) {
    const n = Damage.normal(p);
    const s = Math.max(0.2, Math.min(1, strength));
    // Merge with a dent close by (the same knock again makes it worse, not a new one).
    const near = this.dents.find((d) => Math.hypot(d.p[0] - p[0], d.p[1] - p[1], d.p[2] - p[2]) < 0.25);
    if (near) near.s = Math.min(1, near.s + s * 0.5);
    else this.dents.push({ p: p.map((x) => +x.toFixed(3)), n, s: +s.toFixed(2) });
    if (this.dents.length > MAX_DENTS) this.dents.shift();
    const q = [...p, ...n];
    this.#add({ c: '#000000', r: 0.08 + s * 0.12, h: 0, d: [q, q] });
    this.#add({ c: '#3a3b3e', r: 0.05 + s * 0.06, h: 0, d: [q, q] });
    for (let k = 0; k < 3; k++) {
      const a = Math.random() * Math.PI * 2;
      const r0 = 0.04 + Math.random() * 0.08;
      const r1 = r0 + 0.06 + s * 0.12;
      const pt = (r) => (n[0] ? [p[0], p[1] + Math.sin(a) * r, p[2] + Math.cos(a) * r, ...n] : n[2] ? [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r, p[2], ...n] : [p[0] + Math.cos(a) * r, p[1], p[2] + Math.sin(a) * r, ...n]);
      this.#add({ c: '#c9cbc8', r: 0.004, h: 1, d: [pt(r0), pt(r1)] });
    }
    this.dirty = true;
  }

  #add(stroke) {
    stroke.d = stroke.d.map((pt) => pt.map((x) => +x.toFixed(3)));
    this.strokes.push(stroke);
    if (this.strokes.length > MAX_STROKES) this.strokes.splice(0, this.strokes.length - MAX_STROKES);
  }

  repair() {
    this.strokes = [];
    this.dents = [];
    this.dirty = true;
    this.save();
  }

  save() {
    try {
      localStorage.setItem(this.key, JSON.stringify({ strokes: this.strokes, dents: this.dents }));
    } catch {
      // (Storage full or off: the damage just won't outlast the session.)
    }
  }
}
