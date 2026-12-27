// Aero and small bolt-ons for the body: front lip or time-attack splitter, side skirts, a rear
// diffuser, a ducktail or a big GT wing, tow hooks and bonnet pins. Built to each body's own
// shape (its sections, nose and tail), in car space (x left, y up from the ground, z forward).
import * as THREE from 'three';
import { designPolys } from './shapes/custom.js';
import { E30_KIT } from './kitE30.js';
import { S13_KIT } from './kitS13.js';
import { MY_S13 } from '../builder/myS13.js';
import { MY_CIVIC } from '../builder/myCivic.js';
import { CIVIC_KIT } from './kitCivic.js';
import { RX7_KIT } from './kitRx7.js';
import { F355_KIT } from './kitF355.js';
import { NSX_KIT } from './kitNSX.js';
import { MY_E36 } from '../builder/myE36.js';
import { E36_GTR } from './kitE36Gtr.js';
import { E36_TOURING } from './kitE36Touring.js';
import { E36_BM } from './kitE36Bm.js';
import { E30M3_KIT } from './kitE30M3.js';
import { MY_M3 } from '../builder/myM3.js';
import { E30_TOURING } from './kitE30Touring.js';
import { MY_E30_TOURING } from '../builder/myE30Touring.js';
import { E36M3_KIT } from './kitE36M3.js';
import { MY_E36_TOURING } from '../builder/myE36Touring.js';
import { MY_E36M3 } from '../builder/myE36M3.js';
import { MY_E30 } from '../builder/myE30.js';
import { E30_LATE, E30_CUSTOM } from './kitE30Late.js';
import { MY_RX7 } from '../builder/myRx7.js';
import { F355_BODY, F355_POPUPS } from '../builder/f355Popups.js';
import { NSX_BODY, NSX_POPUPS } from '../builder/nsxPopups.js';

// Downforce each part makes at 100 mph (lb), and how efficient it is (lift / drag).
// (Twice what a real part of this kind makes, so it's felt at touge speeds; the drag is what
// the real part would cost: ld is lift / drag at its real-world downforce.)
export const DOWNFORCE = {
  street: { lb: 30, axle: 'front', ld: 15 },
  splitter: { lb: 140, axle: 'front', ld: 20 },
  diffuser: { lb: 100, axle: 'rear', ld: 30 },
  ducktail: { lb: 70, axle: 'rear', ld: 6 },
  sport: { lb: 50, axle: 'rear', ld: 6 }, // the E30's little boot lid spoiler
  mtech2: { lb: 90, axle: 'rear', ld: 7 }, // the E30's M Tech 2 wing
  gt: { lb: 300, axle: 'rear', ld: 9 },
  huge: { lb: 600, axle: 'rear', ld: 10 },
  custom: { lb: 150, axle: 'rear', ld: 9 }, // the S13's own wing, from its custom kit
  track: { lb: 280, axle: 'rear', ld: 9 }, // the EF Civic's track wing
  touring: { lb: 260, axle: 'rear', ld: 9 }, // the E36 Super Touring wing and front bumper
  touringFront: { lb: 110, axle: 'front', ld: 18 },
  gtr: { lb: 330, axle: 'rear', ld: 9 }, // the M3 GTR wing and front bumper
  dtm: { lb: 220, axle: 'rear', ld: 9 }, // the E30 M3's DTM wing and front bumper
  dtmFront: { lb: 100, axle: 'front', ld: 18 },
  gtrFront: { lb: 150, axle: 'front', ld: 18 },
  trackFront: { lb: 90, axle: 'front', ld: 18 }, // the EF Civic's track bumper and splitter
};
export const LIPS = [['none', 'Stock']];
export const WINGS = [
  ['none', 'Stock'],
  ['gt', `Track wing +${DOWNFORCE.gt.lb} lb`], // E30s only (see wingsFor)
];
// The wings a car can have: the track wing is for the E30s only; the S13 has its own custom wing.
// (The wagon has no boot lid for one.)
export const wingsFor = (carId) => carId === 'e36it' || carId === 'e30it' ? WINGS.slice(0, 1) : [
  ...WINGS.filter(([id]) => id !== 'gt' || carId === 'e30' || carId === 'e30m3').slice(0, 1),
  ...(carId === 's13' ? [['custom', `Custom wing +${DOWNFORCE.custom.lb} lb`]] : []),
  ...(carId === 'e36m3' ? [['custom', `M3 Lightweight wing +${DOWNFORCE.custom.lb} lb`]] : []),
  ...(carId === 'e36' || carId === 'e36m3' ? [['touring', `Super Touring wing +${DOWNFORCE.touring.lb} lb`]] : []),
  ...(carId === 'e36m3' ? [['gtr', `M3 GTR wing +${DOWNFORCE.gtr.lb} lb`]] : []),
  ...(carId === 'civic' ? [['custom', `Custom spoiler +${DOWNFORCE.custom.lb} lb`], ['track', `Track wing +${DOWNFORCE.track.lb} lb`]] : []),
  ...(carId === 'e30' ? [['sport', `Sport spoiler +${DOWNFORCE.sport.lb} lb`], ['mtech2', `M Tech 2 wing +${DOWNFORCE.mtech2.lb} lb`]] : []),
  ...(carId === 'e30m3' ? [['dtm', `DTM wing +${DOWNFORCE.dtm.lb} lb`]] : []),
  ...(carId === 'nsx' ? [['custom', `Street wing +${DOWNFORCE.custom.lb} lb`]] : []),
  ...(carId === 'f355' ? [['track', `Track wing +${DOWNFORCE.track.lb} lb`]] : []),
  ...(carId === 'rx7' ? [['custom', `Street spoiler +${DOWNFORCE.custom.lb} lb`], ['track', `Huge wing +${DOWNFORCE.track.lb} lb`]] : []),
  ...WINGS.filter(([id]) => id !== 'gt' || carId === 'e30' || carId === 'e30m3').slice(1),
];
// Cars with a custom kit modelled in the Car Builder (by body), and which parts it has.
// The wagon takes every E36 kit, all but the wings (it has no boot lid for one).
const noWings = (kit) => Object.fromEntries(Object.entries(kit).filter(([k]) => !/wing$/i.test(k)));
const KITS = { e30: E30_KIT, [MY_M3.id]: E30M3_KIT, [MY_E30.id]: { ...E30_KIT, ...E30_LATE, ...E30_CUSTOM }, [MY_E30_TOURING.id]: { ...noWings({ ...E30_KIT, ...E30_LATE, ...E30_CUSTOM }), ...E30_TOURING }, [MY_S13.id]: S13_KIT, [MY_CIVIC.id]: CIVIC_KIT, [MY_RX7.id]: RX7_KIT, [MY_E36.id]: E36_TOURING, [MY_E36_TOURING.id]: noWings({ ...E36M3_KIT, ...E36_TOURING, ...E36_GTR, ...E36_BM }), [MY_E36M3.id]: { ...E36M3_KIT, ...E36_TOURING, ...E36_GTR, ...E36_BM },
  // The F355's pop-up headlamps, on a hinge at the back of each pod (y, z in the body, metres):
  // down, each turns forward 18 degrees and lies flush in the bonnet; up, it stands as built.
  [F355_BODY.id]: { ...F355_KIT, stockLights: F355_POPUPS, hinge: { y: 0.65, z: 1.72, angle: 0.31, drop: 0.012 } },
  // The NSX's fold the same way, 21 degrees, until the lid lies along the bonnet.
  [NSX_BODY.id]: { ...NSX_KIT, stockLights: NSX_POPUPS, hinge: { y: 0.625, z: 1.714, angle: 0.368, drop: -0.006 } },
};
// (the E30 wagon: every coupe kit but the wings, and its own rack and spoilers)
export const E30IT_PARTS = ['front', 'side', 'rear', 'late', 'euro', 'sportSide', 'chinLip', 'roof', 'lowSpoiler', 'roofRack'];
export const kitParts = (carId) =>
  carId === 'e30' ? ['front', 'side', 'rear', 'late', 'euro', 'sport', 'mtech2', 'sportSide', 'chinLip'] : carId === 'e30it' ? E30IT_PARTS : carId === 'e30m3' ? ['dtm'] : carId === 'e36m3' ? ['splitter', 'wing', 'touring', 'gtr', 'bm'] : carId === 'e36it' ? ['splitter', 'touring', 'gtr', 'bm'] : carId === 'e36' ? ['touring'] : carId === 's13' ? ['front', 'side', 'rear', 'hood', 'wing'] : carId === 'civic' ? ['front', 'side', 'rear', 'wing', 'mirrors', 'hood', 'fenders', 'track'] : carId === 'rx7' ? RX7_PARTS : carId === 'f355' ? ['track', 'roof'] : carId === 'nsx' ? ['front', 'side', 'rear', 'hood', 'wing'] : [];
export const RX7_PARTS = ['front', 'side', 'rear', 'wing', 'track', 'roof', 'lights'];
export const TOW_HOOKS = [
  ['none', 'None'],
  ['front', 'Front'],
  ['both', 'Front and rear'],
];

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// A wheel arch with a widebody: its centre (raised 60 mm over stock so a car dropped 60 mm still
// clears), radius, the sill height below it and the body's half width there.
export function archOf(shape, az) {
  const top = shape.section(az).bottom;
  const sill = Math.min(shape.section(az - 0.7).bottom, shape.section(az + 0.7).bottom);
  let R = 0.3;
  for (let d = 0.2; d < 0.6; d += 0.01)
    if (shape.section(az + d).bottom <= sill + 0.02 && shape.section(az - d).bottom <= sill + 0.02) {
      R = d;
      break;
    }
  return { cy: top - R + 0.06, R, sill, hw: shape.section(az).hw };
}

// A rod between two points.
function rod(a, b, r, mat) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return m;
}

// Carbon weave texture.
let carbonTex = null;
function carbon() {
  if (!carbonTex && typeof document !== 'undefined') {
    // A seamless 2x2 twill tile cut from a real carbon sheet.
    carbonTex = new THREE.TextureLoader().load(`${import.meta.env?.BASE_URL ?? '/'}carbon.png`);
    carbonTex.wrapS = carbonTex.wrapT = THREE.RepeatWrapping;
    carbonTex.repeat.set(8, 3);
    carbonTex.anisotropy = 4;
    carbonTex.colorSpace = THREE.SRGBColorSpace;
  }
  return carbonTex;
}

let grilleTex = null;
function grilleTexture() {
  if (grilleTex || typeof document === 'undefined') return grilleTex;
  grilleTex = new THREE.TextureLoader().load(`${import.meta.env?.BASE_URL ?? './'}textures/grille.png`);
  grilleTex.colorSpace = THREE.SRGBColorSpace;
  grilleTex.magFilter = grilleTex.minFilter = THREE.NearestFilter;
  grilleTex.generateMipmaps = false;
  grilleTex.wrapS = grilleTex.wrapT = THREE.RepeatWrapping;
  return grilleTex;
}

// Build the parts for a setup. paintMat: the body's paint (for body-coloured parts).
// axles: [front z, rear z].
// Pictures for the kit's photo-textured faces (public/textures/NAME.png), crisp and pixelated.
const decalTex = {};
function decalTexture(name) {
  if (decalTex[name]) return decalTex[name];
  const t = new THREE.TextureLoader().load(`${import.meta.env?.BASE_URL ?? './'}textures/${name}.png`, (tex) => {
    // (the E36's finer photos are drawn smooth, as on its body)
    if (!name.startsWith('e36_') || tex.image.width < 256) return;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
  });
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return (decalTex[name] = t);
}

export function buildAero(shape, t, paintMat, axles, roof = null, headMat = null) {
  // (Older saves may have a ducktail or GT wing: those are the time-attack wing now.)
  if (t.wing === 'gt') t = { ...t, wing: 'huge' };
  const g = new THREE.Group();
  // All in bare carbon.
  const aeroMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: carbon(), roughness: 0.4, metalness: 0.15 });
  const black = new THREE.MeshLambertMaterial({ color: 0x141518 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.3, metalness: 0.8 });
  const nose = shape.nose;
  const tail = shape.tail;
  const [fa, ra] = axles;
  const add = (geo, mat, x, y, z, rx = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    m.castShadow = true;
    g.add(m);
    return m;
  };

  // ---- The custom kit (modelled in the Car Builder): bumpers, side skirts, and on the S13 a
  // hood and wing; body colour, with its black bits black. A car whose stock bumpers make way
  // for the custom ones (the S13) has them here too. ----
  const kit = KITS[shape.id];
  g.userData.popHinge = kit?.hinge || null; // (pop-ups that fold away, not come off)
  if (kit) {
    // Each piece fitted, with its own colour ('' = the body's); the car's own stock pieces
    // that a kit piece would replace are body colour.
    const front = t.frontLip === 'dtm' && kit.dtmFront ? kit.dtmFront : t.frontLip === 'late' && kit.lateFront ? kit.lateFront : t.frontLip === 'euro' && kit.euroFront ? kit.euroFront : t.frontLip === 'bm' && kit.bmFront ? kit.bmFront : t.frontLip === 'gtr' && kit.gtrFront ? kit.gtrFront : t.frontLip === 'touring' && kit.touringFront ? kit.touringFront : t.frontLip === 'track' && kit.trackFront ? kit.trackFront : t.frontLip === 'custom' ? kit.front : null;
    const side = t.sideSkirts === 'sport' && kit.sportSide ? kit.sportSide : t.sideSkirts === 'bm' && kit.bmSide ? kit.bmSide : t.sideSkirts === 'gtr' && kit.gtrSide ? kit.gtrSide : t.sideSkirts === 'track' && kit.trackSide ? kit.trackSide : t.sideSkirts === 'custom' ? kit.side : null;
    const mirrors = t.mirrors === 'custom' && kit.mirrors ? kit.mirrors : t.mirrors === 'racing' && kit.racingMirrors ? kit.racingMirrors : null;
    const wing = t.wing === 'dtm' && kit.dtmWing ? kit.dtmWing : t.wing === 'mtech2' && kit.mtech2Wing ? kit.mtech2Wing : t.wing === 'sport' && kit.sportWing ? kit.sportWing : t.wing === 'gtr' && kit.gtrWing ? kit.gtrWing : t.wing === 'touring' && kit.touringWing ? kit.touringWing : t.wing === 'custom' && kit.wing ? kit.wing : t.wing === 'track' && kit.trackWing ? kit.trackWing : null;
    const groups = [
      [front, t.frontColor],
      // (the E30's front lip goes only under its late-model or Euro bumper)
      [t.chinLip && (t.frontLip === 'late' || t.frontLip === 'euro') && kit.chinLip ? kit.chinLip : null, t.frontColor],
      [side, t.sideColor],
      [t.diffuser === 'euro' && kit.euroRear ? kit.euroRear : t.diffuser === 'bm' && kit.bmRear ? kit.bmRear : t.diffuser === 'gtr' && kit.gtrRear ? kit.gtrRear : t.diffuser === 'track' && kit.trackRear ? kit.trackRear : t.diffuser === 'custom' ? kit.rear : null, t.rearColor],
      [t.roofWing === 'custom' && kit.roof ? kit.roof : null, t.roofColor],
      [t.lowSpoiler && kit.lowSpoiler ? kit.lowSpoiler : null, t.lowSpoilerColor],
      [t.roofRack && kit.roofRack ? kit.roofRack : null, ''],
      // Pop-up headlights (the RX-7): its own, or the sleepy half-raised ones.
      [t.popups === 'sleepy' && kit.sleepy ? kit.sleepy : kit.stockLights || null, '', 'popup'],
      [t.hood === 'custom' && kit.hood ? kit.hood : null, t.hoodColor],
      [t.widebody === 'bm' && kit.bmFenders ? kit.bmFenders : t.widebody === 'gtr' && kit.gtrFenders ? kit.gtrFenders : t.widebody === 'custom' && kit.fenders ? kit.fenders : null, t.flareColor],
      [wing, t.wingColor],
      [mirrors, t.mirrorColor],
      [
        [
          // (the E36s' stock pieces come off only for a whole new bumper or skirt; the NSX's for its kit's)
          ...(t.frontLip === 'dtm' || t.frontLip === 'touring' || t.frontLip === 'gtr' || t.frontLip === 'bm' || t.frontLip === 'late' || t.frontLip === 'euro' || (t.frontLip === 'custom' && kit.frontReplaces) || (kit.whole && t.frontLip === 'custom') ? [] : shape.swap?.front || []),
          ...(t.sideSkirts === 'gtr' || t.sideSkirts === 'bm' || t.sideSkirts === 'sport' || (kit.whole && t.sideSkirts === 'custom') ? [] : shape.swap?.side || []),
          ...(t.diffuser === 'gtr' || t.diffuser === 'bm' || t.diffuser === 'euro' || (kit.whole && t.diffuser === 'custom') ? [] : shape.swap?.rear || []),
          ...(t.hood === 'custom' && kit.hood ? [] : shape.swap?.hood || []),
          // (a kit with a track bumper too (the Civic) keeps the stock bumper under its custom lip)
          ...(t.frontLip === 'track' && kit.trackFront ? [] : t.frontLip === 'custom' && !kit.trackFront ? [] : kit.stockFront || []),
          ...(t.sideSkirts === 'track' && kit.trackSide ? [] : kit.stockSide || []),
          // (a kit with a whole custom rear too (the RX-7) keeps the stock bumper over its diffuser)
          ...((t.diffuser === 'track' && kit.trackRear) || (t.diffuser === 'custom' && !kit.trackRear) ? [] : kit.stockRear || []),
          ...(t.hood === 'custom' && kit.hood ? [] : kit.stockHood || []),
          ...(t.roofWing === 'custom' && kit.roof ? [] : kit.stockRoof || []),
          ...(t.widebody === 'custom' && kit.fenders ? [] : kit.stockFenders || []),
          // The car's own roof spoiler stays unless another one takes its place (a track wing
          // stands clear of it).
          ...((!t.wing || t.wing === 'none' || t.wing === 'track') && kit.stockWing ? kit.stockWing : []),
          ...(mirrors ? [] : kit.stockMirrors || []),
        ],
        '',
        'stock',
      ],
    ];
    // Holes in the body (the S13's exhaust openings) go through the kit too.
    const cuts = shape.id === MY_S13.id ? MY_S13.parts.filter((q) => q.cut) : [];
    // (the NSX's bonnet is shaped by a cut too; its kit's bonnet has it done already)
    const stockCuts = shape.id === NSX_BODY.id ? NSX_BODY.parts.filter((q) => q.cut) : cuts;
    let tag = null; // (the pop-ups are tagged, so the pop-up button can take them off)
    const mesh = (list, mat, white) => {
      const pos = [];
      const col = [];
      for (const p of list)
        for (let k = 1; k < p.pts.length - 1; k++) {
          pos.push(...p.pts[0], ...p.pts[k], ...p.pts[k + 1]);
          const c = white ? [1, 1, 1] : p.color || [0.08, 0.08, 0.09];
          for (let n = 0; n < 3; n++) col.push(...c);
        }
      if (!pos.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); // the paint uses vertex colours
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      if (tag) m.userData[tag] = true;
      g.add(m);
    };
    for (const [parts, color, kind] of groups) {
      if (!parts?.length) continue;
      tag = kind || null;
      // Carbon-fibre pieces (carbon: true): the weave laid flat on each face.
      const carbonParts = parts.filter((q) => q.carbon);
      if (carbonParts.length) {
        const cp = designPolys({ parts: [...carbonParts, ...cuts] });
        const pos = [];
        const uv = [];
        for (const p of [...cp.paint, ...cp.trim])
          for (let k = 1; k < p.pts.length - 1; k++) {
            const tri = [p.pts[0], p.pts[k], p.pts[k + 1]];
            const e1 = tri[1].map((v, i) => v - tri[0][i]);
            const e2 = tri[2].map((v, i) => v - tri[0][i]);
            const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]].map(Math.abs);
            // (project along the face's main direction)
            const [a, b] = n[0] >= n[1] && n[0] >= n[2] ? [2, 1] : n[1] >= n[2] ? [0, 2] : [0, 1];
            for (const q of tri) {
              pos.push(...q);
              uv.push(q[a] * 5, q[b] * 13.5); // (a fine weave: five times smaller than the plain pieces)
            }
          }
        if (pos.length) {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
          geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
          geo.computeVertexNormals();
          const m = new THREE.Mesh(geo, aeroMat);
          m.castShadow = true;
          if (tag) m.userData[tag] = true;
          g.add(m);
        }
      }
      const polys = designPolys({ parts: [...parts.filter((q) => !q.carbon), ...(kind === 'stock' ? stockCuts : cuts)] });
      // Its own colour: the body paint, recoloured.
      let mat = paintMat;
      if (color) {
        mat = paintMat.clone();
        mat.color = new THREE.Color(color);
      }
      mesh(polys.paint, mat, true);
      mesh(polys.trim, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), false);
      // Lamps (headlights in a bumper, pop-ups): the car's own headlight material, so they light up.
      if (polys.head?.length) mesh(polys.head, headMat || new THREE.MeshLambertMaterial({ color: 0xe8ecf0, flatShading: true }), true);
      if (polys.tail?.length) mesh(polys.tail, new THREE.MeshLambertMaterial({ color: 0x8a1010, flatShading: true }), true);
      // Photo-textured faces (lamp lenses, reflectors): each its own picture; lamps light up.
      const byTex = new Map();
      for (const d of polys.decals || []) {
        const k = `${d.tex}|${d.glow || ''}|${d.lamp || ''}`;
        if (!byTex.has(k)) byTex.set(k, { d, pos: [], uv: [] });
        const B = byTex.get(k);
        const [a, b, c, e] = d.pts;
        const [ua, ub, uc, ue] = d.uv;
        B.pos.push(...a, ...b, ...c, ...a, ...c, ...e);
        B.uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ue);
      }
      for (const { d, pos, uv } of byTex.values()) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.computeVertexNormals();
        const dm = new THREE.MeshLambertMaterial({ map: decalTexture(d.tex), side: THREE.DoubleSide, ...(d.lamp ? { emissiveMap: decalTexture(d.glow || d.tex), emissive: 0x000000 } : {}) });
        const m = new THREE.Mesh(geo, dm);
        if (d.lamp) m.userData.lampMat = [dm, d.lamp];
        if (tag) m.userData[tag] = true;
        g.add(m);
      }
      // Grille openings: the slatted grille photo, laid flat front-on (as on the car's own grille).
      if (polys.grille.length) {
        const pos = [];
        const uv = [];
        for (const p of polys.grille)
          for (let k = 1; k < p.pts.length - 1; k++)
            for (const q of [p.pts[0], p.pts[k], p.pts[k + 1]]) {
              pos.push(...q);
              uv.push(q[0] / 0.5, (q[1] - 0.565) / 0.175);
            }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.computeVertexNormals();
        g.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: grilleTexture(), flatShading: true })));
      }
    }
  }

  // ---- Front: a lip under the bumper, or a flat splitter out front on rods ----
  const sf = shape.section(nose - 0.06);
  const yb = sf.bottom;
  if (t.frontLip === 'street') {
    // A plain 10 mm carbon blade under the bumper: 5 mm past each side, 10 mm past the front.
    // As deep as fits ahead of the front wheel arches (never into them).
    const depth = Math.max(0.08, Math.min(0.28, nose + 0.01 - (fa + 0.42)));
    add(box(sf.hw * 2 + 0.01, 0.01, depth), aeroMat, 0, yb - 0.005, nose + 0.01 - depth / 2);
  }
  if (t.frontLip === 'splitter') {
    const w = sf.hw * 2 + 0.06;
    add(box(w, 0.022, 0.36), aeroMat, 0, yb - 0.035, nose - 0.02);
    // Its turned-down front edge and end fences.
    add(box(w, 0.04, 0.02), aeroMat, 0, yb - 0.045, nose + 0.15);
    for (const s of [1, -1]) add(box(0.015, 0.07, 0.3), aeroMat, s * (w / 2 - 0.01), yb - 0.01, nose - 0.02);
    // Support rods up to the bumper.
    for (const s of [1, -1]) g.add(rod([s * 0.55, yb - 0.025, nose + 0.12], [s * 0.42, yb + 0.25, nose + 0.005], 0.007, steel));
  }

  // ---- Side skirts between the wheel arches ----
  if (t.sideSkirts === 'street') {
    // A plain 10 mm carbon blade along each sill, from arch to arch, just proud of the side.
    const z0 = ra + 0.42;
    const z1 = fa - 0.42;
    const n = 6;
    for (let k = 0; k < n; k++) {
      const za = z0 + ((z1 - z0) * k) / n;
      const zb = z0 + ((z1 - z0) * (k + 1)) / n;
      const s = shape.section((za + zb) / 2);
      for (const side of [1, -1]) add(box(0.07, 0.01, zb - za + 0.002), aeroMat, side * (s.hw - 0.025), s.bottom - 0.005, (za + zb) / 2);
    }
  } else if (t.sideSkirts && !['custom', 'track', 'gtr', 'bm', 'sport'].includes(t.sideSkirts)) {
    const z0 = ra + 0.42;
    const z1 = fa - 0.42;
    const n = 6;
    for (let k = 0; k < n; k++) {
      const za = z0 + ((z1 - z0) * k) / n;
      const zb = z0 + ((z1 - z0) * (k + 1)) / n;
      const s = shape.section((za + zb) / 2);
      // Tight to the sill under the door: barely proud of the body.
      for (const side of [1, -1]) add(box(0.035, 0.085, zb - za + 0.005), aeroMat, side * (s.hw * 0.95 + 0.012), s.bottom + 0.005, (za + zb) / 2);
    }
  }

  // ---- Rear diffuser: a ramp up under the bumper with fins hanging off it ----
  if (t.diffuser === true) {
    const sr = shape.section(tail + 0.1);
    const len = 0.8;
    const rise = 0.2;
    const ang = Math.atan2(rise, len);
    const y0 = sr.bottom - 0.06;
    const w = sr.hw * 1.85;
    add(box(w, 0.018, len), aeroMat, 0, y0 + rise / 2, tail + len / 2 - 0.04, ang);
    const fins = 7;
    for (let k = 0; k < fins; k++) {
      const x = -w / 2 + (w * (k + 0.5)) / fins;
      // Each fin: a blade that's deepest at the back, like the picture's sawtooth.
      const shapeF = new THREE.Shape();
      shapeF.moveTo(0, 0);
      shapeF.lineTo(len, rise);
      shapeF.lineTo(len, rise - 0.26);
      shapeF.lineTo(len * 0.5, rise * 0.5 - 0.15);
      shapeF.closePath();
      const geo = new THREE.ExtrudeGeometry(shapeF, { depth: 0.014, bevelEnabled: false });
      const m = new THREE.Mesh(geo, aeroMat);
      // The shape is drawn in its own (along, up) plane: turn it to run along -z.
      m.rotation.y = Math.PI / 2;
      m.position.set(x - 0.006, y0, tail + len - 0.04);
      g.add(m);
    }
  }

  // ---- Rear: ducktail, GT wing or a huge one on tall uprights ----
  const deckZ = tail + 0.28;
  const sd = shape.section(deckZ);
  const deck = sd.top;
  if (t.wing === 'ducktail') {
    if ((shape.id === 'civic' || shape.id === MY_CIVIC.id) && roof) {
      // A hatchback: the lip goes on the back edge of the roof, over the hatch glass.
      const hw = roof.hw * 0.95;
      add(box(hw * 2, 0.03, 0.22), aeroMat, 0, roof.y + 0.01, roof.zRear - 0.05, 0.14);
      for (const s of [1, -1]) add(box(0.02, 0.06, 0.2), aeroMat, s * hw, roof.y - 0.01, roof.zRear - 0.05, 0.14);
    } else if (shape.custom) {
      // A Car Builder body: on the back edge of its boot deck, wherever that is.
      let top = 0;
      for (let z = tail; z < tail + 0.5; z += 0.01) top = Math.max(top, shape.section(z).top);
      let edge = tail;
      while (edge < tail + 0.5 && shape.section(edge).top < top - 0.03) edge += 0.01;
      add(box(shape.section(edge + 0.05).hw * 1.8, 0.05, 0.12), aeroMat, 0, top + 0.02, edge + 0.04, 0.45);
    } else add(box(sd.hw * 1.8, 0.05, 0.12), aeroMat, 0, shape.section(tail + 0.05).top + 0.02, tail + 0.04, 0.45);
  }
  if (t.wing === 'gt' || t.wing === 'huge') {
    const huge = t.wing === 'huge';
    const span = sd.hw * 2 + (huge ? 0.18 : 0.02);
    const chord = huge ? 0.34 : 0.26;
    const h = huge ? 0.42 : 0.26;
    const wz = tail + (huge ? 0.0 : 0.08);
    const wy = deck + h;
    // The plane, angled up at the back.
    add(box(span, 0.035, chord), aeroMat, 0, wy, wz, 0.16);
    // A gurney strip along its trailing edge.
    add(box(span, 0.03, 0.012), aeroMat, 0, wy + 0.035, wz - chord / 2 + 0.01);
    // End plates.
    for (const s of [1, -1]) add(box(0.012, huge ? 0.17 : 0.13, chord + 0.04), aeroMat, s * (span / 2 + 0.006), wy - 0.015, wz - 0.01);
    // Uprights: braced plates from the boot lid up to the plane.
    for (const s of [1, -1]) {
      const x = s * (huge ? 0.42 : 0.46);
      const base = [x, deck + 0.01, wz + 0.16];
      const top = [x, wy - 0.02, wz + 0.02];
      g.add(rod(base, top, 0.016, black));
      g.add(rod([x, deck + 0.01, wz - 0.04], top, 0.012, black));
      g.add(rod([x, deck + 0.01, wz + 0.16], [x, wy - 0.02, wz - 0.1], 0.008, black));
    }
  }

  // ---- Tow hooks: a flat strap tab like a dog tag (rounded, with a hole for the shackle),
  // hanging off the bumper, front (off to one side) and rear ----
  if (t.towHook && t.towHook !== 'none') {
    const tow = new THREE.MeshStandardMaterial({ color: t.towColor || '#38d13a', roughness: 0.45, metalness: 0.1, side: THREE.DoubleSide });
    const tag = new THREE.Shape();
    const w = 0.04;
    const h = 0.14;
    const r = w;
    tag.moveTo(-w, 0);
    tag.lineTo(w, 0);
    tag.lineTo(w, -h + r);
    tag.absarc(0, -h + r, r, 0, -Math.PI, true);
    tag.lineTo(-w, 0);
    const hole = new THREE.Path();
    hole.absarc(0, -h + r, r * 0.45, 0, Math.PI * 2, false);
    tag.holes.push(hole);
    const tagGeo = new THREE.ExtrudeGeometry(tag, { depth: 0.008, bevelEnabled: false });
    const hook = (x, y, z, dir) => {
      const m = new THREE.Mesh(tagGeo, tow);
      // Out in front of the bumper's face (it stands a little proud of the nose line).
      m.position.set(x, y + 0.03, z + dir * 0.07);
      // Hanging from its mount (hole at the bottom), angled out away from the bumper.
      m.rotation.set(-dir * 0.25, dir > 0 ? 0 : Math.PI, 0);
      m.castShadow = true;
      g.add(m);
    };
    hook(-0.3, yb + 0.12, nose + 0.005, 1);
    if (t.towHook === 'both') hook(0.38, shape.section(tail + 0.05).bottom + 0.1, tail - 0.005, -1);
  }

  // ---- Widebody: bolt-on flares round all four arches, standing proud of the body, reaching
  // down to the sills; the arch behind is cut to match and lined in black ----
  if (t.widebody === true) {
    for (const az of [fa, ra]) {
      const { cy, R, sill, hw } = archOf(shape, az);
      const r0 = R - 0.005;
      const r1 = R + 0.029; // a slim lip (it's the depth outward that shows)
      const down = Math.min(0, sill - cy); // from the arch's centre down to the sill
      // Over the top in an arch, then straight down both sides to the sill.
      const ring = new THREE.Shape();
      ring.moveTo(r1, down);
      ring.lineTo(r1, 0);
      ring.absarc(0, 0, r1, 0, Math.PI, false);
      ring.lineTo(-r1, down);
      ring.lineTo(-r0, down);
      ring.lineTo(-r0, 0);
      ring.absarc(0, 0, r0, Math.PI, 0, true);
      ring.lineTo(r0, down);
      ring.closePath();
      const geo = new THREE.ExtrudeGeometry(ring, { depth: 0.075, bevelEnabled: false, curveSegments: 22 });
      // Painted like the body (shares its colour), lit on both sides.
      const flareMat = new THREE.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide, envMap: paintMat.envMap, envMapIntensity: 1 });
      if (t.flareColor) flareMat.color.set(t.flareColor);
      else flareMat.color = paintMat.color; // follows the body colour
      // Inside: a black lining following the opening (arch and straight sides), from deep in
      // the body out to the flare's face, so the well is black all round.
      const hole = new THREE.Shape();
      hole.moveTo(r0 - 0.002, down);
      hole.lineTo(r0 - 0.002, 0);
      hole.absarc(0, 0, r0 - 0.002, 0, Math.PI, false);
      hole.lineTo(-(r0 - 0.002), down);
      hole.closePath();
      const liner = new THREE.ExtrudeGeometry(hole, { depth: 0.395, bevelEnabled: false, curveSegments: 22 }).toNonIndexed();
      // No floor: drop the faces lying along the bottom (the wheel comes down through there).
      {
        const pa = liner.attributes.position.array;
        for (let t = 0; t < pa.length; t += 9) if (Math.abs(pa[t + 1] - down) < 1e-4 && Math.abs(pa[t + 4] - down) < 1e-4 && Math.abs(pa[t + 7] - down) < 1e-4) for (let k = 3; k < 9; k++) pa[t + k] = pa[t + (k % 3)];
      }
      const linerMats = [new THREE.MeshBasicMaterial({ visible: false }), new THREE.MeshLambertMaterial({ color: 0x0b0b0c, side: THREE.DoubleSide })];
      for (const side of [1, -1]) {
        const m = new THREE.Mesh(geo, flareMat);
        // The ring is drawn in (z, y) and pushed out sideways from the body.
        m.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        m.position.set(side * (hw - 0.02), cy, az);
        m.castShadow = true;
        g.add(m);
        const l = new THREE.Mesh(liner, linerMats);
        l.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        l.position.set(side * (hw - 0.34), cy, az);
        g.add(l);
      }
    }
  }

  // The M3 GTR and BM Sports arches: black liners in the wells, so there's no daylight over the wheels.
  if ((t.widebody === 'gtr' && kit?.gtrFenders) || (t.widebody === 'bm' && kit?.bmFenders)) {
    const dark = new THREE.MeshLambertMaterial({ color: 0x0b0b0c, side: THREE.DoubleSide });
    const outline = new THREE.Shape();
    outline.moveTo(0.4, 0);
    outline.absellipse(0, 0, 0.4, 0.4, 0, Math.PI, false);
    outline.closePath();
    const roofGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.44, 18, 1, true, 0, Math.PI);
    const backGeo = new THREE.ShapeGeometry(outline, 18);
    for (const az of [1.27, -1.11])
      for (const s of [1, -1]) {
        const top = new THREE.Mesh(roofGeo, dark); // a half barrel over the wheel, lying across the car
        top.rotation.z = Math.PI / 2;
        top.position.set(s * 0.56, 0.33, az);
        const back = new THREE.Mesh(backGeo, dark);
        back.rotation.y = Math.PI / 2;
        back.position.set(s * 0.34, 0.33, az);
        g.add(top, back);
      }
  }

  // ---- Bonnet pins: a pair of small pins and clips near the front of the bonnet ----
  if (t.hoodPins) {
    const z = nose - 0.2;
    const s = shape.section(z);
    for (const side of [1, -1]) {
      const x = side * s.hw * 0.62;
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.012, 10), steel);
      pin.position.set(x, s.top + 0.006, z);
      g.add(pin);
      // The clip: a little loop of wire lying on the bonnet.
      const clip = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0035, 4, 10, Math.PI * 1.4), steel);
      clip.rotation.x = -Math.PI / 2;
      clip.position.set(x, s.top + 0.008, z - 0.03);
      g.add(clip);
    }
  }
  return g;
}

// What the aero does on the road: downforce coefficient x area over each axle (front, rear),
// extra drag area, and the downforce in lb at 100 mph (front, rear) for the shop and dyno.
const LB_TO_CLA = 4.448 / (0.5 * 1.225 * 44.704 * 44.704); // lb at 100 mph -> Cl x A (m^2)
export function aeroOf(t) {
  const parts = [];
  if (t.frontLip === 'splitter') parts.push(DOWNFORCE.splitter);
  if (t.frontLip === 'street') parts.push(DOWNFORCE.street);
  if (t.wing === 'gt') parts.push(DOWNFORCE.gt);
  if (t.diffuser === true) parts.push(DOWNFORCE.diffuser);
  if (t.wing === 'ducktail') parts.push(DOWNFORCE.ducktail);
  if (t.wing === 'sport') parts.push(DOWNFORCE.sport);
  if (t.wing === 'mtech2') parts.push(DOWNFORCE.mtech2);
  if (t.wing === 'huge') parts.push(DOWNFORCE.huge);
  if (t.wing === 'custom') parts.push(DOWNFORCE.custom);
  if (t.wing === 'track') parts.push(DOWNFORCE.track);
  if (t.wing === 'touring') parts.push(DOWNFORCE.touring);
  if (t.wing === 'dtm') parts.push(DOWNFORCE.dtm);
  if (t.frontLip === 'dtm') parts.push(DOWNFORCE.dtmFront);
  if (t.wing === 'gtr') parts.push(DOWNFORCE.gtr);
  if (t.frontLip === 'gtr') parts.push(DOWNFORCE.gtrFront);
  if (t.frontLip === 'touring') parts.push(DOWNFORCE.touringFront);
  if (t.frontLip === 'track') parts.push(DOWNFORCE.trackFront);
  let lbFront = 0;
  let lbRear = 0;
  let drag = t.widebody ? 0.04 : 0;
  for (const p of parts) {
    if (p.axle === 'front') lbFront += p.lb;
    else lbRear += p.lb;
    drag += (p.lb / p.ld) * LB_TO_CLA;
  }
  return { front: lbFront * LB_TO_CLA, rear: lbRear * LB_TO_CLA, drag, lbFront, lbRear, lb: lbFront + lbRear };
}
