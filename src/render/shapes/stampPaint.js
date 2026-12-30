// STAMP: photos laid on a car's paint (the Car Builder's STAMP mode). A stamp is kept in the
// drawing with the brush strokes (paintLayer.js), in the order they were put on, so DRAW can paint
// over a photo or rub bits of it out.
//
// A stamp: { pic: the picture (a data: URL), p: its middle on the body, n: which way the body faces
//   there, w, h: size in metres, t: turned, degrees clockwise, f: 1 flipped, o: 0..1 how solid,
//   m: 0 one side only | 1 the other side too, as its mirror image | 2 the other side too, but still
//   the right way round (words) }
import { VIEWS, RANGE, PX_PER_M as S, viewWeights, pixel } from './paintLayer.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((v) => v / l);
};
const flipX = (a) => [-a[0], a[1], a[2]];

// The way up on a surface facing n: the sky, or for the top of the car its left (the nose is then
// to the left, as in the builder's TOP view). a is across to the right, b is up.
export function axesOf(n) {
  const up = n[1] > 0.75 ? [-1, 0, 0] : [0, 1, 0];
  const k = dot(up, n);
  const b = unit(up.map((v, i) => v - n[i] * k));
  return { a: cross(b, n), b };
}

// Everywhere a stamp goes: { p, n, r, d }: its middle, facing, and which way the picture's right and
// down run over the body (of length 1).
export function placings(st) {
  const { a, b } = axesOf(st.n);
  const [c, s] = [Math.cos((st.t * Math.PI) / 180), Math.sin((st.t * Math.PI) / 180)];
  const r = a.map((v, i) => (v * c - b[i] * s) * (st.f ? -1 : 1));
  const d = a.map((v, i) => -v * s - b[i] * c);
  const out = [{ p: st.p, n: st.n, r, d }];
  // (one across the middle of the car is its own other side)
  if (st.m && (Math.abs(st.p[0]) > 0.02 || Math.abs(st.n[0]) > 0.3)) {
    const q = flipX(r);
    out.push({ p: flipX(st.p), n: flipX(st.n), r: st.m === 2 ? q.map((v) => -v) : q, d: flipX(d) });
  }
  return out;
}

// The same stamp, described from its copy on the other side.
export function fromOtherSide(st) {
  return { ...st, p: flipX(st.p), n: flipX(st.n), t: -st.t, f: st.m === 2 ? st.f : st.f ? 0 : 1 };
}

// ---------- Pictures, loaded once each ----------
const pics = new Map(); // url -> { img, ok, wait: [] }
function picOf(url) {
  let q = pics.get(url);
  if (!q) {
    q = { img: null, ok: false, wait: new Set() };
    pics.set(url, q);
    if (typeof Image !== 'undefined') {
      q.img = new Image();
      q.img.onload = () => {
        q.ok = true;
        for (const f of q.wait) f();
        q.wait.clear();
      };
      q.img.onerror = () => q.wait.clear();
      q.img.src = url;
    }
  }
  return q;
}
// Pictures take a moment to open: redraw is called as each one that isn't open yet arrives.
export function whenStampsLoad(strokes, redraw) {
  for (const url of new Set((strokes || []).filter((s) => s.pic).map((s) => s.pic))) {
    const q = picOf(url);
    if (!q.ok) q.wait.add(redraw);
  }
}

// Lay a stamp on the drawing: in each of its flat pictures of the car that shows the spot.
export function drawStamp(ctx, st) {
  const q = picOf(st.pic);
  if (!q.ok) return;
  for (const { p, n, r, d } of placings(st)) {
    const w = viewWeights(n);
    VIEWS.forEach((vw, i) => {
      if (w[i] < 0.12) return;
      const [u, v] = [vw.u, vw.v];
      const m = [r[u] * S, -r[v] * S, d[u] * S, -d[v] * S];
      if (Math.abs(m[0] * m[3] - m[1] * m[2]) < S * S * 0.02) return; // edge on
      const wide = (RANGE[u][1] - RANGE[u][0]) * S;
      const tall = (RANGE[v][1] - RANGE[v][0]) * S;
      ctx.save();
      ctx.beginPath();
      ctx.rect(vw.x0, vw.y0, wide, tall);
      ctx.clip();
      ctx.globalAlpha = st.o ?? 1;
      ctx.imageSmoothingQuality = 'high';
      ctx.transform(...m, ...pixel(vw, p));
      ctx.drawImage(q.img, -st.w / 2, -st.h / 2, st.w, st.h);
      ctx.restore();
    });
  }
}
