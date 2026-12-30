// What's painted on and knocked into a car: the livery (stripes, two-tone, a screen banner,
// stickers) and the damage (scrapes, scuffs and dents), drawn together on the car's paint layer
// (the five views of the car from paintLayer.js) over any drawing it was built with.
import * as THREE from 'three';
import { VIEWS, RANGE, PX_PER_M as S, ATLAS_W, ATLAS_H, pixel, drawStroke, addPaintLayer } from './shapes/paintLayer.js';
import { whenStampsLoad } from './shapes/stampPaint.js';

// View indices: 0 left side, 1 right side, 2 top, 3 front, 4 back.
const LEFT = 0;
const RIGHT = 1;
const TOP = 2;
const FRONT = 3;
const BACK = 4;

// The rectangle of car space [u0, u1] x [v0, v1] (in that view's own across / down coordinates)
// as pixels in its picture, clipped to the picture.
function rect(ctx, vi, u0, u1, v0, v1) {
  const vw = VIEWS[vi];
  const p = [0, 0, 0];
  p[vw.u] = Math.min(u0, u1);
  p[vw.v] = Math.max(v0, v1);
  const [x0, y0] = pixel(vw, p);
  p[vw.u] = Math.max(u0, u1);
  p[vw.v] = Math.min(v0, v1);
  const [x1, y1] = pixel(vw, p);
  ctx.save();
  ctx.beginPath();
  ctx.rect(vw.x0, vw.y0, vw.u === 2 ? (RANGE[2][1] - RANGE[2][0]) * S : (RANGE[0][1] - RANGE[0][0]) * S, vw.v === 0 ? (RANGE[0][1] - RANGE[0][0]) * S : (RANGE[1][1] - RANGE[1][0]) * S);
  ctx.clip();
  ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
  ctx.restore();
}

// Livery pieces: pick any mix. Stripes take the stripe colour, panels the second colour.
export const STRIPES = [
  ['twin', 'Twin stripes'],
  ['center', 'Centre stripe'],
  ['side', 'Side stripe'],
];
export const TONES = [
  ['roof', 'Roof'],
  ['hood', 'Bonnet'],
  ['lower', 'Lower body'],
];
// The pieces a setup has (also reads the older one-of-each settings).
export function liveryOf(t) {
  if (Array.isArray(t.livery)) return t.livery;
  const out = [];
  if (t.stripes && t.stripes !== 'none' && t.stripes !== 'pin') out.push(t.stripes);
  if (t.twoTone && t.twoTone !== 'none') out.push(t.twoTone);
  return out;
}
export const BANNERS = [
  ['none', 'None'],
  ['dark', 'Dark'],
  ['white', 'White'],
];

export function hasLivery(t) {
  return liveryOf(t).length > 0 || (t.banner && t.banner !== 'none');
}

// The screen banner: the only thing drawn on the glass.
function drawBanner(ctx, t, glass) {
  if (!t.banner || t.banner === 'none') return;
  const X = RANGE[0];
  ctx.fillStyle = t.banner === 'dark' ? 'rgba(18,20,24,0.94)' : 'rgba(240,240,236,0.96)';
  rect(ctx, FRONT, X[0], X[1], glass.y - 0.12, glass.y + 0.02);
  rect(ctx, TOP, glass.z0 - 0.02, glass.z0 + 0.16, X[0], X[1]);
}

// The livery on the paint, on a cleared atlas. `glass` is the screen's top edge: { y, z0, z1 }.
function drawLivery(ctx, t, glass) {
  const X = RANGE[0];
  const Y = RANGE[1];
  const Z = RANGE[2];
  const stripeCol = t.stripeColor || '#111111';
  const toneCol = t.toneColor || '#111111';
  const has = new Set(liveryOf(t));
  // Panels first (stripes go over them).
  ctx.fillStyle = toneCol;
  if (has.has('lower')) for (const vi of [LEFT, RIGHT]) rect(ctx, vi, Z[0], Z[1], Y[0], 0.62);
  if (has.has('lower')) for (const vi of [FRONT, BACK]) rect(ctx, vi, X[0], X[1], Y[0], 0.5);
  if (has.has('roof')) rect(ctx, TOP, glass.z0 - 0.05, glass.roofRear, X[0], X[1]);
  if (has.has('hood')) rect(ctx, TOP, glass.z1 + 0.04, Z[1], X[0], X[1]);
  ctx.fillStyle = stripeCol;
  const over = (x0, x1) => {
    rect(ctx, TOP, Z[0], Z[1], x0, x1);
    rect(ctx, FRONT, x0, x1, Y[0], Y[1]);
    rect(ctx, BACK, x0, x1, Y[0], Y[1]);
  };
  if (has.has('twin')) {
    over(0.09, 0.25);
    over(-0.25, -0.09);
  }
  if (has.has('center')) over(-0.16, 0.16);
  if (has.has('side'))
    for (const vi of [LEFT, RIGHT]) {
      rect(ctx, vi, Z[0], Z[1], 0.6, 0.67);
      rect(ctx, vi, Z[0], Z[1], 0.69, 0.705);
    }
}

// One car's decals: owns the atlas, puts it on the car's paint and glass, redraws on change.
export class Decals {
  constructor(model) {
    this.model = model;
    this.canvas = document.createElement('canvas');
    this.canvas.width = ATLAS_W;
    this.canvas.height = ATLAS_H;
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.flipY = false;
    this.tex.premultiplyAlpha = true;
    this.tex.generateMipmaps = false;
    this.tex.minFilter = THREE.LinearFilter;
    addPaintLayer(model.paintMat, this.tex);
    // The glass gets its own (mostly empty) picture: only the screen banner goes on it.
    this.glassCanvas = document.createElement('canvas');
    this.glassCanvas.width = ATLAS_W;
    this.glassCanvas.height = ATLAS_H;
    this.glassCtx = this.glassCanvas.getContext('2d');
    this.glassTex = new THREE.CanvasTexture(this.glassCanvas);
    this.glassTex.colorSpace = THREE.SRGBColorSpace;
    this.glassTex.flipY = false;
    this.glassTex.premultiplyAlpha = true;
    this.glassTex.generateMipmaps = false;
    this.glassTex.minFilter = THREE.LinearFilter;
    addPaintLayer(model.glassMat, this.glassTex);
    this.glass = model.glassEdge();
    this.look = null;
    this.damage = null;
    // Photos stamped on the car take a moment to open.
    whenStampsLoad(model.designStrokes, () => {
      this.bannerKey = null;
      this.draw();
    });
  }

  // Redraw everything: the car's own drawing, the livery, then the damage on top.
  draw(look = this.look, damage = this.damage) {
    this.look = look;
    this.damage = damage;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (const s of this.model.designStrokes || []) drawStroke(ctx, s);
    if (look) drawLivery(ctx, look, this.glass);
    for (const s of damage?.strokes || []) drawStroke(ctx, s);
    this.tex.needsUpdate = true;
    const bannerKey = look ? `${look.banner}` : '';
    if (bannerKey !== this.bannerKey) {
      this.bannerKey = bannerKey;
      this.glassCtx.clearRect(0, 0, this.glassCanvas.width, this.glassCanvas.height);
      // (a built car's drawing goes over its windows too, as it does in the builder)
      for (const s of this.model.designStrokes || []) drawStroke(this.glassCtx, s);
      if (look) drawBanner(this.glassCtx, look, this.glass);
      this.glassTex.needsUpdate = true;
    }
  }
}
