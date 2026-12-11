// Builds the E30 M3's box flares as Car Builder parts and writes them into "My M3".
// Each flare: a side-view slab (its outline drawn around the wheel arch) standing out from the
// body, with a 45-degree chamfer along its top crease and its door-side edge, the way the real
// M3's wings and quarters step out. Run: node scratch/m3flares.mjs
import fs from 'node:fs';

const FILE = new URL('../src/builder/myM3.js', import.meta.url);
const src = fs.readFileSync(FILE, 'utf8');
const design = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));

// ---- Measurements (metres; x out from the centre, y up from the ground, z forward) ----
const BODY = 0.82; // the E30 body side
const OUT = Number(process.env.OUT || 0.85); // flare face: 1,690 mm across (M3: 1,680 body + lip)
const INNER = 0.79; // slab's inner face, buried in the body
const ARCH_Y = 0.305; // wheel centre height
const ARCH_R = Number(process.env.ARCH_R || 0.38); // arch opening (body's own is 0.37)
const F = { axle: 1.28, front: 1.77, back: 0.78, bottom: 0.218, topFront: 0.72, topBack: 0.75, frontBottom: 0.26 };
const R = { axle: -1.29, front: -0.68, back: -1.94, bottom: 0.213, top: 0.755 };

const r3 = (v) => Math.round(v * 1000) / 1000;
// The arch as points from the back intersection with y = bottom, over the top, to the front one.
function arch(axle, bottom, fromFront) {
  const dy = bottom - ARCH_Y;
  const half = Math.acos(Math.max(-1, Math.min(1, dy / ARCH_R))); // angle from straight up... computed below
  const a0 = Math.atan2(dy, -Math.sqrt(ARCH_R * ARCH_R - dy * dy)); // rear (z < axle) point
  const a1 = Math.atan2(dy, Math.sqrt(ARCH_R * ARCH_R - dy * dy)); // front point
  void half;
  const pts = [];
  const N = 28;
  // From the rear point, up over the top (angle decreasing from a0 ~ 180+ to a1 ~ -0).
  let start = a0 < 0 ? a0 + 2 * Math.PI : a0;
  for (let k = 0; k <= N; k++) {
    const a = start + ((a1 - start) * k) / N;
    pts.push([axle + Math.cos(a) * ARCH_R, ARCH_Y + Math.sin(a) * ARCH_R]);
  }
  return fromFront ? pts.reverse() : pts;
}

// A side slab from an outline of [z, y] points.
function slab(outline, extra = {}) {
  const zs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const zc = (Math.min(...zs) + Math.max(...zs)) / 2;
  const yc = (Math.min(...ys) + Math.max(...ys)) / 2;
  const t = OUT - INNER;
  return {
    type: 'sketch',
    view: 'side',
    o: outline.map(([z, y]) => [r3(z - zc), r3(y - yc)]),
    p: [r3(INNER + t / 2), r3(yc), r3(zc)],
    s: [r3(t), 1, 1],
    r: [0, 0, 0],
    mat: 'paint',
    mirror: true,
    d: 1,
    tag: 'm3flare',
    ...extra,
  };
}

// The 45-degree chamfer along a top crease, from z0 to z1 at heights y0 (at z0) and y1.
function topChamfer(z0, y0, z1, y1) {
  const len = Math.hypot(z1 - z0, y1 - y0);
  // Rotating about x by +a lowers the front (+z) end: sin a = (y at back - y at front) / length.
  const [yF, yB] = z0 > z1 ? [y0, y1] : [y1, y0];
  const pitch = (Math.asin((yB - yF) / len) * 180) / Math.PI;
  const zc = (z0 + z1) / 2;
  const yc = (y0 + y1) / 2;
  const xc = (BODY + OUT) / 2;
  const h = OUT - BODY;
  return {
    type: 'sketch',
    view: 'front',
    // Cross-section (across, up) about its middle: flat on top of the slab, sloping up into the body.
    o: [[-h / 2, 0], [h / 2, 0], [-h / 2, h]].map(([a, b]) => [r3(a), r3(b)]),
    p: [r3(xc), r3(yc), r3(zc)],
    s: [1, 1, r3(len)],
    r: [r3(pitch), 0, 0],
    mat: 'paint',
    mirror: true,
    d: 1,
    tag: 'm3flare',
  };
}

// The chamfer down a vertical edge at z, from y0 to y1, sloping in towards dir (+1 forward, -1 back).
function edgeChamfer(z, y0, y1, dir) {
  const h = OUT - BODY;
  const xc = (BODY + OUT) / 2;
  return {
    type: 'sketch',
    view: 'top',
    // (across, forward) about its middle.
    o: [[-h / 2, 0], [h / 2, 0], [-h / 2, dir * h]].map(([a, b]) => [r3(a), r3(b)]),
    p: [r3(xc), r3((y0 + y1) / 2), r3(z)],
    s: [1, r3(y1 - y0), 1],
    r: [0, 0, 0],
    mat: 'paint',
    mirror: true,
    d: 1,
    tag: 'm3flare',
  };
}

// A curved end: from the flare face it sweeps smoothly back into the body over L metres
// (an S-curve, tangent to both), towards dir (+1 forward, -1 back), ending at x = xEnd.
// Its top stays flat, so the crease along the top keeps its sharp edge.
function curveEnd(z, y0, y1, dir, L, xEnd = BODY - 0.006) {
  const N = 24;
  const x0 = INNER; // buried inner edge
  const pts = [[x0, 0], [OUT, 0]];
  for (let k = 1; k <= N; k++) {
    const t = k / N;
    const f = (1 + Math.cos(Math.PI * t)) / 2; // 1 -> 0, flat at both ends
    pts.push([xEnd + (OUT - xEnd) * f, dir * L * t]);
  }
  pts.push([x0, dir * L]);
  const xc = (x0 + OUT) / 2;
  const zc = z + (dir * L) / 2;
  return {
    type: 'sketch',
    view: 'top',
    o: pts.map(([x, b]) => [r3(x - xc), r3(b - (dir * L) / 2)]),
    p: [r3(xc), r3((y0 + y1) / 2), r3(zc)],
    s: [1, r3(y1 - y0), 1],
    r: [0, 0, 0],
    mat: 'paint',
    mirror: true,
    d: 1,
    tag: 'm3flare',
  };
}

const parts = [];
// ---- Front wing flare: bumper corner back to just ahead of the door ----
{
  const a = arch(F.axle, F.bottom, false); // rear point -> over -> front point
  const outline = [
    [F.back, F.bottom],
    ...a,
    [F.front - 0.05, F.bottom],
    [F.front, F.frontBottom],
    [F.front, F.topFront],
    [F.back, F.topBack],
  ];
  parts.push(slab(outline));
  parts.push(topChamfer(F.front, F.topFront, F.back, F.topBack));
  // Curves back into the door, and forward round into the front bumper corner.
  parts.push(curveEnd(F.back, F.bottom, F.topBack, -1, 0.16));
  parts.push(curveEnd(F.front, F.frontBottom, F.topFront, 1, 0.1, 0.795));
}
// ---- Rear quarter flare: just behind the door back to the bumper ----
{
  const a = arch(R.axle, R.bottom, false);
  const outline = [
    [R.back, R.bottom],
    ...a,
    [R.front, R.bottom],
    [R.front, R.top],
    [R.back, R.top],
  ];
  parts.push(slab(outline));
  parts.push(topChamfer(R.front, R.top, R.back, R.top));
  // Curves forward into the door.
  parts.push(curveEnd(R.front, R.bottom, R.top, 1, 0.16));
  // Blends into the rear bumper.
  parts.push(edgeChamfer(R.back, R.bottom, R.top, -1));
}
// Front wing side repeater, moved out onto the flare.
parts.push({ type: 'box', p: [r3(OUT + 0.002), 0.675, 1.71], s: [0.006, 0.03, 0.08], r: [0, 0, 0], mat: 'color', color: '#ff9a1f', mirror: true, tag: 'm3flare' });

design.parts = design.parts.filter((p) => p.tag !== 'm3flare').concat(parts);
fs.writeFileSync(FILE, src.slice(0, src.indexOf('{')) + JSON.stringify(design) + ';\n');
console.log('flare parts:', parts.length, 'total parts:', design.parts.length);
