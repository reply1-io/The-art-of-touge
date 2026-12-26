// The mountain's visuals: road (chunked for culling), terrain tiles, guardrails, streetlights at the
// hairpins, cedar forest, the summit lake, the town at the bottom, and start / finish lines.
import * as THREE from 'three';
import { cssGlow, softTexture } from '../render/softTexture.js';
import { crossSection, STEP, JUNCTION } from './road.js';
import { TRACKS } from './tracks.js';
import { Terrain, noise2 } from './terrain.js';
import { CORNERS, TUNE_NOTES, tuneAt } from './haruna.js';
import { buildMountainPhysics, addCrowdColliders } from './mountainPhysics.js';
import { crowdsFor, SHIRTS, PANTS, SKIN } from './crowds.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addPhotoDetail, photoTexture } from './photoDetail.js';
import { Ranges, CloudSea, buildWaterfalls, sunAzimuth } from './wilds.js';
import { planTunnels, Tunnels } from './tunnels.js';
import { ZONE_INNER, zoneAt, zonePoint, stationLayout, showLayout, homeLayout, lotLayout } from './stops.js';
import { spruceCrown, redwoodCrown, redwoodTrunk, broadCrown, broadTrunk, coniferTrunk, needleTexture, leafTexture, sprayTexture, foliageMaterial } from './treeShapes.js';

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const DEFAULT_SCENE = { trees: 1, maple: 0, rock: 0.5, ponds: 0, forest: 'cedar', ground: 'forest', bush: 1, snow: 0 };
const ROAD_CHUNK = 60; // samples per road chunk (120 m)
const LOD_NEAR = 110; // trees in chunks closer than this (plus a bit of the chunk's size) get full detail
const TILE = 24; // terrain cells per tile

// How wet the roads are (0 dry .. 1 soaked), shared by every road material.
export const ROAD_WET = { value: 0 };

// Asphalt (rough, full of tiny glass-like chips) throws light back towards where it came from. A
// headlight beam skims the road at a very low angle, so plain diffuse shading leaves it nearly
// black; this adds that back-scatter, strongest when you look along the beam (from the car).
// Wet, the road goes darker and shiny: lamps and headlights glint off it, and toward the
// distance it mirrors the grey sky.
// The asphalt photo, tiled about a metre a tile (a touch larger than life, so the stones still
// read at the game's resolution): stones and their glints.
const ASPHALT_TILE = 1.0;
const ASPHALT_CONTRAST = 2.2; // the photo's stones and glints, made punchier
let asphaltPhoto = null;
function asphaltPhotoTexture() {
  if (asphaltPhoto) return asphaltPhoto;
  asphaltPhoto = new THREE.TextureLoader().load(`${import.meta.env?.BASE_URL ?? './'}textures/asphalt_photo.jpg`);
  asphaltPhoto.wrapS = asphaltPhoto.wrapT = THREE.RepeatWrapping;
  asphaltPhoto.colorSpace = THREE.NoColorSpace; // (its average is mid-grey: x2 keeps the road's brightness)
  asphaltPhoto.anisotropy = 8;
  return asphaltPhoto;
}

// detailRepeat: tiles of the asphalt photo across and along one texture repeat (u, v).
export function retroReflect(mat, detailRepeat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.roadWet = ROAD_WET;
    sh.uniforms.roadDetail = { value: asphaltPhotoTexture() };
    sh.uniforms.detailRepeat = { value: new THREE.Vector2(...detailRepeat) };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float roadWet;\nuniform sampler2D roadDetail;\nuniform vec2 detailRepeat;\n#define DETAIL_CONTRAST ${ASPHALT_CONTRAST.toFixed(2)}`)
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\ndiffuseColor.rgb *= max(vec3(0.0), (texture2D(roadDetail, vMapUv * detailRepeat).rgb * 2.0 - 1.0) * DETAIL_CONTRAST + 1.0);\ndiffuseColor.rgb *= mix(1.0, 0.5, roadWet);',
      )
      .replace(
        '#include <lights_lambert_pars_fragment>',
        THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
          'vec3 irradiance = dotNL * directLight.color;',
          `float retro = step(-0.02, dot(geometryNormal, directLight.direction)) * pow(saturate(dot(geometryViewDir, directLight.direction)), 6.0);
        vec3 irradiance = (dotNL + 0.55 * retro) * directLight.color;
        float glint = pow(saturate(dot(reflect(-directLight.direction, geometryNormal), geometryViewDir)), 28.0);
        reflectedLight.directSpecular += directLight.color * glint * roadWet * 1.6;`,
        ),
      )
      .replace(
        '#include <fog_fragment>',
        `float fres = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 5.0);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * 1.05, roadWet * fres * 0.6);
        #include <fog_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'retro-asphalt-4';
}

// 80 m of road surface (u across, v along): the road's colour and its paint: the white edge lines
// and a dashed centre line, a little worn. The asphalt itself is a photo (asphalt_photo.jpg),
// laid over it in the shader at its real size.
function asphaltTexture({ HALF, PAVED }) {
  const W = 128;
  const H = 2048; // 25.6 pixels a metre along the road
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const X = (l) => (W * (PAVED - l)) / (2 * PAVED); // pixel column for a distance from the centre
  g.fillStyle = '#58595b';
  g.fillRect(0, 0, W, H);
  const line = Math.round(X(HALF));
  // White edge lines, a little worn.
  g.fillStyle = '#d9d9d2';
  g.fillRect(line - 2, 0, 3, H);
  g.fillRect(W - line - 1, 0, 3, H);
  // Dashed white centre line: 5 m painted, 5 m gap.
  const cx = X(0);
  for (let y = 0; y < H; y += 256) {
    g.fillStyle = '#dcdcd4';
    g.fillRect(cx - 1, y + 4, 3, 124);
  }
  // Wear in the paint: small gaps and grime.
  for (let i = 0; i < 1400; i++) {
    const y = rnd() * H;
    const x = [line - 2 + rnd() * 3, W - line - 1 + rnd() * 3, cx - 1 + rnd() * 3][i % 3];
    g.fillStyle = `rgba(60,60,62,${0.3 + rnd() * 0.5})`;
    g.fillRect(x, y, 1, 1 + rnd() * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function glowTexture(inner, outer) {
  return cssGlow(inner, outer);
}

function windowsTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 64, 64);
  for (let y = 4; y < 64; y += 16) {
    for (let x = 4; x < 64; x += 12) {
      if (Math.random() < 0.45) {
        g.fillStyle = Math.random() < 0.7 ? '#ffd58a' : '#bfe4ff';
        g.fillRect(x, y, 6, 8);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// BW Racing Fuels branding. `wide`: the long fascia strip ("BW RACING FUELS" beside the logo);
// otherwise just the logo: a red sideways oval with "BWracing" in blue.
function brandTex(w, h, wide) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, h);
  const logo = (cx, cy, rx, ry) => {
    g.fillStyle = '#d0201a';
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(cx, cy, rx * 0.88, ry * 0.76, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1f4fb4';
    g.font = `italic 900 ${ry * 0.95}px 'Arial Black', Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('BWracing', cx, cy + ry * 0.05, rx * 1.6);
  };
  if (wide) {
    logo(h * 1.2, h / 2, h * 1.05, h * 0.42);
    g.fillStyle = '#16161a';
    g.font = `900 ${h * 0.5}px 'Arial Black', Arial, sans-serif`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText('BW RACING FUELS', h * 2.5, h / 2 + 2, w - h * 2.7);
  } else logo(w / 2, h / 2, w * 0.46, h * 0.42);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// A neon-style shop sign: glowing letters on a dark board.
function neonTex(text, glow, core) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#0a0a0c';
  g.fillRect(0, 0, 256, 96);
  g.strokeStyle = glow;
  g.lineWidth = 4;
  g.shadowColor = glow;
  g.shadowBlur = 14;
  g.strokeRect(6, 6, 244, 84);
  g.font = "bold 58px 'Arial Narrow', Arial, sans-serif";
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = core;
  g.fillText(text, 128, 50, 230);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Fuel prices for the price sign.
function priceTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#121214';
  g.fillRect(0, 0, 256, 128);
  g.font = "bold 30px 'Arial Narrow', Arial, sans-serif";
  g.textBaseline = 'middle';
  [['RACE 100', '189'], ['HI-OCT', '172'], ['REG', '158']].forEach(([n, v], k) => {
    g.fillStyle = '#ffffff';
    g.textAlign = 'left';
    g.fillText(n, 12, 24 + k * 40);
    g.fillStyle = '#ffb000';
    g.textAlign = 'right';
    g.fillText(v, 244, 24 + k * 40);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A sign face with text on a coloured board.
function textTex(text, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 40;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 40);
  g.fillStyle = fg;
  g.font = "bold 28px 'Arial Narrow', Arial, sans-serif";
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 22);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The concrete photo on concrete: about 1.2 m a tile, its grain a little stronger than life.
const CONCRETE = { size: 1.2, contrast: 1.5, greyOnly: true };

const COLORS = {
  verge: [0.2, 0.22, 0.14],
  shoulder: [0.36, 0.34, 0.31],
  gutter: [0.55, 0.55, 0.52],
};

// Thick forest, where you should not be able to see far in.
const isForest = (sc) => sc.trees >= 0.6 && sc.forest !== 'krummholz' && sc.forest !== 'oak' && sc.forest !== 'juniper';
const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// A parked car: a boxy PS1-style hatch or sedan in one of six paints.
const CAR_PAINTS = [0xa8322a, 0x2c4f8a, 0xd8d8d0, 0x2d2f33, 0x6c7a52, 0xc79a2a];
const carMats = new Map();
export function parkedCar(paint) {
  const lam = (c) => {
    if (!carMats.has(c)) carMats.set(c, new THREE.MeshLambertMaterial({ color: c }));
    return carMats.get(c);
  };
  const p = lam(CAR_PAINTS[paint % CAR_PAINTS.length]);
  const glass = lam(0x1c2430);
  const car = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.7, 4.2), p);
  body.position.y = 0.65;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 2.1), [p, p, p, p, glass, glass]);
  cab.position.set(0, 1.27, -0.2);
  car.add(body, cab);
  for (const [x, zz] of [[-0.8, 1.35], [0.8, 1.35], [-0.8, -1.35], [0.8, -1.35]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 10).rotateZ(Math.PI / 2), lam(0x151515));
    w.position.set(x, 0.33, zz);
    car.add(w);
  }
  car.traverse((o) => (o.castShadow = true));
  return car;
}

// A person, about 1.75 m tall, facing +z, as one mesh with the colours baked in.
// pose: 0 filming with the phone held up in both hands, 1 filming one-handed with the arm high,
// 2 arms crossed, 3 pointing, 4 behind a camera on a tripod. look: [shirt, pants, skin, hat].
function personGeometry(pose, [shirt, pants, skin, hat]) {
  const parts = [];
  const col = new THREE.Color();
  const box = (w, h, d, x, y, z, color, rx = 0) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    if (rx) g.rotateX(rx);
    g.translate(x, y, z);
    col.setHex(color);
    const c = new Float32Array(g.getAttribute('position').count * 3);
    for (let k = 0; k < c.length; k += 3) c.set([col.r, col.g, col.b], k);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.deleteAttribute('uv');
    parts.push(g);
  };
  const S = SHIRTS[shirt];
  const P = PANTS[pants];
  const K = SKIN[skin];
  const phone = 0x111318;
  box(0.15, 0.84, 0.17, -0.1, 0.42, 0, P);
  box(0.15, 0.84, 0.17, 0.1, 0.42, 0, P);
  box(0.16, 0.08, 0.26, -0.1, 0.04, 0.04, 0x2a2a2a);
  box(0.16, 0.08, 0.26, 0.1, 0.04, 0.04, 0x2a2a2a);
  box(0.44, 0.62, 0.25, 0, 1.15, 0, S);
  box(0.2, 0.22, 0.21, 0, 1.6, 0, K);
  if (hat >= 0) {
    const hc = [0x1b1b1b, 0xc0392b, 0x2c3e50, 0xd8c8a0][hat];
    box(0.23, 0.08, 0.23, 0, 1.74, 0, hc);
    box(0.2, 0.03, 0.12, 0, 1.71, 0.15, hc);
  }
  const armDown = (x) => box(0.1, 0.62, 0.11, x, 1.12, 0, S);
  if (pose === 0) {
    box(0.1, 0.11, 0.42, -0.17, 1.35, 0.2, S, -0.35);
    box(0.1, 0.11, 0.42, 0.17, 1.35, 0.2, S, -0.35);
    box(0.17, 0.09, 0.02, 0, 1.5, 0.42, phone);
  } else if (pose === 1) {
    armDown(-0.28);
    box(0.1, 0.6, 0.1, 0.27, 1.72, 0.08, S, 0.3);
    box(0.09, 0.16, 0.02, 0.27, 2.06, 0.2, phone);
  } else if (pose === 2) {
    box(0.5, 0.12, 0.13, 0, 1.2, 0.16, S);
    box(0.1, 0.3, 0.11, -0.27, 1.3, 0.05, S);
    box(0.1, 0.3, 0.11, 0.27, 1.3, 0.05, S);
  } else if (pose === 3) {
    armDown(-0.28);
    box(0.1, 0.11, 0.62, 0.25, 1.42, 0.3, S);
    box(0.07, 0.07, 0.1, 0.25, 1.42, 0.65, K);
  } else {
    // Hands on a camera on a tripod in front of them.
    box(0.1, 0.11, 0.4, -0.15, 1.3, 0.2, S, -0.2);
    box(0.1, 0.11, 0.4, 0.15, 1.3, 0.2, S, -0.2);
    box(0.2, 0.16, 0.28, 0, 1.38, 0.46, 0x1b1b1b);
    box(0.08, 0.08, 0.12, 0, 1.38, 0.64, 0x333333);
    for (const a of [0, 2.1, 4.2]) box(0.03, 1.3, 0.03, Math.sin(a) * 0.18, 0.66, 0.46 + Math.cos(a) * 0.18, 0x2a2a2a);
  }
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
}

// The colour of the land on the real roads: alpine tundra with rock and old snow, the dark redwood
// floor, golden coastal grass, the green Appalachian forest floor, and dusty sagebrush country
// with red rock bands.
function groundColour(sc, x, z, h, slope, dRoad, n) {
  const m = noise2(x / 26, z / 26);
  const far = dRoad > 48;
  switch (sc.ground) {
    case 'tundra': {
      let c = [0.34 + m * 0.08, 0.35 + m * 0.07, 0.24 + m * 0.04];
      if (noise2(x / 70 + 3, z / 70) > 0.6) c = [0.3 + n * 0.05, 0.31 + n * 0.05, 0.22]; // greener mats
      if (slope > 0.5) c = [0.42 + n * 0.08, 0.41 + n * 0.08, 0.39 + n * 0.07]; // grey rock and scree
      if (sc.snow && slope < 0.9 && noise2(x / 34 + 11, z / 34 - 4) > 1 - sc.snow * 0.45) c = [0.86 + n * 0.08, 0.88 + n * 0.08, 0.92 + n * 0.06];
      return c;
    }
    case 'redwood': {
      if (slope > 0.8) return [0.24 + n * 0.05, 0.22 + n * 0.04, 0.17];
      return far ? [0.05 + m * 0.04, 0.11 + m * 0.06, 0.06 + m * 0.02] : [0.16 + n * 0.05, 0.14 + n * 0.05, 0.08 + n * 0.03];
    }
    case 'grass': {
      let c = [0.56 + m * 0.1, 0.48 + m * 0.08, 0.26 + m * 0.05];
      if (noise2(x / 60 - 5, z / 60) > 0.7) c = [0.3 + m * 0.06, 0.36 + m * 0.06, 0.18]; // green in the gullies
      if (slope > 0.7) c = [0.47 + n * 0.06, 0.41 + n * 0.05, 0.32];
      return c;
    }
    case 'hardwood': {
      if (slope > 0.75) return [0.32 + n * 0.06, 0.32 + n * 0.06, 0.28 + n * 0.05];
      return far ? [0.08 + m * 0.06, 0.17 + m * 0.08, 0.07 + m * 0.03] : [0.15 + n * 0.05, 0.22 + n * 0.06, 0.09];
    }
    case 'sage': {
      let c = [0.5 + m * 0.08, 0.46 + m * 0.07, 0.35 + m * 0.05];
      if (noise2(x / 45 + 2, z / 45) > 0.66) c = [0.4 + m * 0.05, 0.42 + m * 0.05, 0.3]; // greener draws
      // Red and tan bands in the steep ground.
      if (slope > 0.45) {
        const band = Math.sin(h / 3.5 + noise2(x / 50, z / 50) * 3);
        c = band > 0.2 ? [0.62 + n * 0.06, 0.36 + n * 0.05, 0.24 + n * 0.04] : [0.66 + n * 0.06, 0.56 + n * 0.05, 0.42 + n * 0.04];
      }
      return c;
    }
    default:
      return [0.13 + n * 0.05, 0.19 + n * 0.06, 0.1];
  }
}

export class Mountain {
  // stage: on a route made of several roads (the world map), which one to start and finish on
  // (-1 for the whole route).
  // land: the shape of the ground worked out before, if it was kept; onLand: called with a new one.
  constructor(world, scene, trackId = 'dragon', stage = -1, { land = null, onLand = null } = {}) {
    this.scene = scene;
    this.treeDetail = 1; // how far full-detail trees reach (less on a slow phone)
    scene.userData.plainTrees = (on) => this.#plainTrees(on);
    this.track = TRACKS[trackId] || TRACKS.dragon;
    this.road = this.track.road();
    this.full = { start: this.road.startIndex, finish: this.road.finishIndex };
    this.stage = -1;
    // Link roads off the loop: junctions where you can turn off.
    this.links = this.track.links?.(this.road) ?? [];
    const tw = this.track.town;
    const town = typeof tw === 'function' ? tw(this.road) : tw === false ? { none: true } : tw ? { i: this.road.count - 1, ...tw } : undefined;
    // Bridges on a real road: [{ f0, f1, depth }] -> sample ranges.
    const n1 = this.road.count - 1;
    this.bridges = (this.track.bridges?.() ?? []).map((b) => ({ ...b, i0: Math.round(b.f0 * n1), i1: Math.round(b.f1 * n1) }));
    // A creek beside the road and a valley falling away under it (as sample ranges).
    const cr = this.track.creek?.();
    const creek = cr ? { i0: Math.round(cr.f[0] * n1), i1: Math.round(cr.f[1] * n1), side: cr.side, off: cr.off } : null;
    this.creek = creek;
    const valleys = this.#valleys(this.track.valley?.());
    this.terrain = new Terrain(this.road, { links: this.links, margin: this.road.length > 6000 ? 180 : 260, relief: this.track.relief ?? 110, blend: !!this.track.blend, lakes: this.track.lakes, peak: this.track.peak?.(this.road), stops: this.track.stopsOpts || {}, level: !!this.track.world, town, bridges: this.bridges, creek, valleys, land });
    if (!this.terrain.kept) onLand?.(this.terrain);
    // The scenery changes along a real road: which part of it is nearest, on a coarse grid.
    if (this.track.sceneAt) this.#buildNearGrid();
    this.layout = buildMountainPhysics(world, this.road, this.terrain, this.links, { rails: this.track.rails !== false });
    // Tunnels where the road cuts through a hill (planned first, so nothing else is put inside).
    this.tunnelSpans = this.track.tunnels === false ? [] : planTunnels(this.road, this.terrain, { inZone: (i, side, pad) => this.inZone(i, side, pad), bridges: this.bridges, keepClear: [this.road.startIndex, this.road.finishIndex], force: this.track.tunnelsAt?.() ?? [] });
    this.chunks = []; // { group, x, z, r }
    this.#buildRoad();
    for (const l of this.links) this.#buildRoad(l.road, true);
    this.#buildTerrain();
    this.#buildRails();
    this.tunnels = new Tunnels(world, scene, this.road, this.terrain, this.tunnelSpans);
    this.#buildBridges();
    this.#buildStreetlights();
    this.#buildTrees();
    this.#buildRoadside();
    this.#buildLandmarks();
    if (this.track.haruna) this.#buildHaruna();
    this.#buildLonelyStops();
    this.#buildRoadSigns();
    this.#buildJunctionSigns();
    this.#buildStops();
    // People at the roadside filming, and the cars they came in: thin on the real roads, a proper
    // gallery at the hairpins everywhere.
    if (!this.track.world) this.#buildCrowds(world);
    this.#buildLake();
    this.#buildTown();
    this.#buildLines();
    this.setStage(stage);
    // The wild country beyond: ranges to the horizon, cloud in the valleys, waterfalls.
    this.sunAz = sunAzimuth(this.road);
    this.ranges = new Ranges(scene, this.terrain, { height: this.track.peaks ?? 800, sunAz: this.sunAz });
    let lowest = Infinity;
    for (let i = 0; i < this.road.count; i++) lowest = Math.min(lowest, this.road.y[i]);
    // (Haruna's night view: the lights sit on the land out there.)
    if (this.nightView) {
      const v = this.nightView.pts.geometry.getAttribute('position');
      for (let k = 0; k < v.count; k++) {
        const x = v.getX(k);
        const z = v.getZ(k);
        const T = this.terrain;
        const inside = x > T.x0 && z > T.z0 && x < T.x0 + (T.nx - 1) * T.cell && z < T.z0 + (T.nz - 1) * T.cell;
        v.setY(k, (inside ? T.heightAt(x, z) : this.ranges.heightAt(x, z)) + 9);
      }
    }
    this.cloudSea = new CloudSea(scene, [this.ranges.cx, this.ranges.cz], this.ranges.half * 2, lowest - 22);
    this.waterfalls = buildWaterfalls(this.road, this.terrain, this.#waterfallSpots(), (g, x, z, r) => this.#addChunk(g, x, z, r));
  }

  // A blue Japanese-style road sign at the start of each road of the route: its number, name and
  // length, facing the traffic coming in.
  #buildRoadSigns() {
    const stages = this.track.stages;
    if (!stages || this.track.shrines === false) return;
    const road = this.road;
    const postMat = new THREE.MeshLambertMaterial({ color: 0x9aa0a6 });
    const backMat = new THREE.MeshLambertMaterial({ color: 0x5d636a });
    const post = new THREE.CylinderGeometry(0.07, 0.07, 3.1, 6);
    post.translate(0, 1.55, 0);
    stages.forEach((st, k) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 112;
      const g = c.getContext('2d');
      g.fillStyle = '#1d4fa3';
      g.fillRect(0, 0, 256, 112);
      g.strokeStyle = '#f2f4f7';
      g.lineWidth = 5;
      g.strokeRect(7, 7, 242, 98);
      g.fillStyle = '#f2f4f7';
      g.textAlign = 'center';
      g.font = 'bold 15px sans-serif';
      g.fillText(`ROAD ${k + 1}`, 128, 30);
      let size = 32;
      g.font = `bold ${size}px sans-serif`;
      while (g.measureText(st.name).width > 222 && size > 16) g.font = `bold ${--size}px sans-serif`;
      g.fillText(st.name, 128, 66);
      g.font = 'bold 19px sans-serif';
      g.fillText(`${((st.s1 - st.s0) / 1000).toFixed(1)} km`, 128, 93);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const face = new THREE.MeshLambertMaterial({ map: tex });
      const board = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 0.08), [backMat, backMat, backMat, backMat, face, backMat]);
      // Just past where the road begins, on the left verge.
      let i = Math.round(st.s0 / STEP) + 8;
      for (let n = 0; n < 20 && this.#onLot(...(() => { const p = road.pointAt(i, road.w.RAIL + 1.8); return [p[0], p[2]]; })(), i, 2); n++) i += 4;
      const p = road.pointAt(i, road.w.RAIL + 1.8);
      const y = this.terrain.heightAt(p[0], p[2]);
      const g3 = new THREE.Group();
      board.position.set(0, 3.1, 0);
      const l = new THREE.Mesh(post, postMat);
      const r = new THREE.Mesh(post, postMat);
      l.position.set(-1.1, 0, -0.06);
      r.position.set(1.1, 0, -0.06);
      g3.add(board, l, r);
      g3.position.set(p[0], Math.min(y, p[1]) - 0.1, p[2]);
      // Face the oncoming car, turned a little toward the road.
      g3.rotation.y = road.heading[i] + Math.PI - 0.25;
      g3.traverse((o) => {
        if (o.isMesh) o.castShadow = true;
      });
      this.#addChunk(g3, p[0], p[2], 6);
    });
  }

  // A green direction sign before each junction: which road the turning leads to, with an arrow.
  #buildJunctionSigns() {
    const road = this.road;
    const stages = this.track.stages || [];
    const postMat = new THREE.MeshLambertMaterial({ color: 0x9aa0a6 });
    const backMat = new THREE.MeshLambertMaterial({ color: 0x5d636a });
    const post = new THREE.CylinderGeometry(0.07, 0.07, 2.9, 6);
    post.translate(0, 1.45, 0);
    for (const l of this.links) {
      for (const [i, side, to] of [
        [l.a, l.sideA, l.to],
        [l.b, l.sideB, l.from],
      ]) {
        const name = stages[to]?.name || 'Link road';
        // One sign for each direction of travel, 30 m before the turning, on the turning's side
        // for one and across the road for the other.
        for (const dir of [1, -1]) {
          const k = i - dir * 15;
          if (k < 2 || k > road.count - 3) continue;
          const c = document.createElement('canvas');
          c.width = 256;
          c.height = 96;
          const g = c.getContext('2d');
          g.fillStyle = '#1f7a45';
          g.fillRect(0, 0, 256, 96);
          g.strokeStyle = '#f2f4f7';
          g.lineWidth = 5;
          g.strokeRect(6, 6, 244, 84);
          g.fillStyle = '#f2f4f7';
          // Which way to turn, as the driver sees it: the junction is on the left of the road (as
          // the loop runs) when side is +1; driving the other way it is on the right.
          const left = side * dir > 0;
          g.font = 'bold 46px sans-serif';
          g.textAlign = 'center';
          g.fillText(left ? '\u2190' : '\u2192', left ? 36 : 220, 64);
          let size = 28;
          g.font = `bold ${size}px sans-serif`;
          while (g.measureText(name).width > 170 && size > 14) g.font = `bold ${--size}px sans-serif`;
          g.fillText(name, left ? 144 : 112, 58);
          g.font = 'bold 14px sans-serif';
          g.fillText('LINK ROAD', left ? 144 : 112, 80);
          const tex = new THREE.CanvasTexture(c);
          tex.colorSpace = THREE.SRGBColorSpace;
          const face = new THREE.MeshLambertMaterial({ map: tex });
          const board = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1, 0.07), [backMat, backMat, backMat, backMat, face, backMat]);
          board.position.y = 2.9;
          const p0 = new THREE.Mesh(post, postMat);
          const p1 = new THREE.Mesh(post, postMat);
          p0.position.set(-0.9, 0, -0.05);
          p1.position.set(0.9, 0, -0.05);
          const grp = new THREE.Group();
          grp.add(board, p0, p1);
          // On the driver's left (Japan drives on the left).
          const l2 = dir * (road.w.RAIL + 1.6);
          const p = road.pointAt(k, l2);
          grp.position.set(p[0], Math.min(p[1], this.terrain.heightAt(p[0], p[2])) - 0.1, p[2]);
          grp.rotation.y = road.heading[k] + (dir > 0 ? Math.PI : 0) - 0.2 * dir;
          grp.traverse((o) => {
            if (o.isMesh) o.castShadow = true;
          });
          this.#addChunk(grp, p[0], p[2], 6);
        }
      }
    }
  }

  // True when (x, z) is on, or within `pad` metres of, a pull-off or lot next to sample i.
  #onLot(x, z, i, pad) {
    const road = this.road;
    const h = road.heading[i];
    const lat = (x - road.x[i]) * Math.cos(h) - (z - road.z[i]) * Math.sin(h);
    const side = lat >= 0 ? 1 : -1;
    for (const zn of this.terrain.zones) {
      if (zn.side !== side || i < zn.i0 - 4 || i > zn.i1 + 4) continue;
      const k = Math.max(zn.i0, Math.min(zn.i1, i));
      if (Math.abs(lat) < zn.outerAt(k) + pad) return true;
    }
    return false;
  }

  // The creek beside the road: a ribbon of water in its bed, with stones along the banks.
  #buildCreek() {
    const cr = this.creek;
    if (!cr) return;
    const road = this.road;
    const t = this.terrain;
    const water = new THREE.MeshLambertMaterial({ color: 0x24404a, emissive: 0x08141a });
    const foam = new THREE.MeshLambertMaterial({ color: 0xb8c4c4 });
    const stone = new THREE.MeshLambertMaterial({ color: 0x77736a, flatShading: true });
    const stoneGeo = new THREE.IcosahedronGeometry(0.5, 0);
    const SEG = 40; // samples per piece
    for (let a = cr.i0; a < cr.i1; a += SEG) {
      const b = Math.min(cr.i1, a + SEG);
      const pos = [];
      const idx = [];
      for (let i = a; i <= b; i++) {
        // Water level: a little under the banks, falling with the road.
        const y = road.y[i] - 2.0;
        for (const w of [-2.3, 2.3]) {
          const [x, , z] = road.pointAt(i, cr.side * (cr.off + w));
          pos.push(x, y, z);
        }
        const k = (i - a) * 2;
        if (i < b) idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const g = new THREE.Group();
      const m = new THREE.Mesh(geo, water);
      m.material.side = THREE.DoubleSide;
      g.add(m);
      // Stones on the banks and a few in the water, with white water round them.
      for (let i = a; i < b; i += 3) {
        const r = noise2(i * 0.31, 7);
        if (r < 0.35) continue;
        const w = (noise2(i * 0.7, 3) - 0.5) * 6.5;
        const [x, , z] = road.pointAt(i, cr.side * (cr.off + w));
        const st = new THREE.Mesh(stoneGeo, stone);
        const sc = 0.3 + r * 0.6;
        st.scale.set(sc * 1.3, sc * 0.7, sc);
        st.rotation.y = r * 9;
        st.position.set(x, Math.max(road.y[i] - 2.3, t.heightAt(x, z) + 0.05), z);
        g.add(st);
        if (Math.abs(w) < 2) {
          const f = new THREE.Mesh(new THREE.CircleGeometry(sc * 0.9, 8), foam);
          f.rotation.x = -Math.PI / 2;
          f.position.set(x, road.y[i] - 1.97, z);
          g.add(f);
        }
      }
      const mid = Math.floor((a + b) / 2);
      this.#addChunk(g, road.x[mid], road.z[mid], SEG * STEP * 0.7);
    }
  }

  // The valley under a ridge road: a chain of deep bowls down one side, each kept clear of the
  // road's other legs, its floor far below.
  #valleys(v) {
    if (!v) return [];
    const road = this.road;
    const n1 = road.count - 1;
    const i0 = Math.round(v.f[0] * n1);
    const i1 = Math.round(v.f[1] * n1);
    const out = [];
    const clash = (x, z, R, i) => {
      for (let j = 0; j < road.count; j += 3) {
        if (j > i - 15 && j < i + 15) continue;
        if (Math.hypot(road.x[j] - x, road.z[j] - z) < R + 18) return true;
      }
      return false;
    };
    for (let i = i0; i <= i1; i += 30) {
      const h = road.heading[i];
      const sx = Math.cos(h) * v.side;
      const sz = -Math.sin(h) * v.side;
      let R = 190;
      while (R > 70 && clash(road.x[i] + sx * (R + 20), road.z[i] + sz * (R + 20), R, i)) R -= 20;
      if (R <= 70) continue;
      out.push({ x: road.x[i] + sx * (R + 20), z: road.z[i] + sz * (R + 20), r: R, top: road.y[i] + 4, floor: road.y[i] - R * 1.2 });
    }
    return out;
  }

  // True when sample i on `side` is inside (or within `pad` samples of) a pull-off or lot.
  // Is sample i (at distance d from the road) inside a tunnel or the hill over it?
  inTunnel(i, d = 0, pad = 4) {
    return (this.tunnelSpans || []).some((sp) => i >= sp.a - pad && i <= sp.b + pad && d < sp.W + 28);
  }

  // How far inside a tunnel distance s along the road is (0 outside .. 1 inside).
  tunnelAt(s) {
    return this.tunnels?.at(s) ?? 0;
  }

  inZone(i, side, pad = 3) {
    for (const z of this.terrain.zones) if (z.side === side && i >= z.i0 - pad && i <= z.i1 + pad) return true;
    // A junction is kept clear the same way.
    for (const l of this.links ?? []) {
      if (l.sideA === side && Math.abs(i - l.a) <= JUNCTION + pad) return true;
      if (l.sideB === side && Math.abs(i - l.b) <= JUNCTION + pad) return true;
    }
    return false;
  }

  // ---------- Pull-offs, the gas station and the car-show lot ----------
  #buildStops() {
    const road = this.road;
    const zones = this.terrain.zones;
    const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
    const surfMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false });
    const beamMat = new THREE.MeshLambertMaterial({ color: 0xd8dade, side: THREE.DoubleSide });
    const postMat = lambert(0x8c9096);
    const white = new THREE.MeshBasicMaterial({ color: 0xe8e6dc });
    for (const z of zones) {
      const group = new THREE.Group();
      // Surface: asphalt for pull-offs and the show lot, pale concrete for the station.
      const cols = 7;
      const pos = [];
      const col = [];
      const idx = [];
      const gravel = z.kind === 'home' || z.lot?.surface === 'gravel';
      const base = z.kind === 'station' ? [0.42, 0.41, 0.39] : gravel ? [0.36, 0.33, 0.28] : [0.2, 0.2, 0.22];
      for (let j = z.i0; j <= z.i1; j++) {
        const outer = Math.max(z.outerAt(j), z.inner + 0.3);
        for (let c = 0; c < cols; c++) {
          const l = z.inner + ((outer - z.inner) * c) / (cols - 1);
          const p = road.pointAt(j, z.side * l);
          pos.push(p[0], z.heightAt(road, j, l) + 0.01, p[2]);
          const n = noise2(p[0] * 0.4, p[2] * 0.4) * 0.05;
          col.push(base[0] + n, base[1] + n, base[2] + n);
        }
      }
      for (let r = 0; r < z.i1 - z.i0; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const a = r * cols + c;
          idx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const surf = new THREE.Mesh(g, surfMat);
      surf.material.side = THREE.DoubleSide;
      group.add(surf);
      // Guardrail round the outer edge.
      const beam = [];
      for (let j = z.i0; j < z.i1; j++) {
        const la = z.outerAt(j) + 0.3;
        const lb = z.outerAt(j + 1) + 0.3;
        const a = road.pointAt(j, z.side * la);
        const b = road.pointAt(j + 1, z.side * lb);
        const ya = z.heightAt(road, j, la);
        const yb = z.heightAt(road, j + 1, lb);
        for (const v of [[a[0], ya + 0.45, a[2]], [b[0], yb + 0.45, b[2]], [b[0], yb + 0.78, b[2]], [a[0], ya + 0.45, a[2]], [b[0], yb + 0.78, b[2]], [a[0], ya + 0.78, a[2]]]) beam.push(...v);
        if (j % 2 === 0) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.1), postMat);
          post.position.set(a[0], ya + 0.4, a[2]);
          group.add(post);
        }
      }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.Float32BufferAttribute(beam, 3));
      bg.computeVertexNormals();
      // Wooden rail at your place and at the forest entrance; a low stone wall at the overlooks.
      const railMat = z.kind === 'home' || z.lot?.wood ? lambert(0x7a5a38, { side: THREE.DoubleSide }) : z.lot?.stone ? lambert(0x7d7a70, { side: THREE.DoubleSide, flatShading: true }) : beamMat;
      group.add(new THREE.Mesh(bg, railMat));

      const at = (pt, obj, dy = 0) => {
        obj.position.set(pt.x, pt.y + dy, pt.z);
        obj.rotation.y = pt.yaw;
        group.add(obj);
        return obj;
      };
      if (z.kind === 'station') this.#station(z, at, lambert);
      if (z.kind === 'show') {
        const lay = showLayout(road, z);
        // Painted bays: a white line between each pair of cars, square to the road.
        for (const b of lay.bays) {
          const line = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 0.12).rotateX(-Math.PI / 2), white);
          line.rotation.order = 'YXZ';
          at(b, line, 0.03);
        }
        this.#cabin(lay.cabin, at, lambert, z.side);
      }
      if (z.kind === 'home') this.#home(z, at, lambert);
      if (z.kind === 'lot') this.#lot(z, at, lambert, group);
      group.traverse((o) => {
        if (o.isMesh) o.receiveShadow = o.castShadow = true;
      });
      const mid = zonePoint(road, z, 0.5, z.inner + z.width / 2);
      this.#addChunk(group, mid.x, mid.z, (z.i1 - z.i0) * STEP * 0.6 + z.width);
    }
  }

  // People at the roadside, each one mesh (shared shapes, colours baked in) so they can turn to
  // watch you go by. Grouped by stretch of road so the distance culling hides them in batches.
  #buildCrowds(world) {
    // Quiet roads: hardly anyone about, the odd car pulled over, a couple of people at a lot.
    const crowd = crowdsFor(this.road, this.terrain, { seed: this.road.count, busy: 0.35, hairpins: 1 });
    addCrowdColliders(world, crowd);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const shapes = new Map();
    const groups = new Map();
    this.crowds = [];
    for (const p of crowd.people) {
      const key = `${p.pose}:${p.look.join(',')}`;
      if (!shapes.has(key)) shapes.set(key, personGeometry(p.pose, p.look));
      const m = new THREE.Mesh(shapes.get(key), mat);
      m.position.set(p.x, p.y, p.z);
      m.rotation.y = p.yaw;
      m.castShadow = true;
      const k = Math.floor(p.i / ROAD_CHUNK);
      if (!groups.has(k)) groups.set(k, { group: new THREE.Group(), people: [], x: 0, z: 0 });
      const g = groups.get(k);
      g.group.add(m);
      g.people.push({ m, yaw: p.yaw, x: p.x, y: p.y, z: p.z, phase: (p.x * 7.3 + p.z) % 6.28 });
    }
    for (const c of crowd.cars) {
      const car = parkedCar(c.paint);
      car.position.set(c.x, c.y, c.z);
      car.rotation.y = c.yaw;
      const k = Math.floor(this.road.nearestIndex(c.x, c.z) / ROAD_CHUNK);
      if (!groups.has(k)) groups.set(k, { group: new THREE.Group(), people: [], x: 0, z: 0 });
      groups.get(k).group.add(car);
    }
    for (const [k, g] of groups) {
      const mid = Math.min(this.road.count - 1, k * ROAD_CHUNK + ROAD_CHUNK / 2);
      g.x = this.road.x[mid];
      g.z = this.road.z[mid];
      this.#addChunk(g.group, g.x, g.z, ROAD_CHUNK * STEP * 0.6 + 20);
      this.crowds.push(g);
    }
    this.crowdTime = 0;
  }

  // How many people are watching from within `r` metres of (x, z): the gallery you're passing.
  // Those people start cheering (a bounce and arms up, for a few seconds).
  cheerAt(x, z, r = 16) {
    if (!this.crowds) return 0;
    let n = 0;
    for (const g of this.crowds) {
      if ((g.x - x) ** 2 + (g.z - z) ** 2 > 140 * 140) continue;
      for (const p of g.people)
        if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) {
          n++;
          p.cheer = 3 + Math.random();
        }
    }
    return n;
  }

  // The people near the car turn to follow it, and shift their weight now and then; cheering
  // ones bounce on their toes.
  #updateCrowds(cam, dt) {
    if (!this.crowds) return;
    this.crowdTime += dt;
    const t = this.crowdTime;
    for (const g of this.crowds) {
      if (!g.group.visible || (g.x - cam.x) ** 2 + (g.z - cam.z) ** 2 > 200 * 200) continue;
      for (const p of g.people) {
        if (p.cheer > 0) {
          p.cheer -= dt;
          p.m.position.y = p.y + Math.abs(Math.sin(t * 9 + p.phase * 3)) * 0.16 * Math.min(1, p.cheer);
        } else if (p.m.position.y !== p.y) p.m.position.y = p.y;
        const d2 = (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2;
        let want = p.yaw + Math.sin(t * 0.4 + p.phase) * 0.25;
        if (d2 < 110 * 110) {
          let to = Math.atan2(cam.x - p.x, cam.z - p.z) - p.yaw;
          while (to > Math.PI) to -= 2 * Math.PI;
          while (to < -Math.PI) to += 2 * Math.PI;
          want = p.yaw + Math.max(-1.7, Math.min(1.7, to));
        }
        let e = want - p.m.rotation.y;
        while (e > Math.PI) e -= 2 * Math.PI;
        while (e < -Math.PI) e += 2 * Math.PI;
        p.m.rotation.y += e * Math.min(1, dt * 4);
      }
    }
  }

  // A named lot on a real road: its sign, parked cars, and at Looking Glass Falls the falls.
  #lot(z, at, lambert, group) {
    const road = this.road;
    const lay = lotLayout(road, z);
    const lot = z.lot || {};
    // Only one sign for a turnaround split across both sides of the road.
    if (lot.label && !(lot.culdesac && z.side < 0)) {
      const lines = lot.label;
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const g = c.getContext('2d');
      // Brown park-service board with a cream border and lettering.
      g.fillStyle = '#5a3b22';
      g.fillRect(0, 0, 256, 128);
      g.strokeStyle = '#e8dcb8';
      g.lineWidth = 5;
      g.strokeRect(7, 7, 242, 114);
      g.fillStyle = '#efe4c2';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      lines.forEach((t, k) => {
        const size = k === 0 ? 30 : 20;
        g.font = `bold ${size}px sans-serif`;
        const y = 64 + (k - (lines.length - 1) / 2) * 34;
        g.fillText(t, 128, y, 228);
      });
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Group();
      const board = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 0.12), [lambert(0x4a3020), lambert(0x4a3020), lambert(0x4a3020), lambert(0x4a3020), lambert(0xffffff, { map: tex }), lambert(0xffffff, { map: tex })]);
      board.position.y = 1.7;
      sign.add(board);
      for (const x of [-1.2, 1.2]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.7, 0.16), lambert(0x4a3020));
        post.position.set(x, 0.85, 0);
        sign.add(post);
      }
      // Square to the traffic, readable from both ways.
      at(lay.sign, sign);
    }
    // Parked cars along the back of the lot.
    const paints = [0xa8322a, 0x2c4f8a, 0xd8d8d0, 0x2d2f33, 0x6c7a52, 0xc79a2a];
    lay.cars.forEach((pt, k) => {
      const car = parkedCar((k * 3 + z.i0) % 6);
      // Nosed in, square to the back of the lot.
      const c2 = at(pt, car);
      c2.rotation.y = pt.yaw + (Math.PI / 2) * z.side;
    });
    // A rest stop: a pair of glowing vending machines at the back of the lot.
    if (lot.vending) {
      const front = document.createElement('canvas');
      front.width = 32;
      front.height = 64;
      const g = front.getContext('2d');
      g.fillStyle = '#e9eef2';
      g.fillRect(0, 0, 32, 64);
      g.fillStyle = '#f7fbff';
      g.fillRect(2, 3, 28, 30);
      const cans = ['#c4261d', '#1d5fb4', '#e0a020', '#2f8a3c', '#f2f2f2', '#6b3a1e'];
      for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) {
        g.fillStyle = cans[(r * 5 + k * 3) % cans.length];
        g.fillRect(3 + k * 4.5, 5 + r * 10, 3, 6);
      }
      g.fillStyle = '#1b1f23';
      g.fillRect(4, 52, 24, 7);
      const tex = new THREE.CanvasTexture(front);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.NearestFilter;
      const body = lambert(0xd9dee2);
      const faceMat = new THREE.MeshBasicMaterial({ map: tex });
      const pair = new THREE.Group();
      for (const x of [-0.55, 0.55]) {
        const mm = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.85, 0.75), [body, body, body, body, faceMat, body]);
        mm.position.set(x, 0.93, 0);
        mm.castShadow = true;
        pair.add(mm);
      }
      const glowL = new THREE.PointLight(0xd8ecff, 1.2, 7, 2);
      glowL.position.set(0, 1.4, 1.0);
      pair.add(glowL);
      const spot = zonePoint(road, z, 0.75, z.inner + Math.max(3, z.width - 1.6));
      const placed = at(spot, pair);
      placed.rotation.y = spot.yaw + (Math.PI / 2) * z.side + Math.PI;
    }
    // Looking Glass Falls: a sheet of water down a rock face into a pool, out past the lot.
    if (lay.falls) {
      const f = lay.falls;
      const base = f.y - 0.6;
      const fall = new THREE.Group();
      fall.position.set(f.x, base, f.z);
      this.fallsAt = [f.x, base, f.z];
      fall.rotation.y = f.yaw - (Math.PI / 2) * z.side; // facing the road
      const rock = lambert(0x77766e, { flatShading: true });
      const rg = new THREE.DodecahedronGeometry(1, 0);
      for (let k = 0; k < 26; k++) {
        const r = 2.5 + noise2(k, 3) * 3;
        const m = new THREE.Mesh(rg, rock);
        // Boulders heaped either side of the falls, leaving the water's chute clear.
        const sx = (k % 2 ? 1 : -1) * (5 + r * 0.8 + noise2(k, 1) * 6);
        m.position.set(sx, 1 + (k % 7) * 3.4, -3.5 - noise2(1, k) * 2);
        m.scale.set(r * 1.4, r, r);
        fall.add(m);
      }
      const cliff = new THREE.Mesh(new THREE.BoxGeometry(20, 26, 4), rock);
      cliff.position.set(0, 11, -4.5);
      fall.add(cliff);
      const wc = document.createElement('canvas');
      wc.width = 16;
      wc.height = 64;
      const wg = wc.getContext('2d');
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 16; x++) {
          const k = 190 + Math.random() * 65;
          wg.fillStyle = `rgb(${k - 20},${k},${255})`;
          wg.fillRect(x, y, 1, 1);
        }
      }
      const wt = new THREE.CanvasTexture(wc);
      wt.colorSpace = THREE.SRGBColorSpace;
      wt.wrapT = THREE.RepeatWrapping;
      this.fallsTex = wt;
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 23), new THREE.MeshBasicMaterial({ map: wt, transparent: true, opacity: 0.9, side: THREE.DoubleSide, fog: true }));
      sheet.position.set(0, 12.2, -2.3);
      fall.add(sheet);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(5, 20).rotateX(-Math.PI / 2), lambert(0x1d4a52, { emissive: 0x0a1c20 }));
      pool.position.set(0, 0.75, 0.5);
      fall.add(pool);
      const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(235,245,255,0.7)', 'rgba(235,245,255,0)'), depthWrite: false, fog: true }));
      mist.scale.set(10, 6, 1);
      mist.position.set(0, 2.5, 0);
      fall.add(mist);
      this.#addChunk(fall, f.x, f.z, 40);
    }
  }

  // Gas station: BW Racing Fuels. A canopy over four pumps with the brand on its fascia, a kiosk
  // with an OPEN / CLOSED sign, vending machines, an ice chest, bins, an air stand, a tall price
  // sign by the road, and a box truck parked out of the way.
  #station(z, at, lambert) {
    const road = this.road;
    const st = stationLayout(road, z);
    const side = z.side;
    const toRoad = -side; // local x pointing back toward the road
    const red = lambert(0xc8241d);
    const blue = lambert(0x1f4fb4);
    const whiteM = lambert(0xeeeeea);
    const grey = lambert(0x9a9a96);
    const dark = lambert(0x2a2c31);
    const black = lambert(0x161618);
    const basic = (color) => new THREE.MeshBasicMaterial({ color });
    const box = (w, h, d, mat, x, y, zz, parent) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, zz);
      parent.add(m);
      return m;
    };
    const plane = (w, h, mat, x, y, zz, rotY, parent) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.position.set(x, y, zz);
      m.rotation.y = rotY;
      parent.add(m);
      return m;
    };
    const brandMat = new THREE.MeshBasicMaterial({ map: brandTex(1024, 128, true) });
    const logoMat = new THREE.MeshBasicMaterial({ map: brandTex(512, 256, false) });

    // ---- Canopy ----
    const canopy = new THREE.Group();
    box(11, 0.32, 15, whiteM, 0, 5.4, 0, canopy);
    // Deep fascia round the edge, with the brand on all four sides.
    box(11.2, 0.9, 15.2, whiteM, 0, 5.05, 0, canopy);
    box(11.25, 0.14, 15.25, red, 0, 4.62, 0, canopy);
    box(11.25, 0.08, 15.25, blue, 0, 4.52, 0, canopy);
    for (const sx of [1, -1]) plane(14, 0.82, brandMat, sx * 5.62, 5.05, 0, sx * (Math.PI / 2), canopy);
    for (const sz of [1, -1]) plane(10.4, 0.82, brandMat, 0, 5.05, sz * 7.62, sz > 0 ? 0 : Math.PI, canopy);
    // Lit panels under the canopy (they glow after dark).
    const under = new THREE.Mesh(new THREE.PlaneGeometry(9, 13).rotateX(Math.PI / 2), basic(0xfff4dc));
    under.position.y = 4.45;
    canopy.add(under);
    this.lampGlows.push(under);
    at(st.canopy, canopy);
    for (const p of st.pillars) {
      const pillar = new THREE.Group();
      box(0.4, 4.5, 0.4, whiteM, 0, 2.25, 0, pillar);
      box(0.46, 0.5, 0.46, red, 0, 0.25, 0, pillar);
      at(p, pillar);
    }
    // ---- Pumps: island, kerb, bollards, pump with hoses, price display and a bin ----
    for (const p of st.pumps) {
      const pump = new THREE.Group();
      box(1.5, 0.2, 3.2, grey, 0, 0.1, 0, pump);
      box(1.6, 0.06, 3.3, lambert(0xd9c22a), 0, 0.22, 0, pump);
      for (const zz of [-1.45, 1.45]) {
        box(0.16, 0.9, 0.16, lambert(0xd9c22a), 0, 0.65, zz, pump);
      }
      box(0.75, 1.6, 0.55, whiteM, 0, 1.0, 0, pump);
      box(0.8, 0.32, 0.6, red, 0, 1.95, 0, pump);
      box(0.8, 0.07, 0.6, blue, 0, 1.76, 0, pump);
      for (const sx of [1, -1]) {
        plane(0.42, 0.24, basic(0x9fe08a), sx * 0.38, 1.4, 0, sx * (Math.PI / 2), pump);
        plane(0.42, 0.14, basic(0xffb000), sx * 0.38, 1.12, 0, sx * (Math.PI / 2), pump);
        // Nozzle holster and a looping hose.
        box(0.1, 0.22, 0.12, black, sx * 0.43, 0.95, 0.18, pump);
        const hose = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.025, 4, 10, Math.PI), black);
        hose.position.set(sx * 0.46, 0.7, 0.18);
        hose.rotation.set(0, Math.PI / 2, Math.PI);
        pump.add(hose);
      }
      box(0.35, 0.6, 0.35, lambert(0x2f6b4f), 0, 0.5, 1.1, pump); // bin
      at(p, pump);
    }
    // ---- Kiosk ----
    const kiosk = new THREE.Group();
    box(5.2, 3.2, 8.4, lambert(0xd8d4c8), 0, 1.6, 0, kiosk);
    box(5.6, 0.3, 8.8, dark, 0, 3.35, 0, kiosk);
    box(5.62, 0.5, 8.82, red, 0, 3.0, 0, kiosk);
    const front = toRoad * 2.61;
    const rot = toRoad * (Math.PI / 2);
    plane(5.4, 1.5, basic(0xffe2a6), front, 1.5, -1.3, rot, kiosk); // shop window
    plane(1.2, 2.2, lambert(0x3a4a5a), front, 1.1, 2.6, rot, kiosk); // glass door
    plane(4.6, 0.46, logoMat, front * 1.002, 3.0, -1.3, rot, kiosk);
    // OPEN (day and sunset) or CLOSED (night) glowing in the window.
    const openSign = plane(1.1, 0.4, new THREE.MeshBasicMaterial({ map: neonTex('OPEN', '#ff3a3a', '#ffd0d0') }), front * 1.004, 1.75, 1.0, rot, kiosk);
    const closedSign = plane(1.3, 0.4, new THREE.MeshBasicMaterial({ map: neonTex('CLOSED', '#6a7486', '#c8d0dc') }), front * 1.004, 1.75, 1.0, rot, kiosk);
    this.openSigns = { open: openSign, closed: closedSign };
    // Vending machines, an ice chest and bins along the front wall.
    const vend = [basic(0xdff4ff), basic(0xffe0e0)];
    vend.forEach((m, k) => {
      const v = box(0.9, 1.85, 0.75, m, toRoad * 3.05, 0.93, -4.6 + k * 1.0, kiosk);
      v.rotation.y = rot;
    });
    box(0.7, 0.9, 1.4, lambert(0x2f6fb8), toRoad * 3.0, 0.45, 4.0, kiosk); // ice chest
    box(0.72, 0.15, 1.42, whiteM, toRoad * 3.0, 0.95, 4.0, kiosk);
    for (const zz of [-3.0, 3.6]) box(0.4, 0.75, 0.4, lambert(0x3a3c40), toRoad * 3.2, 0.38, zz, kiosk);
    // Stacked oil cans by the door.
    for (let k = 0; k < 6; k++) box(0.22, 0.3, 0.22, k % 2 ? blue : red, toRoad * 3.1, 0.15 + Math.floor(k / 3) * 0.32, 1.7 + (k % 3) * 0.25, kiosk);
    // Roof clutter: an AC unit and a vent.
    box(1.2, 0.6, 1.0, grey, 0.8, 3.8, -2, kiosk);
    box(0.3, 0.5, 0.3, grey, -1, 3.75, 2, kiosk);
    at(st.kiosk, kiosk);

    // ---- Tall price sign by the road ----
    const pylon = new THREE.Group();
    box(0.35, 6.5, 0.35, dark, 0, 3.25, 0, pylon);
    box(0.3, 2.2, 2.6, whiteM, 0, 6.3, 0, pylon);
    for (const sx of [1, -1]) {
      plane(2.4, 1.2, logoMat, sx * 0.16, 6.75, 0, sx * (Math.PI / 2), pylon);
      plane(2.4, 0.8, new THREE.MeshBasicMaterial({ map: priceTex() }), sx * 0.16, 5.7, 0, sx * (Math.PI / 2), pylon);
    }
    pylon.rotation.y = Math.PI / 2;
    const pylonWrap = new THREE.Group();
    pylonWrap.add(pylon);
    at(st.pylon, pylonWrap);

    // ---- Air and water stand ----
    const air = new THREE.Group();
    box(0.5, 1.3, 0.4, lambert(0x1f4fb4), 0, 0.65, 0, air);
    box(0.52, 0.25, 0.42, red, 0, 1.4, 0, air);
    at(st.air, air);

    // ---- Box truck parked at the back of the lot ----
    const truck = new THREE.Group();
    box(2.4, 2.6, 5.2, whiteM, 0, 1.95, -0.9, truck); // box
    plane(4.6, 0.7, logoMat, -1.21, 2.4, -0.9, -Math.PI / 2, truck);
    plane(4.6, 0.7, logoMat, 1.21, 2.4, -0.9, Math.PI / 2, truck);
    box(2.3, 1.9, 1.7, lambert(0x2f5a8a), 0, 1.45, 2.55, truck); // cab
    plane(2.0, 0.8, lambert(0x1a2430), 0, 1.85, 3.41, 0, truck); // windscreen
    box(2.35, 0.35, 0.2, dark, 0, 0.6, 3.45, truck); // bumper
    box(2.2, 0.25, 7.2, dark, 0, 0.6, 0.1, truck); // chassis
    for (const [x, zz] of [[1.05, 2.4], [-1.05, 2.4], [1.05, -2.2], [-1.05, -2.2], [1.05, -1.3], [-1.05, -1.3]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 12).rotateZ(Math.PI / 2), black);
      w.position.set(x, 0.45, zz);
      truck.add(w);
    }
    at(st.truck, truck);

    // ---- Kerbs and lines on the forecourt ----
    const kerb = lambert(0xbdbab0);
    const line = basic(0xe8e6dc);
    for (const f of [0.2, 0.8]) {
      const p = zonePoint(road, z, f, z.inner + 11);
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.15).rotateX(-Math.PI / 2), line);
      at(p, stripe, 0.03);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 30), kerb);
    at(zonePoint(road, z, 0.5, z.inner + 23.4), back, 0.1);
  }

  // Parts cabin on the car-show lot: log walls, a pitched roof, a porch and a sign.
  // Your place in the forest: a log cabin and the workshop beside it, its roller door open with the
  // light on inside. Driving in through the door takes you into the workshop (see main.js).
  #home(z, at, lambert) {
    const road = this.road;
    const side = z.side;
    const h = homeLayout(road, z);
    // Where the game watches for you driving in, and where you come back out.
    const out = Math.atan2(-side * Math.cos(h.exit.yaw), side * Math.sin(h.exit.yaw)); // facing the road
    this.home = { door: h.door, exit: { pos: [h.exit.x, h.exit.y + 0.8, h.exit.z], yaw: out, index: h.exit.j }, i: z.i0 };
    const front = -side; // local x toward the road

    // ---- The cabin ----
    const cabin = new THREE.Group();
    const logs = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.0, 5.2), lambert(0x7a5434, { flatShading: true }));
    logs.position.y = 1.5;
    cabin.add(logs);
    for (let y = 0.3; y < 3.0; y += 0.4) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.06, 5.3), lambert(0x4a321e));
      seam.position.y = y;
      cabin.add(seam);
    }
    const roofGeo = new THREE.CylinderGeometry(0.01, 4.7, 2.2, 4, 1);
    roofGeo.rotateY(Math.PI / 4);
    roofGeo.scale(1.05, 1, 0.85);
    const roof = new THREE.Mesh(roofGeo, lambert(0x2f3a2c, { flatShading: true }));
    roof.position.y = 4.1;
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.2, 0.7), lambert(0x6d6a63, { flatShading: true }));
    chimney.position.set(-front * 1.6, 4.1, 1.4);
    const porch = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.2, 5.2), lambert(0x6a4a2e));
    porch.position.set(front * 3.9, 0.1, 0);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.0), lambert(0x3a2616));
    door.position.set(front * 3.21, 1.0, -0.6);
    door.rotation.y = front * (Math.PI / 2);
    const warm = new THREE.MeshBasicMaterial({ color: 0xffcf7a });
    for (const zz of [1.3, -2.0]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.8), warm);
      win.position.set(front * 3.21, 1.7, zz);
      win.rotation.y = front * (Math.PI / 2);
      cabin.add(win);
    }
    for (const zz of [-2.4, 2.4]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.14), lambert(0x5a3c22));
      post.position.set(front * 4.55, 1.2, zz);
      cabin.add(post);
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 5.4), lambert(0x2f3a2c));
    awning.position.set(front * 3.95, 2.45, 0);
    awning.rotation.z = front * 0.18;
    cabin.add(roof, chimney, porch, door, awning);
    at(h.cabin, cabin);

    // ---- The workshop ----
    const tex = (w, hgt, draw) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = hgt;
      draw(c.getContext('2d'));
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    };
    const ribs = tex(64, 64, (g) => {
      g.fillStyle = '#8e969c';
      g.fillRect(0, 0, 64, 64);
      for (let x = 0; x < 64; x += 8) {
        g.fillStyle = '#6f777d';
        g.fillRect(x, 0, 3, 64);
        g.fillStyle = '#aab1b6';
        g.fillRect(x + 3, 0, 1, 64);
      }
    });
    ribs.repeat.set(4, 1);
    const metal = lambert(0xffffff, { map: ribs });
    const shop = new THREE.Group();
    const D = 8; // deep (x)
    const Wd = 7; // wide (z)
    const H = 3.6;
    const doorW = 3.8;
    const doorH = 2.9;
    const wall = (w, hh, x, y, zz, ry) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), metal);
      m.material.side = THREE.DoubleSide;
      m.position.set(x, y, zz);
      m.rotation.y = ry;
      shop.add(m);
    };
    // Back and sides solid; the front has the big door opening.
    wall(Wd, H, -front * (D / 2), H / 2, 0, front * (Math.PI / 2));
    wall(D, H, 0, H / 2, Wd / 2, 0);
    wall(D, H, 0, H / 2, -Wd / 2, Math.PI);
    const sideW = (Wd - doorW) / 2;
    wall(sideW, H, front * (D / 2), H / 2, Wd / 2 - sideW / 2, front * (Math.PI / 2));
    wall(sideW, H, front * (D / 2), H / 2, -Wd / 2 + sideW / 2, front * (Math.PI / 2));
    wall(doorW, H - doorH, front * (D / 2), doorH + (H - doorH) / 2, 0, front * (Math.PI / 2));
    // The lit workshop inside: a warm back wall, floor and a strip light, glimpsed through the door.
    const inside = tex(256, 192, (g) => {
      const grd = g.createLinearGradient(0, 0, 0, 192);
      grd.addColorStop(0, '#5a4026');
      grd.addColorStop(1, '#2a2016');
      g.fillStyle = grd;
      g.fillRect(0, 0, 256, 192);
      g.fillStyle = '#2f5fa8'; // the lift posts
      g.fillRect(40, 40, 16, 152);
      g.fillRect(200, 40, 16, 152);
      g.fillRect(40, 40, 176, 10);
      g.fillStyle = '#b3241c'; // the tool chest
      g.fillRect(110, 110, 40, 60);
      g.fillStyle = '#fff3d0';
      g.fillRect(90, 12, 76, 6);
    });
    inside.wrapS = inside.wrapT = THREE.ClampToEdgeWrapping;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(Wd - 0.2, H - 0.1), new THREE.MeshBasicMaterial({ map: inside }));
    back.position.set(-front * (D / 2 - 0.1), H / 2, 0);
    back.rotation.y = front * (Math.PI / 2);
    shop.add(back);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(D - 0.2, Wd - 0.2), new THREE.MeshBasicMaterial({ color: 0x4a3a28 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.03;
    shop.add(floor);
    const glow = new THREE.PointLight(0xffc77a, 6, 12, 1.6);
    glow.position.set(0, 2.8, 0);
    shop.add(glow);
    // Roof, and the rolled-up door drum over the opening.
    const roofG = new THREE.CylinderGeometry(0.01, Math.hypot(D, Wd) * 0.56, 1.5, 4, 1);
    roofG.rotateY(Math.PI / 4);
    roofG.scale(D / Math.hypot(D, Wd) * 1.45, 1, Wd / Math.hypot(D, Wd) * 1.45);
    const sroof = new THREE.Mesh(roofG, lambert(0x3e4246, { flatShading: true }));
    sroof.position.y = H + 0.75;
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, doorW + 0.2, 10), lambert(0x9da3a8));
    drum.rotation.x = Math.PI / 2;
    drum.position.set(front * (D / 2 + 0.25), doorH + 0.15, 0);
    shop.add(sroof, drum);
    // TOUGE GARAGE over the door, and a lamp.
    const signTex = tex(512, 128, (g) => {
      g.fillStyle = '#16120e';
      g.fillRect(0, 0, 512, 128);
      g.font = '84px VT323, monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.shadowColor = '#ff7a1a';
      g.shadowBlur = 16;
      g.fillStyle = '#ffd38a';
      g.fillText('TOUGE GARAGE', 256, 66);
    });
    signTex.wrapS = signTex.wrapT = THREE.ClampToEdgeWrapping;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.6), new THREE.MeshBasicMaterial({ map: signTex }));
    sign.position.set(front * (D / 2 + 0.05), doorH + 0.5, 0);
    sign.rotation.y = front * (Math.PI / 2);
    shop.add(sign);
    at(h.shop, shop);

    // ---- Around the yard ----
    const mailbox = new THREE.Group();
    const mpost = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 0.1), lambert(0x5a3c22));
    mpost.position.y = 0.55;
    const mbox = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.25, 0.5), lambert(0xb3241c));
    mbox.position.y = 1.2;
    mailbox.add(mpost, mbox);
    at(h.mailbox, mailbox);
    const wood = new THREE.Group();
    const logMat = lambert(0x8a6338);
    for (let r = 0; r < 3; r++) {
      for (let k = 0; k < 5 - r; k++) {
        const l = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.1, 7), logMat);
        l.rotation.x = Math.PI / 2;
        l.position.set((k - (4 - r) / 2) * 0.27, 0.13 + r * 0.23, 0);
        wood.add(l);
      }
    }
    at(h.woodpile, wood);
    const lamp = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.2, 6), lambert(0x3b3b3b));
    pole.position.y = 2.1;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe2a6 }));
    bulb.position.y = 4.1;
    lamp.add(pole, bulb);
    const lampGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,214,140,0.9)', 'rgba(255,170,60,0)'), blending: THREE.AdditiveBlending, depthWrite: false, fog: true }));
    lampGlow.scale.set(7.5, 7.5, 1);
    lampGlow.position.y = 4.1;
    lamp.add(lampGlow);
    this.lampGlows?.push(lampGlow);
    at(h.lamp, lamp);
  }

  #cabin(pt, at, lambert, side) {
    const g = new THREE.Group();
    const logs = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.4, 5.2), lambert(0x7a5434, { flatShading: true }));
    logs.position.y = 1.7;
    for (let y = 0.35; y < 3.4; y += 0.45) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.06, 5.3), lambert(0x4a321e));
      seam.position.y = y;
      g.add(seam);
    }
    const roofGeo = new THREE.CylinderGeometry(0.01, 4.6, 2.2, 4, 1);
    roofGeo.rotateY(Math.PI / 4);
    roofGeo.scale(1.05, 1, 0.85);
    const roof = new THREE.Mesh(roofGeo, lambert(0x3a2c24, { flatShading: true }));
    roof.position.y = 4.5;
    const porch = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.2, 5.2), lambert(0x6a4a2e));
    porch.position.set(-side * 3.9, 0.1, 0);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.1), lambert(0x3a2616));
    door.position.set(-side * 3.21, 1.05, 0);
    door.rotation.y = -side * (Math.PI / 2);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.9), new THREE.MeshBasicMaterial({ color: 0xffd58a }));
    win.position.set(-side * 3.21, 1.7, 1.6);
    win.rotation.y = -side * (Math.PI / 2);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.7), new THREE.MeshBasicMaterial({ map: textTex('PARTS & TUNING', '#2a1a0e', '#ffb000') }));
    sign.position.set(-side * 3.25, 3.0, 0);
    sign.rotation.y = -side * (Math.PI / 2);
    g.add(logs, roof, porch, door, win, sign);
    at(pt, g);
  }

  // Hillsides that rise steeply beside the road with no retaining wall: room for a cascade.
  #waterfallSpots() {
    const road = this.road;
    const t = this.terrain;
    const spots = [];
    let last = -1e9;
    const want = this.track.waterfalls ?? 3;
    const gap = Math.floor(road.count / (want + 1));
    for (let i = 60; i < road.count - 60 && spots.length < want; i += 3) {
      if (i - last < gap * 0.7) continue;
      for (const side of [1, -1]) {
        if (this.#wallAt(i, side) || this.#wallAt(i - 4, side) || this.#wallAt(i + 4, side)) continue;
        if (road.clearance(i, side, 50) < 50 || this.layout.rail[side][i]) continue;
        if (Math.abs(road.kappa[i]) > 1 / 60) continue;
        const [x, , z] = road.pointAt(i, side * 40);
        if (t.heightAt(x, z) - road.y[i] < 16) continue;
        spots.push([i, side]);
        last = i;
        break;
      }
    }
    return spots;
  }

  // Retaining wall (or a rock cut on the wilder roads) on this side of sample j.
  #wallAt(j, side) {
    const k = Math.max(0, Math.min(this.road.count - 1, j));
    if (this.inZone(k, side, 8)) return false;
    const rock = this.sceneAt(k).rock;
    // Rock roads get walls on both sides wherever the ground is not falling away.
    const cut = rock > 0.8 ? this.terrain.sideProfile(k, side) >= 0 : this.terrain.sideProfile(k, side) > 0;
    return cut && noise2(k / 40, side * 5) > 0.4 + 0.25 * (0.5 - rock) && this.road.clearance(k, side, 16) >= 16;
  }

  // Nearest road sample for every 16 m cell of the land (a breadth-first fill out from the road),
  // so the far forest and the colour of the land can follow the scenery of the road nearby.
  #buildNearGrid() {
    const t = this.terrain;
    const road = this.road;
    const c = 16;
    const nx = Math.ceil(((t.nx - 1) * t.cell) / c) + 2;
    const nz = Math.ceil(((t.nz - 1) * t.cell) / c) + 2;
    const idx = new Int32Array(nx * nz).fill(-1);
    let q = [];
    for (let i = 0; i < road.count; i += 2) {
      const ix = Math.round((road.x[i] - t.x0) / c);
      const iz = Math.round((road.z[i] - t.z0) / c);
      if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) continue;
      const k = iz * nx + ix;
      if (idx[k] < 0) {
        idx[k] = i;
        q.push(k);
      }
    }
    while (q.length) {
      const next = [];
      for (const k of q) {
        const ix = k % nx;
        const iz = (k - ix) / nx;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const jx = ix + dx;
          const jz = iz + dz;
          if (jx < 0 || jz < 0 || jx >= nx || jz >= nz) continue;
          const j = jz * nx + jx;
          if (idx[j] >= 0) continue;
          idx[j] = idx[k];
          next.push(j);
        }
      }
      q = next;
    }
    this.nearGrid = { idx, nx, nz, c };
  }

  // The scenery at a point of the land (the nearest part of the road's).
  sceneXZ(x, z) {
    const g = this.nearGrid;
    if (!g) return this.sceneAt(0);
    const t = this.terrain;
    const ix = Math.max(0, Math.min(g.nx - 1, Math.round((x - t.x0) / g.c)));
    const iz = Math.max(0, Math.min(g.nz - 1, Math.round((z - t.z0) / g.c)));
    return this.sceneAt(Math.max(0, g.idx[iz * g.nx + ix]));
  }

  // What grows and stands beside the road at sample i (the world map varies it road by road).
  sceneAt(i) {
    const t = this.track;
    if (t.sceneAt) {
      const f = Math.max(0, Math.min(1, i / (this.road.count - 1)));
      const key = Math.round(f * 400);
      this.sceneCache ??= new Map();
      if (!this.sceneCache.has(key)) this.sceneCache.set(key, { ...DEFAULT_SCENE, ...t.sceneAt(key / 400) });
      return this.sceneCache.get(key);
    }
    if (!t.stages) return DEFAULT_SCENE;
    return t.stages[t.stageAt(i * STEP)].scene;
  }

  // On a route made of several roads: race and time just one of them (-1 for the whole route).
  // Moves the start and finish lines; the world itself stays as it is.
  setStage(stage) {
    const r = this.road;
    const st = this.track.stages?.[stage];
    this.stage = st ? stage : -1;
    const { start, finish } = this.stageRange(this.stage);
    r.startIndex = start;
    r.finishIndex = finish;
    if (this.lineMeshes) {
      this.lineMeshes[0].geometry.dispose();
      this.lineMeshes[1].geometry.dispose();
      this.lineMeshes[0].geometry = this.#lineGeo(r.startIndex);
      this.lineMeshes[1].geometry = this.#lineGeo(r.finishIndex);
    }
  }

  // Race just one stretch of the road: [start, finish] samples (null puts the lines back).
  setRun(run) {
    this.setStage(this.stage);
    this.shortRun = !!run;
    if (!run) return;
    const r = this.road;
    r.startIndex = Math.max(this.full.start, run[0]);
    r.finishIndex = Math.min(this.full.finish, run[1]);
    this.lineMeshes?.forEach((m, k) => {
      m.geometry.dispose();
      m.geometry = this.#lineGeo(k ? r.finishIndex : r.startIndex);
    });
  }

  // Start and finish line samples for a road of the route (-1: the whole route).
  stageRange(stage) {
    const st = this.track.stages?.[stage];
    if (!st) return { start: this.full.start, finish: this.full.finish };
    return { start: Math.max(this.full.start, Math.round(st.s0 / STEP) + 30), finish: Math.min(this.full.finish, Math.round(st.s1 / STEP)) };
  }

  // Where the car starts: just before the start line, in the downhill (left) lane, facing down.
  get spawn() {
    const r = this.road;
    const i = r.startIndex - 12;
    const p = r.pointAt(i, -r.w.LANE);
    return { pos: [p[0], p[1] + 0.8, p[2]], yaw: r.heading[i], index: i };
  }

  // A pose back on the road near sample i (for recovering a stuck or rolled car).
  recoverAt(i, r = this.road) {
    const k = Math.max(4, Math.min(r.count - 10, i));
    const p = r.pointAt(k, -r.w.LANE);
    return { pos: [p[0], p[1] + 0.8, p[2]], yaw: r.heading[k], index: k };
  }

  // kind 'ground' (road, terrain) stays visible much further than 'detail' (trees, signs, rails).
  #addChunk(group, x, z, r, kind = 'detail') {
    this.scene.add(group);
    this.chunks.push({ group, x, z, r, ground: kind === 'ground' });
  }

  // lift: a link road, drawn over the loop's verge where it joins.
  #buildRoad(road = this.road, lift = false) {
    const over = lift ? { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } : {};
    const asphaltMat = new THREE.MeshLambertMaterial({ map: asphaltTexture(road.w), ...over });
    retroReflect(asphaltMat, [(2 * road.w.PAVED) / ASPHALT_TILE, 80 / ASPHALT_TILE]);
    const edgeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...over });
    addPhotoDetail(edgeMat, 'concrete_photo.jpg', CONCRETE); // (the grey gutter and shoulder, not the verge)
    const xs = crossSection(road, 0);
    const asphaltCols = xs.map((c, k) => (c[2] === 'asphalt' ? k : -1)).filter((k) => k >= 0);
    for (let i0 = 0; i0 < road.count - 1; i0 += ROAD_CHUNK) {
      const i1 = Math.min(road.count - 1, i0 + ROAD_CHUNK);
      // Asphalt: textured strip, u across the road, v every 10 m.
      const aPos = [];
      const aUv = [];
      const aIdx = [];
      // Verge, shoulder and gutters: vertex-coloured strips.
      const ePos = [];
      const eCol = [];
      for (let i = i0; i <= i1; i++) {
        const sec = crossSection(road, i);
        for (const k of asphaltCols) {
          const [l, dy] = sec[k];
          aPos.push(...road.pointAt(i, l, dy + 0.005));
          aUv.push((road.w.PAVED - l) / (2 * road.w.PAVED), (i * STEP) / 80);
        }
        if (i > i0) {
          for (let c = 0; c < sec.length - 1; c++) {
            const kind = sec[c][2] === 'asphalt' && sec[c + 1][2] === 'asphalt' ? null : sec[c][2] === 'asphalt' ? sec[c + 1][2] : sec[c][2];
            if (!kind) continue;
            const prev = crossSection(road, i - 1);
            const quad = [road.pointAt(i - 1, prev[c][0], prev[c][1]), road.pointAt(i, sec[c][0], sec[c][1]), road.pointAt(i, sec[c + 1][0], sec[c + 1][1]), road.pointAt(i - 1, prev[c + 1][0], prev[c + 1][1])];
            const col = COLORS[kind];
            for (const v of [quad[0], quad[2], quad[1], quad[0], quad[3], quad[2]]) {
              ePos.push(...v);
              eCol.push(...col);
            }
          }
        }
      }
      const cols = asphaltCols.length;
      for (let r = 0; r < i1 - i0; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const a = r * cols + c;
          aIdx.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols);
        }
      }
      const ag = new THREE.BufferGeometry();
      ag.setAttribute('position', new THREE.Float32BufferAttribute(aPos, 3));
      ag.setAttribute('uv', new THREE.Float32BufferAttribute(aUv, 2));
      ag.setIndex(aIdx);
      ag.computeVertexNormals();
      const eg = new THREE.BufferGeometry();
      eg.setAttribute('position', new THREE.Float32BufferAttribute(ePos, 3));
      eg.setAttribute('color', new THREE.Float32BufferAttribute(eCol, 3));
      eg.computeVertexNormals();
      const group = new THREE.Group();
      group.add(new THREE.Mesh(ag, asphaltMat), new THREE.Mesh(eg, edgeMat));
      const mid = Math.floor((i0 + i1) / 2);
      group.traverse((o) => (o.receiveShadow = true));
      this.#addChunk(group, road.x[mid], road.z[mid], ROAD_CHUNK * STEP * 0.6, 'ground');
    }
  }

  #buildTerrain() {
    const t = this.terrain;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    for (let tz = 0; tz < t.nz - 1; tz += TILE) {
      for (let tx = 0; tx < t.nx - 1; tx += TILE) {
        const ex = Math.min(t.nx - 1, tx + TILE);
        const ez = Math.min(t.nz - 1, tz + TILE);
        // Tiles away from the road are built at half resolution: wooded slopes seen from afar.
        let near = Infinity;
        for (let iz = tz; iz <= ez; iz += 4) for (let ix = tx; ix <= ex; ix += 4) near = Math.min(near, t.roadDist[iz * t.nx + ix]);
        const stride = near > 59 ? 2 : 1;
        const w = Math.floor((ex - tx) / stride) + 1;
        const rows = Math.floor((ez - tz) / stride) + 1;
        const pos = [];
        const col = [];
        const idx = [];
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < w; c++) {
            const iz = tz + r * stride;
            const ix = tx + c * stride;
            const k = iz * t.nx + ix;
            const x = t.x0 + ix * t.cell;
            const z = t.z0 + iz * t.cell;
            const h = t.heights[k];
            pos.push(x, h, z);
            // Colour by steepness and distance from the road: forest floor by the road, rock on
            // the cuts, and dark mottled canopy further out where the forest closes in.
            const hx = t.heights[iz * t.nx + Math.min(t.nx - 1, ix + 1)] - h;
            const hz = t.heights[Math.min(t.nz - 1, iz + 1) * t.nx + ix] - h;
            const slope = Math.hypot(hx, hz) / t.cell;
            const n = noise2(x / 9, z / 9);
            let cc;
            const gr = this.nearGrid ? this.sceneXZ(x, z) : null;
            // Under thick forest the floor gets darker the further it is from the road.
            const gloom = gr && isForest(gr) ? 1 - 0.75 * smoothstep(8, 40, t.roadDist[k]) : 1;
            if (gr && gr.ground !== 'forest') {
              const gc = groundColour(gr, x, z, h, slope, t.roadDist[k], n);
              col.push(gc[0] * gloom, gc[1] * gloom, gc[2] * gloom);
              continue;
            }
            if (t.roadDist[k] > 48) {
              const m = noise2(x / 26, z / 26);
              cc = [0.075 + m * 0.05, 0.14 + m * 0.07, 0.085 + m * 0.03];
              if (noise2(x / 520 + 7, z / 520) > 0.72) cc = [cc[0] * 2.2, cc[1] * 1.1, cc[2] * 0.8];
            } else cc = [0.13 + n * 0.05, 0.19 + n * 0.06, 0.1];
            if (slope > 0.75) cc = [0.33 + n * 0.06, 0.32 + n * 0.06, 0.3 + n * 0.05];
            else if (slope > 0.45 && t.roadDist[k] <= 48) cc = [0.24, 0.23, 0.17];
            col.push(cc[0] * gloom, cc[1] * gloom, cc[2] * gloom);
          }
        }
        for (let r = 0; r < rows - 1; r++) {
          for (let c = 0; c < w - 1; c++) {
            const a = r * w + c;
            idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        const mesh = new THREE.Mesh(g, mat);
        const cx = t.x0 + ((tx + ex) / 2) * t.cell;
        const cz = t.z0 + ((tz + ez) / 2) * t.cell;
        mesh.receiveShadow = true;
        this.#addChunk(mesh, cx, cz, TILE * t.cell * 0.75, 'ground');
      }
    }
  }

  #buildRails() {
    const road = this.road;
    const beamMat = new THREE.MeshLambertMaterial({ color: 0xd8dade, side: THREE.DoubleSide });
    const postGeo = new THREE.BoxGeometry(0.1, 0.8, 0.1);
    postGeo.translate(0, 0.4, 0);
    const posts = [];
    for (let i0 = 0; i0 < road.count - 1; i0 += ROAD_CHUNK) {
      const i1 = Math.min(road.count - 1, i0 + ROAD_CHUNK);
      const pos = [];
      for (const side of [1, -1]) {
        const on = this.layout.rail[side];
        for (let i = i0; i < i1; i++) {
          if (!on[i] || !on[i + 1] || this.inTunnel(i, 0, 1)) continue;
          const a = road.pointAt(i, side * road.w.RAIL);
          const b = road.pointAt(i + 1, side * road.w.RAIL);
          // The W-beam: a 0.3 m tall band at 0.45-0.75 m.
          const q = [
            [a[0], a[1] + 0.45, a[2]],
            [b[0], b[1] + 0.45, b[2]],
            [b[0], b[1] + 0.78, b[2]],
            [a[0], a[1] + 0.78, a[2]],
          ];
          for (const v of [q[0], q[1], q[2], q[0], q[2], q[3]]) pos.push(...v);
          if (i % 2 === 0) posts.push([a, road.heading[i]]);
        }
      }
      if (!pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      const mid = Math.floor((i0 + i1) / 2);
      this.#addChunk(new THREE.Mesh(g, beamMat), road.x[mid], road.z[mid], ROAD_CHUNK * STEP * 0.6);
    }
    const inst = new THREE.InstancedMesh(postGeo, new THREE.MeshLambertMaterial({ color: 0x8c9096 }), posts.length);
    const m = new THREE.Matrix4();
    posts.forEach(([p, h], k) => inst.setMatrixAt(k, m.makeRotationY(h).setPosition(p[0], p[1], p[2])));
    this.scene.add(inst);
  }

  // Bridges: a concrete deck under the road with its edges showing, and piers down into the gorge.
  #buildBridges() {
    const road = this.road;
    const concrete = addPhotoDetail(new THREE.MeshLambertMaterial({ color: 0x9a968c, flatShading: true, side: THREE.DoubleSide }), 'concrete_photo.jpg', CONCRETE);
    const steel = new THREE.MeshLambertMaterial({ color: 0x5f6f78, flatShading: true });
    for (const b of this.bridges) {
      const group = new THREE.Group();
      const pos = [];
      const W = road.w.SHOULDER + 0.4;
      const quad = (a, bb, c, d) => pos.push(...a, ...bb, ...c, ...a, ...c, ...d);
      for (let i = b.i0 - 6; i < b.i1 + 6; i++) {
        const top = (j, l) => road.pointAt(j, l, -0.05);
        const bot = (j, l) => road.pointAt(j, l, -1.8);
        quad(bot(i, -W), bot(i + 1, -W), bot(i + 1, W), bot(i, W));
        for (const l of [W, -W]) quad(top(i, l), top(i + 1, l), bot(i + 1, l), bot(i, l));
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      group.add(new THREE.Mesh(g, concrete));
      // Steel girders under the deck, and concrete piers down to the creek.
      const len = (b.i1 - b.i0) * STEP;
      for (let k = 0; k <= 4; k++) {
        const i = Math.round(b.i0 + ((b.i1 - b.i0) * k) / 4);
        const p = road.pointAt(i, 0, -1.8);
        if (k > 0 && k < 4) {
          const ground = this.terrain.heightAt(p[0], p[2]);
          const h = Math.max(2, p[1] - ground + 2);
          const pier = new THREE.Mesh(new THREE.BoxGeometry(2 * W - 2, h, 2.4), concrete);
          pier.position.set(p[0], p[1] - h / 2, p[2]);
          pier.rotation.y = road.heading[i];
          group.add(pier);
        }
      }
      for (const l of [-W + 1.2, W - 1.2]) {
        const a = road.pointAt(b.i0, l, -2.4);
        const c = road.pointAt(b.i1, l, -2.4);
        const girder = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.2, Math.hypot(c[0] - a[0], c[2] - a[2])), steel);
        girder.position.set((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2);
        girder.rotation.y = Math.atan2(c[0] - a[0], c[2] - a[2]);
        group.add(girder);
      }
      const m = Math.round((b.i0 + b.i1) / 2);
      this.#addChunk(group, road.x[m], road.z[m], len / 2 + 80, 'ground');
    }
  }

  // A streetlight at every tight corner (on the outside) and along the start and town.
  #buildStreetlights() {
    this.lampGlows = [];
    const road = this.road;
    const spots = [];
    let last = -100;
    for (let i = 10; i < road.count - 10 && this.track.cornerLights; i++) {
      const k = road.kappa[i];
      if (Math.abs(k) > 1 / 22 && i - last > 25) {
        let best = i;
        for (let j = i; j < Math.min(road.count, i + 20); j++) if (Math.abs(road.kappa[j]) > Math.abs(road.kappa[best])) best = j;
        spots.push([best, k > 0 ? -1 : 1]);
        last = best;
        i = best + 10;
      }
    }
    // Roads without a lamp at every corner still get one about every 300 m, at the tightest corner
    // of each stretch, on its outside.
    if (!this.track.cornerLights) {
      for (let i0 = 60; i0 + 150 < road.count - 20; i0 += 150) {
        let best = i0 + 75;
        for (let j = i0; j < i0 + 150; j++) if (Math.abs(road.kappa[j]) > Math.abs(road.kappa[best])) best = j;
        spots.push([best, road.kappa[best] > 0 ? -1 : 1]);
      }
    }
    for (const i of [road.startIndex, road.startIndex + 40, road.finishIndex - 30, road.finishIndex, road.count - 15]) spots.push([i, 1]);
    this.lights = spots;
    // A cobra-head street lamp, built once and shared: a concrete footing, a tapered galvanised pole
    // with a collar and a door plate, an arm that curves up and out over the road with a brace,
    // and the lamp head: a rounded housing, a lit glass lens underneath and a photocell on top.
    // Built in its own frame, the arm reaching toward +z.
    const steelMat = new THREE.MeshLambertMaterial({ color: 0x8a8f96, emissive: 0x1a1c20 }); // a faint sheen so it reads at night
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x3c4046 });
    const concreteMat = addPhotoDetail(new THREE.MeshLambertMaterial({ color: 0x9a968c, flatShading: true }), 'concrete_photo.jpg', CONCRETE);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8 });
    // A small soft halo round the lens: bright in the middle, falling away quickly, no hard rim.
    const glow = new THREE.SpriteMaterial({ map: softTexture([255, 214, 150], [[0, 0.7], [0.2, 0.25], [0.55, 0.05], [1, 0]]), blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
    this.lampSpots = [];
    const parts = [];
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => parts.push({ geo, mat, x, y, z, rx, ry, rz });
    add(new THREE.CylinderGeometry(0.32, 0.38, 0.5, 8), concreteMat, 0, 0.1, 0); // footing
    add(new THREE.BoxGeometry(0.42, 0.06, 0.42), darkMat, 0, 0.38, 0); // base plate
    for (const [bx, bz] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) add(new THREE.CylinderGeometry(0.025, 0.025, 0.07, 6), darkMat, bx, 0.44, bz); // anchor nuts
    add(new THREE.CylinderGeometry(0.075, 0.13, 7.0, 10), steelMat, 0, 3.9, 0); // pole, tapering up
    add(new THREE.CylinderGeometry(0.15, 0.15, 0.5, 10), steelMat, 0, 0.65, 0); // base collar
    add(new THREE.BoxGeometry(0.08, 0.32, 0.03), darkMat, 0, 1.1, -0.13); // access door
    add(new THREE.CylinderGeometry(0.1, 0.1, 0.18, 10), darkMat, 0, 7.4, 0); // top cap
    // The arm: a tube curving from the pole top up and out.
    const curve = new THREE.CubicBezierCurve3(new THREE.Vector3(0, 7.2, 0), new THREE.Vector3(0, 7.9, 0.2), new THREE.Vector3(0, 8.0, 1.0), new THREE.Vector3(0, 7.85, 2.1));
    add(new THREE.TubeGeometry(curve, 12, 0.045, 6, false), steelMat, 0, 0, 0);
    const brace = new THREE.CubicBezierCurve3(new THREE.Vector3(0, 6.6, 0.05), new THREE.Vector3(0, 7.0, 0.5), new THREE.Vector3(0, 7.5, 0.9), new THREE.Vector3(0, 7.88, 1.2));
    add(new THREE.TubeGeometry(brace, 8, 0.022, 5, false), steelMat, 0, 0, 0);
    // Lamp head: a flattened rounded housing, the glowing lens, a photocell.
    const housing = new THREE.SphereGeometry(0.5, 12, 8);
    housing.scale(0.55, 0.28, 1.1);
    add(housing, darkMat, 0, 7.85, 2.45);
    const lens = new THREE.SphereGeometry(0.42, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    lens.scale(0.5, 0.22, 0.95);
    add(lens, lampMat, 0, 7.8, 2.48);
    add(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 8), new THREE.MeshLambertMaterial({ color: 0x6b6f78 }), 0, 8.0, 2.25); // photocell
    const HEAD = [0, 7.72, 2.48]; // where the light comes from, in the lamp's frame
    for (const [i, side] of spots) {
      if (this.inZone(i, side)) continue;
      const base = road.pointAt(i, side * (road.w.RAIL + 0.8));
      const h = road.heading[i];
      const toward = [-Math.cos(h) * side, Math.sin(h) * side];
      const yaw = Math.atan2(toward[0], toward[1]);
      const g = new THREE.Group();
      g.position.set(base[0], Math.min(base[1], this.terrain.heightAt(base[0], base[2])) - 0.15, base[2]);
      g.rotation.y = yaw;
      for (const pt of parts) {
        const m = new THREE.Mesh(pt.geo, pt.mat);
        m.position.set(pt.x, pt.y, pt.z);
        m.rotation.set(pt.rx, pt.ry, pt.rz);
        g.add(m);
      }
      const s = new THREE.Sprite(glow);
      s.scale.set(1.3, 1.3, 1);
      s.position.set(HEAD[0], HEAD[1] - 0.12, HEAD[2]);
      g.add(s);
      this.lampGlows.push(s);
      // Where the lamp's real light comes from and points (straight down): lit by one of a couple
      // of spotlights that follow the nearest lamps (see update()).
      const at = [g.position.x + toward[0] * HEAD[2], g.position.y + HEAD[1], g.position.z + toward[1] * HEAD[2]];
      this.lampSpots.push({ pos: at, aim: [at[0] + toward[0] * 0.4, at[1] - 8, at[2] + toward[1] * 0.4] });
      this.#addChunk(g, base[0], base[2], 20);
    }
  }

  // Cedar forest and undergrowth, packed in close to the road. Instanced per road chunk so the
  // distance culling hides whole patches of forest at a time.
  #buildTrees() {
    const t = this.terrain;
    const road = this.road;
    const groups = new Map(); // chunk index -> { trees: [], bushes: [] }
    const bucket = (i) => {
      const k = Math.floor(i / ROAD_CHUNK);
      if (!groups.has(k)) groups.set(k, { trees: [], bushes: [], maples: [], redwoods: [], broad: [] });
      return groups.get(k);
    };
    const step = 5;
    this.mapTrees = []; // a share of the trees, for the menu map: [x, z, maple]
    let nth = 0;
    for (let z = t.z0 + 10; z < t.z0 + (t.nz - 1) * t.cell - 10; z += step) {
      for (let x = t.x0 + 10; x < t.x0 + (t.nx - 1) * t.cell - 10; x += step) {
        const jx = x + (noise2(x * 0.7, z * 0.3) - 0.5) * 6;
        const jz = z + (noise2(x * 0.3, z * 0.7) - 0.5) * 6;
        const near0 = t.nearestRoad(jx, jz, 60);
        // Trees stand right at the road: trunks from about 5 m out (the bushes along the edge
        // itself are placed separately, below).
        if (near0.d < 5.2 || near0.d > 58) continue;
        // Near a link road, group with the loop at its junction.
        const near = { d: near0.d, i: t.road.mainIdx ? t.road.mainIdx[near0.i] : near0.i };
        if (this.#onLot(jx, jz, near.i, 5) || this.#inView(jx, jz)) continue;
        if (!t.road.mainIdx && this.inTunnel(near0.i, near0.d)) continue;
        // Here and there the trees open up on the downhill side: a view out over the valley.
        if (near.d < 46 && t.natural(jx, jz) < t.road.y[near0.i] - 4 && noise2(near.i / 70, 3.3) > 0.55) {
          if (noise2(jx * 0.8, jz * 0.8) > 0.7) bucket(near.i).bushes.push([jx, t.heightAt(jx, jz) - 0.3, jz, 0.8 + noise2(jx, jz)]);
          continue;
        }
        if (t.inLake(jx, jz)) continue;
        if (Math.hypot(jx - t.town.x, jz - t.town.z) < t.town.r) continue;
        const y = t.heightAt(jx, jz) - 0.3;
        const sc = this.sceneAt(near.i);
        if (this.track.sceneAt) {
          this.#realTree(bucket(near.i), sc, jx, jz, y, near.d, nth++ % 3 === 0);
          continue;
        }
        // Thinner or thicker forest depending on the road (1 = normal).
        const dense = noise2(jx / 30, jz / 30) - (1 - sc.trees) * 0.35;
        // Patches of autumn maples break up the cedars with red, orange and gold.
        const maple = noise2(jx / 45 + 9, jz / 45) > 0.7 - sc.maple * 0.6 || (near.d < 20 && noise2(jx * 0.5, jz * 0.5) > 0.9 - sc.maple * 0.4);
        if (dense > 0.22 && nth++ % 3 === 0) this.mapTrees.push([jx, jz, maple ? 1 : 0]);
        if (dense > 0.22 && maple) bucket(near.i).maples.push([jx, y, jz, 6 + noise2(jx, jz) * 6]);
        else if (dense > 0.22) bucket(near.i).trees.push([jx, y, jz, 10 + noise2(jx, jz) * 10]);
        else bucket(near.i).bushes.push([jx, y, jz, 1 + noise2(jz, jx) * 1.4]);
        // Undergrowth between the trees, thicker near the road edge.
        if (near.d < 22 && noise2(jx * 1.3, jz * 1.3) > 0.45) bucket(near.i).bushes.push([jx + 2.2, t.heightAt(jx + 2.2, jz - 1.5), jz - 1.5, 0.8 + noise2(jx, 3) * 1.2]);
      }
    }
    // No shoulder: a solid edge of undergrowth right where the road ends, every couple of metres
    // down both sides (thinner in open grass, none on lots, junctions, bridges or water).
    for (let i = 2; i < road.count - 2; i++) {
      if (this.bridges.some((b) => i > b.i0 - 6 && i < b.i1 + 6)) continue;
      if (this.inTunnel(i)) continue;
      const sc = this.sceneAt(i);
      const shrubTint = sc.sagebrush ? 1 : sc.rhodo ? 2 : sc.ferns ? 3 : sc.ground === 'tundra' ? 4 : sc.ground === 'grass' ? 5 : 0;
      const forested = isForest(sc);
      for (const side of [1, -1]) {
        if (this.inZone(i, side, 2)) continue;
        const n1 = noise2(i * 0.73 + side * 17, 4.1);
        if (n1 > 0.25 + Math.min(1, sc.bush) * 0.75) continue;
        const r = (sc.sagebrush ? 0.5 : sc.ground === 'grass' ? 0.55 : 0.85) + noise2(i * 1.9, side * 5) * (forested ? 0.8 : 0.5);
        const p = road.pointAt(i, side * (road.w.SHOULDER + 0.15 + r * 0.75 + noise2(i * 2.3, side) * 0.5));
        p[0] += (noise2(i * 3.1, side) - 0.5) * 1.2;
        p[2] += (noise2(side, i * 3.1) - 0.5) * 1.2;
        if (t.inLake(p[0], p[2]) || this.#onLot(p[0], p[2], i, 1)) continue;
        if (t.nearestRoad(p[0], p[2], 8).d < road.w.SHOULDER) continue; // another leg of the road
        const y = Math.min(t.heightAt(p[0], p[2]), road.y[i] - 0.2) - 0.25;
        bucket(i).bushes.push([p[0], y, p[2], r, shrubTint, forested ? 0.8 : 1]);
      }
    }
    // The deep forest beyond: a ring of simpler trees out to about 160 m, bucketed by area.
    const far = new Map();
    const fstep = 8.5;
    const FT = 200;
    for (let z = t.z0 + 8; z < t.z0 + (t.nz - 1) * t.cell - 8; z += fstep) {
      for (let x = t.x0 + 8; x < t.x0 + (t.nx - 1) * t.cell - 8; x += fstep) {
        const jx = x + (noise2(x * 0.5, z * 0.4) - 0.5) * 7;
        const jz = z + (noise2(x * 0.4, z * 0.5) - 0.5) * 7;
        const d = t.roadDistance(jx, jz);
        if (d < 62 || d > 165) continue;
        if (t.inLake(jx, jz) || Math.hypot(jx - t.town.x, jz - t.town.z) < t.town.r) continue;
        if (t.nearestRoad(jx, jz, 56).d < 56 || this.#inView(jx, jz)) continue;
        if (noise2(jx / 30, jz / 30) < 0.16) continue;
        const key = `${Math.floor(jx / FT)},${Math.floor(jz / FT)}`;
        let hh = 11 + noise2(jx, jz) * 12;
        let tint = 0;
        if (this.nearGrid) {
          // The far forest follows the road's scenery: none above the trees, tall redwoods, round
          // broadleaf crowns, scattered junipers in the sagebrush.
          const fs = this.sceneXZ(jx, jz);
          if (!isForest(fs) && noise2(jx / 30 + 4, jz / 30) > fs.trees * 0.85) continue;
          if (fs.forest === 'krummholz') continue;
          if (fs.forest === 'redwood') hh *= 2.2;
          if (fs.forest === 'hardwood' || fs.forest === 'oak') tint = 1;
          if (fs.forest === 'juniper') {
            hh *= 0.3;
            tint = 2;
          }
          if (fs.forest === 'pine') tint = 3;
          if (isForest(fs)) tint += 10; // deep in the forest: dark
        }
        if (!far.has(key)) far.set(key, []);
        far.get(key).push([jx, t.heightAt(jx, jz) - 0.4, jz, hh, tint]);
      }
    }

    // The three tree shapes (treeShapes.js): spruce/fir, coast redwood and broadleaf, each with
    // its own trunk, shaded with vertex colours that the per-tree colour tints.
    const trunk = coniferTrunk();
    const crown = spruceCrown();
    const rwCrown = redwoodCrown();
    const rwTrunk = redwoodTrunk();
    const BROAD_VARIANTS = [5, 17, 29].map((seed) => [broadTrunk(seed), broadCrown(seed)]);
    const bush = new THREE.IcosahedronGeometry(1, 0);
    // Stand-ins for trees further than ~150 m: the same size and colour, a few triangles each.
    const lodSpruce = new THREE.ConeGeometry(0.95, 1.08, 6, 1, true);
    lodSpruce.translate(0, 0.45, 0);
    const lodRedwood = new THREE.ConeGeometry(1.15, 1.35, 6, 1, true);
    lodRedwood.translate(0, 0.4, 0);
    const lodBroad = new THREE.IcosahedronGeometry(0.5, 0);
    lodBroad.scale(0.9, 0.95, 0.9);
    lodBroad.translate(0.03, 0.69, 0);
    const lodMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    // A far version of an instanced crown: same matrices and colours, shown instead of it when
    // the chunk is far away (see update).
    const lodOf = (group, near, geo, scale = 1, mat = lodMat) => {
      const far = new THREE.InstancedMesh(geo, mat, near.count);
      far.instanceMatrix.array.set(near.instanceMatrix.array);
      if (near.instanceColor) {
        far.instanceColor = new THREE.InstancedBufferAttribute(near.instanceColor.array.map((c) => Math.min(1, c * scale)), 3);
      }
      far.visible = false;
      group.add(far);
      (group.userData.lod ??= []).push([near, far]);
    };
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x3b2a1e, vertexColors: true, flatShading: true });
    const redwoodMat = new THREE.MeshLambertMaterial({ color: 0x7a3c24, vertexColors: true, flatShading: true });
    const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    const needleMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map: needleTexture(), alphaTest: 0.45, side: THREE.DoubleSide });
    const leafMat = foliageMaterial(leafTexture());
    const sprayMat = foliageMaterial(sprayTexture());
    // Bushes: the bush photo wrapped round them (each kind of shrub still tinted its own colour).
    const bushPhoto = photoTexture('bush_photo.jpg', true);
    bushPhoto.repeat.set(3, 1.5);
    const bushMat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: bushPhoto });
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    // Every tree its own pose: any compass direction, a size from 70% to 135% of its slot, a
    // wider or narrower crown, and a slight lean (most nearly upright, a few leaning more).
    const hash = (x, z, k) => {
      const t = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453;
      return t - Math.floor(t);
    };
    const qYaw = new THREE.Quaternion();
    const leanAxis = new THREE.Vector3();
    const pose = (x, z, h0, maxLean) => {
      qYaw.setFromAxisAngle(Y_AXIS, hash(x, z, 1) * Math.PI * 2);
      const b = hash(x, z, 2) * Math.PI * 2;
      leanAxis.set(Math.cos(b), 0, Math.sin(b));
      q.setFromAxisAngle(leanAxis, maxLean * hash(x, z, 3) ** 2).multiply(qYaw);
      const size = 0.7 + hash(x, z, 4) * 0.65;
      return { h: h0 * size, wd: 0.82 + hash(x, z, 5) * 0.36 };
    };
    // A point up the tree's own (leaning) axis.
    const lift = new THREE.Vector3();
    const up = (x, y, z, d) => v.set(x, y, z).add(lift.set(0, d, 0).applyQuaternion(q));
    // Trees well back in the woods stand behind the ones along the road: the simple shape does for
    // them, always. (A thick forest had thousands of full trees in it that you could hardly see.)
    const land = this.terrain;
    const deep = (x, z) => land.roadDist[Math.round((z - land.z0) / land.cell) * land.nx + Math.round((x - land.x0) / land.cell)] > 19;
    const simpleTrunk = new THREE.CylinderGeometry(0.012, 0.03, 0.62, 4, 1, true).translate(0, 0.3, 0);
    const simpleTrunkMat = new THREE.MeshLambertMaterial({ color: 0x3b2a1e, flatShading: true });
    let total = 0;
    for (const [k, g] of groups) {
      const group = new THREE.Group();
      for (const back of [false, true]) {
        const list = g.trees.filter(([x, , z]) => deep(x, z) === back);
        if (!list.length) continue;
        const trunks = new THREE.InstancedMesh(trunk, trunkMat, list.length);
        const crowns = new THREE.InstancedMesh(back ? lodSpruce : crown, back ? lodMat : needleMat, list.length);
        list.forEach(([x, y, z, h0, tint = 0, sh = 1], n) => {
          const { h, wd } = pose(x, z, h0, tint === 2 ? 0.09 : 0.05);
          const w = (tint === 1 ? 0.15 : tint === 2 ? 0.28 : 0.19) * wd;
          trunks.setMatrixAt(n, m.compose(v.set(x, y, z), q, sc.set(0.8 + h * 0.02, h * 0.35, 0.8 + h * 0.02)));
          trunks.setColorAt(n, col.setRGB(sh, sh, sh));
          crowns.setMatrixAt(n, m.compose(up(x, y, z, h * 0.16), q, sc.set(h * w * 1.35, h * 0.88, h * w * 1.35)));
          const b = (0.75 + noise2(x * 3, z * 3) * 0.5) * sh;
          // Cedar green; lodgepole and spruce darker and bluer; wind-stunted trees at treeline.
          if (tint === 1) crowns.setColorAt(n, col.setRGB(0.07 * b, 0.17 * b, 0.13 * b));
          else if (tint === 2) crowns.setColorAt(n, col.setRGB(0.1 * b, 0.2 * b, 0.14 * b));
          else crowns.setColorAt(n, col.setRGB(0.1 * b, 0.22 * b, 0.13 * b));
        });
        q.identity();
        group.add(trunks, crowns);
        if (!back) lodOf(group, crowns, lodSpruce, 0.85);
      }
      // Broadleaf trees (maples and the rest) come in three branch patterns, so neighbours differ.
      const leafVariants = (list, color) => {
        for (let k = 0; k <= BROAD_VARIANTS.length; k++) {
          const back = k === BROAD_VARIANTS.length;
          const mine = list.filter(([x, , z]) => (deep(x, z) ? BROAD_VARIANTS.length : Math.floor(hash(x, z, 9) * BROAD_VARIANTS.length)) === k);
          if (!mine.length) continue;
          const [tg, cg] = back ? [simpleTrunk, lodBroad] : BROAD_VARIANTS[k];
          const trunks = new THREE.InstancedMesh(tg, back ? simpleTrunkMat : trunkMat, mine.length);
          const crowns = new THREE.InstancedMesh(cg, back ? lodMat : leafMat, mine.length);
          mine.forEach((t, n) => {
            const [x, y, z, h0] = t;
            const sh = t.sh ?? 1;
            const { h, wd } = pose(x, z, h0, 0.08);
            const flat = (t.flat ?? 1) * wd;
            m.compose(v.set(x, y, z), q, sc.set(h * flat, h, h * flat));
            trunks.setMatrixAt(n, m);
            crowns.setMatrixAt(n, m);
            trunks.setColorAt(n, col.setRGB(sh, sh, sh));
            crowns.setColorAt(n, color(t, col));
          });
          q.identity();
          group.add(trunks, crowns);
          if (!back) {
            lodOf(group, crowns, lodBroad, 0.85);
            lodOf(group, trunks, simpleTrunk, 1, simpleTrunkMat);
          }
        }
      };
      if (g.maples.length) {
        const autumn = [
          [0.62, 0.16, 0.08],
          [0.72, 0.32, 0.08],
          [0.74, 0.5, 0.12],
          [0.5, 0.13, 0.1],
        ];
        const list = g.maples.map(([x, y, z, h, sh = 1]) => Object.assign([x, y, z, h], { sh }));
        leafVariants(list, (t, c) => {
          const [x, , z] = t;
          const [r, gg, b] = autumn[Math.floor(noise2(x * 0.9, z * 0.9) * 4) % 4];
          const k2 = (0.8 + noise2(x * 3, z * 2) * 0.35) * t.sh;
          return c.setRGB(r * k2, gg * k2, b * k2);
        });
      }
      if (g.redwoods.length) {
        // Redwoods: thick red-brown trunks, bare for the first third, then a narrow dark crown.
        const trunks = new THREE.InstancedMesh(rwTrunk, redwoodMat, g.redwoods.length);
        const crowns = new THREE.InstancedMesh(rwCrown, sprayMat, g.redwoods.length);
        g.redwoods.forEach(([x, y, z, h0, sh = 1], n) => {
          const { h, wd } = pose(x, z, h0, 0.025);
          const r = (2.2 + noise2(x, z) * 2.2) * (h / h0);
          trunks.setColorAt(n, col.setRGB(sh, sh, sh));
          trunks.setMatrixAt(n, m.compose(v.set(x, y, z), q, sc.set(r, h * 0.85, r)));
          crowns.setMatrixAt(n, m.compose(up(x, y, z, h * 0.3), q, sc.set(h * 0.15 * wd, h * 0.7, h * 0.15 * wd)));
          const b = (0.75 + noise2(x * 3, z * 3) * 0.45) * sh;
          crowns.setColorAt(n, col.setRGB(0.07 * b, 0.17 * b, 0.1 * b));
        });
        q.identity();
        group.add(trunks, crowns);
        lodOf(group, crowns, lodRedwood, 0.85);
      }
      if (g.broad.length) {
        // Broadleaf trees. Appalachian hardwoods, coastal oaks (wide), junipers, aspens.
        const tints = [
          [0.13, 0.27, 0.09],
          [0.2, 0.25, 0.12],
          [0.16, 0.2, 0.13],
          [0.42, 0.5, 0.16],
        ];
        const list = g.broad.map(([x, y, z, h, tint, sh = 1]) => Object.assign([x, y, z, h], { tint, sh, flat: tint === 1 ? 1.5 : 1 }));
        leafVariants(list, (t, c) => {
          const [x, , z] = t;
          const [r, gg, b] = tints[t.tint];
          const k2 = (0.78 + noise2(x * 3, z * 2) * 0.4) * t.sh;
          return c.setRGB(r * k2, gg * k2, b * k2);
        });
      }
      if (g.bushes.length) {
        const bushes = new THREE.InstancedMesh(bush, bushMat, g.bushes.length);
        const shrub = [
          [0.13, 0.25, 0.11], // green undergrowth
          [0.36, 0.4, 0.33], // sagebrush, silvery grey-green
          [0.16, 0.3, 0.12], // rhododendron, dark glossy green
          [0.2, 0.42, 0.12], // ferns, bright green
          [0.28, 0.3, 0.2], // alpine willow and scrub
          [0.42, 0.38, 0.22], // dry coastal brush
        ];
        g.bushes.forEach(([x, y, z, r, tint = 0, sh = 1], n) => {
          bushes.setMatrixAt(n, m.compose(v.set(x, y + r * 0.4, z), q.setFromAxisAngle(Y_AXIS, x), sc.set(r, r * 0.75, r)));
          const b = (0.7 + noise2(z * 2, x * 2) * 0.6) * sh;
          // (relative to the green undergrowth, which shows the photo as it is: a brightness to
          // match the old bushes, and the other shrubs' tints on top)
          const [rr, gg, bb] = shrub[tint];
          const [r0, g0, b0] = shrub[0];
          const k = 2.4 * b;
          bushes.setColorAt(n, col.setRGB(k * (rr / r0) ** 0.6, k * (gg / g0) ** 0.6, k * (bb / b0) ** 0.6));
        });
        q.identity();
        group.add(bushes);
      }
      const mid = Math.min(road.count - 1, k * ROAD_CHUNK + ROAD_CHUNK / 2);
      this.#addChunk(group, road.x[mid], road.z[mid], ROAD_CHUNK * STEP * 0.6 + 60);
      total += g.trees.length + g.maples.length + g.redwoods.length + g.broad.length;
    }
    const farCrown = new THREE.ConeGeometry(1, 1, 5);
    farCrown.translate(0, 0.5, 0);
    for (const [key, list] of far) {
      const crowns = new THREE.InstancedMesh(farCrown, crownMat, list.length);
      let cx = 0;
      let cz = 0;
      list.forEach(([x, y, z, h, tint0], n) => {
        // Deep forest (tint + 10): the same trees, but dark, as the light barely gets in.
        const dark = tint0 >= 10 ? 0.4 : 1;
        const tint = tint0 % 10;
        const wide = tint === 1 ? 0.55 : tint === 2 ? 0.6 : 0.21;
        crowns.setMatrixAt(n, m.compose(v.set(x, y, z), q, sc.set(h * wide, h, h * wide)));
        const b = (0.7 + noise2(x * 3, z * 3) * 0.5) * dark;
        if (tint === 1) crowns.setColorAt(n, col.setRGB(0.12 * b, 0.24 * b, 0.09 * b));
        else if (tint === 2) crowns.setColorAt(n, col.setRGB(0.17 * b, 0.21 * b, 0.13 * b));
        else if (tint === 3) crowns.setColorAt(n, col.setRGB(0.07 * b, 0.16 * b, 0.12 * b));
        else crowns.setColorAt(n, col.setRGB(0.09 * b, 0.19 * b, 0.12 * b));
        cx += x;
        cz += z;
      });
      void key;
      this.#addChunk(crowns, cx / list.length, cz / list.length, FT * 0.75);
      total += list.length;
    }
    this.treeCount = total;
  }

  // One spot of the forest beside a real road: what grows there depends on the scenery.
  #realTree(g, sc, x, z, y, d, toMap) {
    // Keep the trees off the face of Looking Glass Falls.
    this.fallsClear ??= this.terrain.zones.filter((zn) => zn.lot?.falls).map((zn) => lotLayout(this.road, zn).falls);
    for (const f of this.fallsClear) if (Math.hypot(x - f.x, z - f.z) < 16) return;
    const dense = noise2(x / 30, z / 30) - (1 - sc.trees) * 0.8;
    const r1 = noise2(x, z);
    // In a real forest you cannot see far in: the gaps close up and it gets darker the deeper you
    // look, until it is nearly black between the trunks.
    const forested = isForest(sc);
    const deep = forested ? smoothstep(12, 40, d) : 0;
    const tree = dense > 0.22 - deep * 0.35;
    const sh = forested ? 1 - 0.86 * smoothstep(8, 40, d) : 1;
    if (tree && toMap) this.mapTrees.push([x, z, 0]);
    // Shrubs: sagebrush, rhododendron, ferns or alpine scrub, by the scenery.
    const shrubTint = sc.sagebrush ? 1 : sc.rhodo ? 2 : sc.ferns ? 3 : sc.ground === 'tundra' ? 4 : sc.ground === 'grass' ? 5 : 0;
    if (!tree) {
      if (noise2(x * 1.7, z * 1.3) < 1 - Math.min(1, sc.bush * 0.6)) return;
      const r = (sc.sagebrush ? 0.45 : sc.ground === 'tundra' ? 0.4 : 0.9) + noise2(z, x) * (sc.sagebrush ? 0.6 : 1.2);
      g.bushes.push([x, y, z, r, shrubTint, sh]);
      return;
    }
    if (sc.maple && noise2(x / 45 + 9, z / 45) > 1 - sc.maple * 0.5) {
      g.maples.push([x, y, z, 7 + r1 * 7, sh]);
    } else if (sc.forest === 'redwood') {
      // The odd smaller tree between the giants.
      if (noise2(x * 0.6, z * 0.6) > 0.35) g.redwoods.push([x, y, z, 34 + r1 * 26, sh]);
      else g.trees.push([x, y, z, 10 + r1 * 8, 0, sh]);
    } else if (sc.forest === 'pine') {
      if (sc.aspen && noise2(x / 25 - 3, z / 25) > 0.62) g.broad.push([x, y, z, 7 + r1 * 6, 3, sh]);
      else g.trees.push([x, y, z, 12 + r1 * 12, 1, sh]);
    } else if (sc.forest === 'krummholz') {
      g.trees.push([x, y, z, 1.6 + r1 * 3.5, 2, sh]);
    } else if (sc.forest === 'hardwood') {
      if (noise2(x / 20, z / 20 + 5) > 0.75) g.trees.push([x, y, z, 14 + r1 * 10, 1, sh]); // hemlock and white pine
      else g.broad.push([x, y, z, 10 + r1 * 9, 0, sh]);
    } else if (sc.forest === 'oak') {
      g.broad.push([x, y, z, 6 + r1 * 5, 1, sh]);
    } else if (sc.forest === 'juniper') {
      g.broad.push([x, y, z, 2.5 + r1 * 3, 2, sh]);
    } else g.trees.push([x, y, z, 10 + r1 * 10, 0, sh]);
    // Undergrowth between the trees: thick near the road edge, and deeper in it fills the gaps
    // between the trunks so the forest reads as a wall.
    const under = d < 22 ? 1 - Math.min(0.9, 0.55 * sc.bush) : forested ? 0.45 : 2;
    if (noise2(x * 1.3, z * 1.3) > under && (d > 8 || this.terrain.nearestRoad(x + 2.2, z - 1.5, 8).d > this.road.w.SHOULDER + 0.6)) g.bushes.push([x + 2.2, this.terrain.heightAt(x + 2.2, z - 1.5), z - 1.5, (sc.ferns ? 0.6 : 0.8) + noise2(x, 3) * (forested && d > 22 ? 2 : 1.2), shrubTint, sh * 0.85]);
  }

  // Roadside furniture: reflector posts, chevron signs on tight corners, utility poles, boulders,
  // and concrete retaining walls on the uphill cuts.
  #buildRoadside() {
    const road = this.road;
    const t = this.terrain;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3(1, 1, 1);
    const posts = [];
    const reflectors = [];
    const chevrons = [];
    const poles = [];
    const rocks = [];
    const railRefl = [];
    const snowPoles = [];
    for (let i = 4; i < road.count - 4; i++) {
      if (this.inTunnel(i, 0, 3)) continue;
      for (const side of [1, -1]) {
        // Little amber reflectors along the top of the guardrails, every 8 m.
        if (i % 4 === 0 && this.layout.rail[side][i]) {
          const p = road.pointAt(i, side * (road.w.RAIL - 0.06));
          railRefl.push([[p[0], p[1] + 0.82, p[2]], road.heading[i]]);
        }
        // Snow poles: tall red-and-white striped poles marking the edge, with a downward arrow at
        // the top, every 40 m along each side (staggered).
        if ((i + (side > 0 ? 0 : 10)) % 20 === 0 && !this.inZone(i, side, 4)) {
          const off = this.layout.rail[side][i] ? road.w.RAIL + 0.35 : road.w.RAIL + 0.55;
          snowPoles.push([road.pointAt(i, side * off), road.heading[i], side]);
        }
        // Reflector posts every 10 m where there is no guardrail (close detail sells the speed).
        if (i % 5 === 0 && !this.layout.rail[side][i] && !this.inZone(i, side)) {
          const p = road.pointAt(i, side * (road.w.RAIL + 0.3));
          posts.push([p, road.heading[i]]);
          reflectors.push([[p[0], p[1] + 0.95, p[2]], road.heading[i]]);
        }
        // Boulders along the foot of the uphill cuts.
        if (i % 7 === 0 && t.sideProfile(i, side) > 0 && noise2(i * 0.37, side) > 0.55 && !this.inZone(i, side, 6)) {
          const p = road.pointAt(i, side * 9.4);
          rocks.push([p[0], t.heightAt(p[0], p[2]), p[2], 0.6 + noise2(i, 2) * 1.2]);
        }
      }
      // Chevrons on the outside of tight corners, every 12 m.
      const k = road.kappa[i];
      if (Math.abs(k) > 1 / 40 && i % 6 === 0) {
        const side = k > 0 ? -1 : 1;
        if (this.inZone(i, side)) continue;
        const p = road.pointAt(i, side * (road.w.RAIL + 0.6));
        chevrons.push([p, road.heading[i], side]);
      }
      // Utility poles down one side, close to the road.
      if (i % 18 === 0) {
        const side = t.sideProfile(i, 1) >= 0 ? 1 : -1;
        if (this.inZone(i, side, 6)) continue;
        const p = road.pointAt(i, side * 5.6);
        poles.push([p[0], t.heightAt(p[0], p[2]) - 0.3, p[2]]);
      }
    }
    const inst = (geo, mat, list, place) => {
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((item, n) => mesh.setMatrixAt(n, place(item)));
      this.scene.add(mesh);
      return mesh;
    };
    const postGeo = new THREE.BoxGeometry(0.1, 1.1, 0.1);
    postGeo.translate(0, 0.55, 0);
    inst(postGeo, new THREE.MeshLambertMaterial({ color: 0xe8e8e8 }), posts, ([p, h]) => m.compose(v.set(...p), q.setFromAxisAngle(up, h), sc.set(1, 1, 1)));
    const refl = new THREE.BoxGeometry(0.12, 0.12, 0.04);
    const reflMat = new THREE.MeshBasicMaterial({ color: 0xff8a1c });
    inst(refl, reflMat, reflectors, ([p, h]) => m.compose(v.set(...p), q.setFromAxisAngle(up, h), sc.set(1, 1, 1)));
    inst(refl, reflMat, railRefl, ([p, h]) => m.compose(v.set(...p), q.setFromAxisAngle(up, h), sc.set(0.8, 0.6, 1)));
    // Snow poles: a striped pole and a red-and-white arrow board pointing down at the road edge.
    {
      const sc2 = document.createElement('canvas');
      sc2.width = 4;
      sc2.height = 16;
      const sg = sc2.getContext('2d');
      for (let k = 0; k < 8; k++) {
        sg.fillStyle = k % 2 ? '#f2f2ee' : '#d11d1d';
        sg.fillRect(0, k * 2, 4, 2);
      }
      const stripe = new THREE.CanvasTexture(sc2);
      stripe.colorSpace = THREE.SRGBColorSpace;
      stripe.magFilter = THREE.NearestFilter;
      const poleGeo2 = new THREE.BoxGeometry(0.07, 3.6, 0.07);
      poleGeo2.translate(0, 1.8, 0);
      inst(poleGeo2, new THREE.MeshLambertMaterial({ map: stripe }), snowPoles, ([p, h]) => m.compose(v.set(...p), q.setFromAxisAngle(up, h), sc.set(1, 1, 1)));
      const ac = document.createElement('canvas');
      ac.width = ac.height = 32;
      const ag = ac.getContext('2d');
      ag.clearRect(0, 0, 32, 32);
      ag.fillStyle = '#d11d1d';
      ag.beginPath();
      ag.moveTo(2, 2);
      ag.lineTo(30, 2);
      ag.lineTo(16, 30);
      ag.closePath();
      ag.fill();
      ag.fillStyle = '#f2f2ee';
      for (const y of [8, 17]) {
        ag.beginPath();
        ag.moveTo(2 + y * 0.5 + 2, y);
        ag.lineTo(30 - y * 0.5 - 2, y);
        ag.lineTo(30 - y * 0.5 - 4, y + 4);
        ag.lineTo(2 + y * 0.5 + 4, y + 4);
        ag.closePath();
        ag.fill();
      }
      const arrowTex = new THREE.CanvasTexture(ac);
      arrowTex.colorSpace = THREE.SRGBColorSpace;
      const arrow = new THREE.PlaneGeometry(0.5, 0.5);
      arrow.translate(0, 3.35, 0.05);
      const arrowMat = new THREE.MeshLambertMaterial({ map: arrowTex, side: THREE.DoubleSide, transparent: true, alphaTest: 0.5, emissive: 0x2a0606 });
      inst(arrow, arrowMat, snowPoles, ([p, h]) => m.compose(v.set(...p), q.setFromAxisAngle(up, h), sc.set(1, 1, 1)));
    }
    // Chevron sign: yellow board with a black arrow, on a short post, facing oncoming traffic.
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    g.fillStyle = '#f2c21a';
    g.fillRect(0, 0, 32, 32);
    g.fillStyle = '#111';
    g.beginPath();
    g.moveTo(8, 4);
    g.lineTo(21, 16);
    g.lineTo(8, 28);
    g.lineTo(14, 28);
    g.lineTo(27, 16);
    g.lineTo(14, 4);
    g.closePath();
    g.fill();
    const chevTex = new THREE.CanvasTexture(c);
    chevTex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.PlaneGeometry(0.7, 0.7);
    board.translate(0, 1.25, 0);
    const chevMat = new THREE.MeshLambertMaterial({ map: chevTex, emissive: 0x332600, side: THREE.DoubleSide });
    const forRight = chevrons.filter((x) => x[2] > 0);
    const forLeft = chevrons.filter((x) => x[2] < 0);
    // The arrow points toward the turn: mirror the board for one direction.
    inst(board, chevMat, forRight, ([p, h]) => m.compose(v.set(...p), q.setFromAxisAngle(up, h + Math.PI), sc.set(-1, 1, 1)));
    inst(board, chevMat, forLeft, ([p, h]) => m.compose(v.set(...p), q.setFromAxisAngle(up, h + Math.PI), sc.set(1, 1, 1)));
    inst(postGeo, new THREE.MeshLambertMaterial({ color: 0x777777 }), chevrons, ([p, h]) => m.compose(v.set(...p), q.setFromAxisAngle(up, h), sc.set(0.6, 0.85, 0.6)));
    const poleGeo = new THREE.CylinderGeometry(0.13, 0.16, 10, 6);
    poleGeo.translate(0, 5, 0);
    inst(poleGeo, new THREE.MeshLambertMaterial({ color: 0x5c5650 }), poles, (p) => m.compose(v.set(...p), q.identity(), sc.set(1, 1, 1)));
    const barGeo = new THREE.BoxGeometry(1.6, 0.1, 0.1);
    barGeo.translate(0, 9.2, 0);
    inst(barGeo, new THREE.MeshLambertMaterial({ color: 0x5c5650 }), poles, (p) => m.compose(v.set(...p), q.identity(), sc.set(1, 1, 1)));
    // Sagging wires between the poles.
    const wire = [];
    for (let k = 0; k < poles.length - 1; k++) {
      const [a, b] = [poles[k], poles[k + 1]];
      if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 70) continue;
      for (const off of [-0.7, 0.7]) {
        for (let s = 0; s < 6; s++) {
          const f0 = s / 6;
          const f1 = (s + 1) / 6;
          const at = (f) => [a[0] + (b[0] - a[0]) * f + off, a[1] + 9.2 + (b[1] - a[1]) * f - Math.sin(Math.PI * f) * 1.2, a[2] + (b[2] - a[2]) * f];
          wire.push(...at(f0), ...at(f1));
        }
      }
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    this.scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x1a1c22 })));
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMesh = inst(rockGeo, new THREE.MeshLambertMaterial({ color: 0x5a5852, flatShading: true }), rocks, ([x, y, z, r]) => m.compose(v.set(x, y + r * 0.3, z), q.setFromAxisAngle(up, x * 3), sc.set(r * 1.3, r, r)));
    void rockMesh;

    // Uphill cuts: concrete retaining walls on Akina; bare, mossy rock faces on the wilder roads.
    const rocky = !!this.track.rockCuts;
    const wallTex = (() => {
      const cv = document.createElement('canvas');
      const gg = cv.getContext('2d');
      if (!rocky) {
        cv.width = cv.height = 32;
        gg.fillStyle = '#7d7c76';
        gg.fillRect(0, 0, 32, 32);
        gg.fillStyle = '#5d5c57';
        gg.fillRect(0, 0, 32, 3);
        gg.fillRect(0, 0, 3, 32);
      } else {
        // Layered grey-brown rock with dark cracks, and moss creeping down from the top.
        cv.width = cv.height = 64;
        gg.fillStyle = '#5b5750';
        gg.fillRect(0, 0, 64, 64);
        for (let y = 0; y < 64; y += 2) {
          const k = 70 + Math.round(noise2(0.5, y / 6) * 40);
          gg.fillStyle = `rgb(${k},${k - 4},${k - 10})`;
          gg.fillRect(0, y, 64, 2);
        }
        for (let n = 0; n < 380; n++) {
          const k = 50 + Math.random() * 60;
          gg.fillStyle = `rgb(${k},${k - 3},${k - 8})`;
          gg.fillRect(Math.random() * 64, Math.random() * 64, 2, 1);
        }
        gg.strokeStyle = '#2b2925';
        gg.lineWidth = 1;
        for (let n = 0; n < 9; n++) {
          let x = Math.random() * 64;
          gg.beginPath();
          gg.moveTo(x, 0);
          for (let y = 8; y <= 64; y += 8) gg.lineTo((x += (Math.random() - 0.5) * 10), y);
          gg.stroke();
        }
        for (let n = 0; n < 260; n++) {
          const y = Math.random() ** 2.2 * 64;
          gg.fillStyle = Math.random() < 0.5 ? '#3c5a2a' : '#4f6e33';
          gg.fillRect(Math.random() * 64, 63 - y, 2 + Math.random() * 3, 2);
        }
      }
      const tx = new THREE.CanvasTexture(cv);
      tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
      tx.colorSpace = THREE.SRGBColorSpace;
      return tx;
    })();
    const wallMat = new THREE.MeshLambertMaterial({ map: wallTex, side: THREE.DoubleSide, flatShading: rocky });
    if (!rocky) addPhotoDetail(wallMat, 'concrete_photo.jpg', CONCRETE); // (concrete walls: the concrete photo)
    // Real roads: red-tan rock in Wyoming, pale granite up high, mossy banks in the redwoods.
    const tinted = {};
    const wallFor = (i) => {
      if (!this.track.sceneAt) return wallMat;
      const g = this.sceneAt(i).ground;
      const tint = { sage: 0xe8a27a, tundra: 0xd8d4cc, redwood: 0x8a9a70, grass: 0xc8b48c }[g];
      if (!tint) return wallMat;
      return (tinted[g] ??= new THREE.MeshLambertMaterial({ map: wallTex, color: tint, side: THREE.DoubleSide, flatShading: rocky }));
    };
    // A rock face gets a bulging middle row so it reads as rough stone rather than a flat panel.
    const rows = rocky ? [[8.6, -0.6, 0], [9.9 + 0, 1.8, 1], [11.4, 5.2, 0]] : [[8.6, -0.6, 0], [11, 4.2, 0]];
    for (const side of [1, -1]) {
      for (let i0 = 0; i0 < road.count - 1; i0 += ROAD_CHUNK) {
        const i1 = Math.min(road.count - 1, i0 + ROAD_CHUNK);
        const pos = [];
        const uv = [];
        const at = (i, [d, up, bulge]) => {
          const j = bulge ? (noise2(i * 0.45, side * 3) - 0.5) * 1.6 : 0;
          const k = bulge ? (noise2(i * 0.3 + 5, side) - 0.5) * 1.2 : 0;
          return road.pointAt(i, side * (d + j), up + k);
        };
        for (let i = i0; i < i1; i++) {
          if (!this.#wallAt(i, side) || !this.#wallAt(i + 1, side)) continue;
          const u0 = (i * STEP) / 3;
          const u1 = ((i + 1) * STEP) / 3;
          for (let r = 0; r < rows.length - 1; r++) {
            const v0 = (r / (rows.length - 1)) * 1.7;
            const v1 = ((r + 1) / (rows.length - 1)) * 1.7;
            const quad = [at(i, rows[r]), at(i + 1, rows[r]), at(i + 1, rows[r + 1]), at(i, rows[r + 1])];
            for (const [vv, uu] of [[quad[0], [u0, v0]], [quad[1], [u1, v0]], [quad[2], [u1, v1]], [quad[0], [u0, v0]], [quad[2], [u1, v1]], [quad[3], [u0, v1]]]) {
              pos.push(...vv);
              uv.push(...uu);
            }
          }
        }
        if (!pos.length) continue;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.computeVertexNormals();
        const mid = Math.floor((i0 + i1) / 2);
        this.#addChunk(new THREE.Mesh(geo, wallFor(mid)), road.x[mid], road.z[mid], ROAD_CHUNK * STEP * 0.6);
      }
    }
  }

  #buildLake() {
    const water = new THREE.MeshLambertMaterial({ color: 0x0c1b33, emissive: 0x050b18 });
    this.waterMat = water;
    this.#buildCreek();
    const glintMat = new THREE.MeshBasicMaterial({ map: glowTexture('rgba(190,210,255,0.5)', 'rgba(120,150,220,0)'), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    for (const lk of this.terrain.lakes) {
      const w = new THREE.Mesh(new THREE.CircleGeometry(lk.r + 30, 40), water);
      w.rotation.x = -Math.PI / 2;
      w.position.set(lk.x, lk.level, lk.z);
      // Reeds round the edge of the smaller ponds, and the moon (or sun) glinting on the water.
      const g = new THREE.Group();
      g.add(w);
      const glint = new THREE.Mesh(new THREE.PlaneGeometry(lk.r * 0.15, lk.r * 0.6), glintMat);
      glint.rotation.x = -Math.PI / 2;
      glint.position.set(lk.x + lk.r * 0.1, lk.level + 0.05, lk.z - lk.r * 0.2);
      g.add(glint);
      const reed = new THREE.MeshLambertMaterial({ color: 0x5f6b33, flatShading: true });
      const reedGeo = new THREE.ConeGeometry(0.25, 1.6, 4);
      for (let k = 0; k < Math.round(lk.r / 2); k++) {
        const a = (k / Math.round(lk.r / 2)) * Math.PI * 2 + noise2(k, lk.r) * 0.4;
        const rr = lk.r * (0.92 + noise2(k * 1.7, 2) * 0.16);
        const rx = lk.x + Math.sin(a) * rr;
        const rz = lk.z + Math.cos(a) * rr;
        const m = new THREE.Mesh(reedGeo, reed);
        m.position.set(rx, lk.level + 0.7, rz);
        g.add(m);
      }
      this.#addChunk(g, lk.x, lk.z, lk.r + 40, 'ground');
    }
  }

  // A few houses, a shop and a vending machine glowing at the bottom of the pass.
  #buildTown() {
    const t = this.terrain;
    if (t.town.none) return;
    const road = this.road;
    const win = windowsTexture();
    // By day: plaster walls with dark windows and a timber band; at night the windows light up.
    const day = document.createElement('canvas');
    day.width = win.image.width;
    day.height = win.image.height;
    const dg = day.getContext('2d');
    dg.drawImage(win.image, 0, 0);
    const px = dg.getImageData(0, 0, day.width, day.height);
    for (let k = 0; k < px.data.length; k += 4) {
      const lit = px.data[k] + px.data[k + 1] + px.data[k + 2] > 60;
      const y = Math.floor(k / 4 / day.width);
      const wall = y % (day.height / 2) < 2 ? [92, 70, 52] : [255, 250, 238];
      const rgb = lit ? [58, 66, 78] : wall;
      for (let c = 0; c < 3; c++) px.data[k + c] = rgb[c];
      px.data[k + 3] = 255;
    }
    dg.putImageData(px, 0, 0);
    const dayTex = new THREE.CanvasTexture(day);
    dayTex.wrapS = dayTex.wrapT = THREE.RepeatWrapping;
    dayTex.magFilter = THREE.NearestFilter;
    dayTex.colorSpace = THREE.SRGBColorSpace;
    const wallMats = [0xd8ccb4, 0xb99f80, 0xc9c8c0, 0xa8987f].map((c) => new THREE.MeshLambertMaterial({ color: c, map: dayTex, emissive: 0xffffff, emissiveMap: win, emissiveIntensity: 0.9 }));
    this.townMats = wallMats;
    const roofMat = new THREE.MeshLambertMaterial({ color: 0x2a2f38, flatShading: true });
    let placed = 0;
    for (let k = 0; k < 160 && placed < 34; k++) {
      const a = noise2(k * 1.7, 3.1) * Math.PI * 2 + k;
      const d = 20 + noise2(k * 0.9, 7.7) * (t.town.r - 30);
      const x = t.town.x + Math.cos(a) * d;
      const z = t.town.z + Math.sin(a) * d;
      const near = t.nearestRoad(x, z, 40);
      if (near.d < 13) continue;
      const w = 7 + noise2(k, 1) * 7;
      const dpt = 6 + noise2(1, k) * 6;
      const h = 4 + Math.round(noise2(k, k) * 2) * 3;
      const y = t.heightAt(x, z);
      const yaw = near.i >= 0 ? t.road.heading[near.i] : 0;
      const box = new THREE.BoxGeometry(w, h, dpt);
      const uv = box.getAttribute('uv');
      for (let v = 0; v < uv.count; v++) uv.setXY(v, uv.getX(v) * (w / 6), uv.getY(v) * (h / 4));
      const house = new THREE.Mesh(box, wallMats[k % wallMats.length]);
      house.position.set(x, y + h / 2, z);
      house.rotation.y = yaw;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, dpt) * 0.55, 2.2, 4), roofMat);
      roof.position.set(x, y + h + 1.1, z);
      roof.rotation.y = yaw + Math.PI / 4;
      const g = new THREE.Group();
      g.add(house, roof);
      this.#addChunk(g, x, z, 15);
      placed++;
    }
    // Vending machine in town.
    const f = Math.min(road.count - 12, t.town.i + 10);
    const p = road.pointAt(f, -(road.w.RAIL + 1.6));
    const vend = new THREE.Mesh(new THREE.BoxGeometry(1, 1.9, 0.8), new THREE.MeshBasicMaterial({ color: 0xdff4ff }));
    vend.position.set(p[0], p[1] + 0.95, p[2]);
    vend.rotation.y = road.heading[f];
    const glowSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(190,230,255,0.7)', 'rgba(120,180,255,0)'), blending: THREE.AdditiveBlending, depthWrite: false }));
    glowSprite.scale.set(8, 8, 1);
    glowSprite.position.copy(vend.position);
    this.scene.add(vend, glowSprite);
    this.lampGlows?.push(glowSprite);
  }

  #buildLines() {
    const road = this.road;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 8;
    const g = c.getContext('2d');
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 2; y++) {
        g.fillStyle = (x + y) % 2 ? '#111' : '#eee';
        g.fillRect(x * 4, y * 4, 4, 4);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    const mat = new THREE.MeshLambertMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2 });
    this.lineMeshes = [road.startIndex, road.finishIndex].map((i) => {
      const m = new THREE.Mesh(this.#lineGeo(i), mat);
      this.scene.add(m);
      return m;
    });
  }

  // A chequered strip across the road at sample i.
  #lineGeo(i) {
    const road = this.road;
    const a = road.pointAt(i, road.w.PAVED, 0.02);
    const b = road.pointAt(i, -road.w.PAVED, 0.02);
    const h = road.heading[i];
    const f = [Math.sin(h) * 0.6, 0, Math.cos(h) * 0.6];
    const pos = [a[0] - f[0], a[1], a[2] - f[2], b[0] - f[0], b[1], b[2] - f[2], b[0] + f[0], b[1], b[2] + f[2], a[0] + f[0], a[1], a[2] + f[2]];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    geo.setIndex([0, 2, 1, 0, 3, 2]);
    geo.computeVertexNormals();
    return geo;
  }

  // Things that make the mountain feel lived-in: curve mirrors at the blind corners, warning and
  // speed signs, stone lanterns, little roadside shrines and the odd red torii gate.
  #buildLandmarks() {
    const road = this.road;
    const t = this.terrain;
    const add = (obj, i) => {
      // Nothing stands on a pull-off or lot.
      const p = obj.position;
      if (this.#onLot(p.x, p.z, i, 1.5)) return;
      this.#addChunk(obj, road.x[i], road.z[i], 25);
    };
    const canvasTex = (draw, w = 64, h = 64) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      draw(c.getContext('2d'));
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      return tx;
    };
    const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
    const orange = lambert(0xe8711c);
    const grey = lambert(0x8a8a88);
    const stone = lambert(0x7c7a72, { flatShading: true });
    const red = lambert(0xc4261d);
    const black = lambert(0x1b1b1d);
    const mirrorFace = new THREE.MeshBasicMaterial({ color: 0xb8c8d8 });
    const warnTex = canvasTex((g) => {
      g.fillStyle = '#f1c40f';
      g.beginPath();
      g.moveTo(32, 2);
      g.lineTo(62, 32);
      g.lineTo(32, 62);
      g.lineTo(2, 32);
      g.closePath();
      g.fill();
      g.strokeStyle = '#111';
      g.lineWidth = 3;
      g.stroke();
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(26, 46);
      g.lineTo(26, 30);
      g.quadraticCurveTo(26, 20, 38, 20);
      g.stroke();
      g.beginPath();
      g.moveTo(36, 13);
      g.lineTo(44, 20);
      g.lineTo(36, 27);
      g.fillStyle = '#111';
      g.fill();
    });
    const speedTex = canvasTex((g) => {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(32, 32, 30, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#d2201a';
      g.lineWidth = 8;
      g.beginPath();
      g.arc(32, 32, 26, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#1b3ea8';
      g.font = 'bold 26px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('40', 32, 34);
    });
    const signMat = (map) => new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, transparent: true, alphaTest: 0.5 });
    const warnMat = signMat(warnTex);
    // Warning-sign faces: a yellow diamond with a black symbol.
    const diamond = (drawIcon) =>
      signMat(
        canvasTex((g) => {
          g.fillStyle = '#f1c40f';
          g.beginPath();
          g.moveTo(32, 2);
          g.lineTo(62, 32);
          g.lineTo(32, 62);
          g.lineTo(2, 32);
          g.closePath();
          g.fill();
          g.strokeStyle = '#111';
          g.lineWidth = 3;
          g.stroke();
          g.fillStyle = '#111';
          g.strokeStyle = '#111';
          g.lineWidth = 5;
          g.lineCap = 'round';
          drawIcon(g);
        }),
      );
    const warnMats = {
      curve: warnMat,
      // A U-turn arrow.
      hairpin: diamond((g) => {
        g.beginPath();
        g.moveTo(24, 46);
        g.lineTo(24, 28);
        g.arc(32, 28, 8, Math.PI, 0);
        g.lineTo(40, 40);
        g.stroke();
        g.beginPath();
        g.moveTo(33, 38);
        g.lineTo(40, 47);
        g.lineTo(47, 38);
        g.fill();
      }),
      // A slope going down to the right.
      decline: diamond((g) => {
        g.beginPath();
        g.moveTo(16, 24);
        g.lineTo(48, 42);
        g.lineTo(16, 42);
        g.closePath();
        g.fill();
      }),
      // A wiggling road.
      winding: diamond((g) => {
        g.beginPath();
        g.moveTo(26, 48);
        g.bezierCurveTo(44, 42, 20, 32, 36, 26);
        g.bezierCurveTo(46, 22, 26, 18, 32, 14);
        g.stroke();
      }),
    };
    const plateCache = new Map();
    const plateMat = (text) => {
      if (!plateCache.has(text)) {
        plateCache.set(
          text,
          signMat(
            canvasTex(
              (g) => {
                g.fillStyle = '#f7f5ee';
                g.fillRect(0, 0, 128, 36);
                g.strokeStyle = '#111';
                g.lineWidth = 3;
                g.strokeRect(2, 2, 124, 32);
                g.fillStyle = '#111';
                g.font = 'bold 20px sans-serif';
                g.textAlign = 'center';
                g.textBaseline = 'middle';
                g.fillText(text, 64, 19);
              },
              128,
              36,
            ),
          ),
        );
      }
      return plateCache.get(text);
    };
    const PLATE_TEXT = { hairpin: 'HAIRPIN', winding: 'WINDING ROAD', curve: 'BEND' };
    const speedMat = signMat(speedTex);
    const pole = (h, mat = grey, r = 0.05) => {
      const geo = new THREE.CylinderGeometry(r, r, h, 6);
      geo.translate(0, h / 2, 0);
      return new THREE.Mesh(geo, mat);
    };
    // Place an object on the roadside at sample i, `off` metres to the side, facing oncoming cars.
    const place = (obj, i, side, off) => {
      const p = road.pointAt(i, side * off);
      obj.position.set(p[0], Math.max(p[1], t.heightAt(p[0], p[2])) - 0.05, p[2]);
      obj.rotation.y = road.heading[i] + Math.PI;
      return obj;
    };

    let lastMirror = -999;
    let lastWarn = -999;
    for (let i = 30; i < road.count - 30; i++) {
      const k = road.kappa[i];
      const side = k > 0 ? -1 : 1; // outside of the corner
      // Curve mirrors on the outside of blind, tight corners.
      if (Math.abs(k) > 1 / 26 && i - lastMirror > 40 && this.track.shrines !== false) {
        const g = new THREE.Group();
        g.add(pole(2.6, orange, 0.06));
        const rim = new THREE.Mesh(new THREE.CircleGeometry(0.5, 16), orange);
        rim.position.set(0, 2.9, 0.02);
        const face = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), mirrorFace);
        face.position.set(0, 2.9, 0.04);
        g.add(rim, face);
        add(place(g, i, side, 5.2), i);
        lastMirror = i;
      }
      // Yellow warning signs about 80 m before what is coming: a hairpin, a steep descent, a run of
      // winding bends, or an ordinary bend.
      if (i - lastWarn > 90 && Math.abs(k) < 1 / 60) {
        const ahead = (a, b, f) => {
          for (let j = i + a; j < Math.min(road.count - 1, i + b); j++) if (f(j)) return j;
          return -1;
        };
        let kind = null;
        let flip = 1;
        const hp = ahead(30, 55, (j) => Math.abs(road.kappa[j]) > 1 / 16);
        if (hp >= 0) {
          kind = 'hairpin';
          flip = road.kappa[hp] < 0 ? -1 : 1;
        } else {
          let drop = 0;
          for (let j = i + 30; j < Math.min(road.count - 1, i + 110); j++) drop += road.y[j + 1] - road.y[j];
          let flips = 0;
          let prev = 0;
          for (let j = i + 30; j < Math.min(road.count - 1, i + 200); j++) {
            const sgn = Math.abs(road.kappa[j]) > 1 / 70 ? Math.sign(road.kappa[j]) : 0;
            if (sgn && sgn !== prev) {
              if (prev) flips++;
              prev = sgn;
            }
          }
          if (drop / 160 < -0.075) kind = 'decline';
          else if (flips >= 4) kind = 'winding';
          else {
            const c = ahead(30, 40, (j) => Math.abs(road.kappa[j]) > 1 / 35);
            if (c >= 0) {
              kind = 'curve';
              flip = road.kappa[c] < 0 ? -1 : 1;
            }
          }
          if (kind === 'decline') this.lastDrop = Math.round((-drop / 160) * 100);
        }
        if (kind) {
          const g = new THREE.Group();
          g.add(pole(2.1));
          const board = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), warnMats[kind]);
          board.position.y = 2.35;
          if (flip < 0) board.scale.x = -1;
          g.add(board);
          const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.22), plateMat(kind === 'decline' ? `${this.lastDrop}% DOWN` : PLATE_TEXT[kind]));
          plate.position.y = 1.78;
          g.add(plate);
          add(place(g, i, -1, 5.4), i);
          lastWarn = i;
        }
      }
      // Speed limit signs every 600 m.
      if (i % 300 === 0) {
        const g = new THREE.Group();
        g.add(pole(2.2));
        const board = new THREE.Mesh(new THREE.CircleGeometry(0.33, 20), speedMat);
        board.position.y = 2.3;
        g.add(board);
        add(place(g, i, -1, 5.4), i);
      }
      // Stone lanterns, little shrines and torii gates where there is room beside the road.
      if (i % 300 === 150 && this.track.shrines !== false) {
        const side2 = t.sideProfile(i, 1) >= 0 ? 1 : -1;
        if (road.clearance(i, side2, 20) < 20) continue;
        const g = new THREE.Group();
        // Mostly little jizo shrines and stone lanterns; a red torii only now and then.
        const roll = noise2(i * 0.13, 4);
        const kind = roll < 0.15 ? 0 : roll < 0.6 ? 1 : 2;
        if (kind === 0) {
          // Torii gate.
          for (const x of [-1.4, 1.4]) {
            const p = pole(3.4, red, 0.13);
            p.position.x = x;
            g.add(p);
          }
          const kasagi = new THREE.Mesh(new THREE.BoxGeometry(4, 0.22, 0.32), black);
          kasagi.position.y = 3.5;
          const nuki = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.16, 0.2), red);
          nuki.position.y = 2.9;
          g.add(kasagi, nuki);
        } else if (kind === 1) {
          // Small shrine: a stone base and a wooden hut with a dark roof, with a red bib on a statue.
          const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.4, 1.2), stone);
          base.position.y = 0.2;
          const hut = new THREE.Mesh(new THREE.BoxGeometry(1, 0.9, 0.8), lambert(0x6a4a2e));
          hut.position.y = 0.85;
          const roof = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.5, 4), black);
          roof.position.y = 1.55;
          roof.rotation.y = Math.PI / 4;
          const jizo = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.3, 2, 6), stone);
          jizo.position.set(0.85, 0.65, 0.3);
          const bib = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.2, 6), red);
          bib.position.set(0.85, 0.72, 0.3);
          g.add(base, hut, roof, jizo, bib);
        } else {
          // Pair of stone lanterns.
          for (const x of [-1.2, 1.2]) {
            const b = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.9, 6), stone);
            b.position.set(x, 0.45, 0);
            const box = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.4, 0.45), stone);
            box.position.set(x, 1.1, 0);
            const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.3, 4), stone);
            cap.position.set(x, 1.45, 0);
            cap.rotation.y = Math.PI / 4;
            g.add(b, box, cap);
          }
        }
        g.scale.setScalar(1);
        add(place(g, i, side2, 11), i);
      }
    }
  }

  // In front of an overlook the trees are cut back, so there is something to look at.
  #inView(x, z) {
    this.views ??= this.terrain.zones
      .filter((q) => q.lot?.view)
      .map((q) => {
        const i = Math.round((q.i0 + q.i1) / 2);
        const h = this.road.heading[i];
        return { x: this.road.x[i], z: this.road.z[i], ox: Math.cos(h) * q.side, oz: -Math.sin(h) * q.side };
      });
    for (const v of this.views) {
      const out = (x - v.x) * v.ox + (z - v.z) * v.oz;
      const across = Math.abs((x - v.x) * v.oz - (z - v.z) * v.ox);
      if (out > 10 && out < 150 && across < 30 + out * 0.6) return true;
    }
    return false;
  }

  // Mt. Haruna's own things: a numbered sign at each corner, the speed bumps' yellow triangles, the
  // road that plays a tune, the water tank at the pass, the deck and night view at the overlook, and
  // the cone of Haruna-Fuji over the lake.
  #buildHaruna() {
    const road = this.road;
    const t = this.terrain;
    const at = (k) => Math.min(road.count - 2, Math.round(this.track.markAt(k) / STEP));
    const tex = (w, h, draw) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      draw(c.getContext('2d'), w, h);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      return tx;
    };
    const mat = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
    const grey = mat(0x8a8d8c);
    const post = new THREE.CylinderGeometry(0.05, 0.05, 2.7, 6);
    post.translate(0, 1.35, 0);
    // A board on a post at the roadside, facing the cars coming down.
    const board = (map, w, h, i, side, off = 3.95) => {
      const g = new THREE.Group();
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.32, side: THREE.DoubleSide }));
      face.position.set(0, 2.35, 0.06);
      g.add(new THREE.Mesh(post, grey), face);
      const p = road.pointAt(i, side * off);
      g.position.set(p[0], Math.max(p[1], t.heightAt(p[0], p[2])) - 0.05, p[2]);
      g.rotation.y = road.heading[i] + Math.PI;
      this.#addChunk(g, p[0], p[2], 6);
    };

    // The corner signs, on the outside where you look as you turn in.
    for (const [n, deg, r] of CORNERS) {
      const map = tex(96, 80, (g) => {
        g.fillStyle = '#f4f2e8';
        g.fillRect(0, 0, 96, 80);
        g.strokeStyle = '#1f6b3d';
        g.lineWidth = 5;
        g.strokeRect(4, 4, 88, 72);
        g.fillStyle = '#15512c';
        g.textAlign = 'center';
        g.font = 'bold 38px sans-serif';
        g.fillText(String(n), 48, 44);
        g.font = 'bold 17px sans-serif';
        g.fillText(`R=${r}`, 48, 66);
      });
      const i = at(`c${n}`);
      const side = deg > 0 ? -1 : 1;
      board(map, 1.25, 1.04, zoneAt(t.zones, i, side) ? Math.max(0, i - 22) : i, side);
    }

    // Paint lying on the road from sample i, `len` metres long: follows the camber and the bumps.
    const paint = (i, len, l0, l1, material) => {
      const pos = [];
      const uv = [];
      const idx = [];
      const m = Math.max(1, Math.round(len / STEP));
      for (let q = 0; q <= m; q++) {
        for (const [l, u] of [[l0, 0], [l1, 1]]) {
          pos.push(...road.pointAt(i + q, l, 0.02));
          uv.push(u, q / m);
        }
        if (q < m) idx.push(q * 2, q * 2 + 1, q * 2 + 2, q * 2 + 1, q * 2 + 3, q * 2 + 2);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, material);
      mesh.receiveShadow = true;
      this.#addChunk(mesh, road.x[i], road.z[i], len, 'ground');
    };
    const paintMat = (map) => new THREE.MeshLambertMaterial({ map, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 });
    const tri = paintMat(tex(128, 48, (g) => {
      g.fillStyle = '#d9a92a';
      for (let k = 0; k < 6; k++) {
        g.beginPath();
        g.moveTo(k * 21.3 + 2, 46);
        g.lineTo(k * 21.3 + 19, 46);
        g.lineTo(k * 21.3 + 10.6, 4);
        g.fill();
      }
    }));
    for (const i of road.bumps) paint(i - 1, 2 * STEP, 2.5, -2.5, tri);

    // The tune: a band of grooves for every note, close together for a high one.
    const s0 = this.track.markAt('tune0');
    const len = this.track.markAt('tune1') - s0;
    const bands = new Map();
    for (let k = 0; k < TUNE_NOTES; k++) {
      const { hz } = tuneAt((k + 0.5) / TUNE_NOTES);
      if (!hz) continue;
      if (!bands.has(hz)) {
        const lines = Math.round(hz / 26);
        bands.set(hz, paintMat(tex(8, 256, (g) => {
          g.fillStyle = '#26272a';
          for (let q = 0; q < lines; q++) g.fillRect(0, (q * 256) / lines, 8, Math.max(3, 256 / lines / 2.4));
        })));
      }
      paint(Math.round((s0 + (k * len) / TUNE_NOTES) / STEP), len / TUNE_NOTES - 1.5, 2.35, 0.2, bands.get(hz));
    }
    board(tex(192, 112, (g) => {
      g.fillStyle = '#1d5fa8';
      g.fillRect(0, 0, 192, 112);
      g.strokeStyle = '#fff';
      g.lineWidth = 4;
      g.strokeRect(5, 5, 182, 102);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.font = 'bold 22px sans-serif';
      g.fillText('メロディーライン', 96, 40);
      g.font = 'bold 30px sans-serif';
      g.fillText('♪ 50 km/h', 96, 82);
    }), 2.1, 1.22, Math.round(s0 / STEP) - 20, 1, 4.6);

    // The pass: the round water tank among the trees, on the other side of the road from the lay-by.
    {
      const i = at('pass') + 16;
      const p = road.pointAt(i, 13);
      const g = new THREE.Group();
      const steel = mat(0x9fb0a6);
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 4.6, 14), steel);
      tank.position.y = 2.6;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(3.4, 0.9, 14), mat(0x7d8d84));
      cap.position.y = 5.35;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 3.7, 1.4, 14), mat(0x8b8a84));
      base.position.y = -0.3;
      const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.6, 0.1), mat(0x5a625e));
      ladder.position.set(0, 2.6, 3.25);
      g.add(tank, cap, base, ladder);
      g.position.set(p[0], t.heightAt(p[0], p[2]) + 0.2, p[2]);
      g.rotation.y = road.heading[i] - Math.PI / 2;
      this.#addChunk(g, p[0], p[2], 8);
    }

    // The overlook: a wooden deck with a railing off the edge of the car park, and the lights of
    // Ikaho and the plain far below it at night.
    const z = t.zones.find((q) => q.lot?.label?.[0] === '高根展望台');
    if (z) {
      const i = Math.round((z.i0 + z.i1) / 2);
      const p = road.pointAt(i, z.side * (z.outerAt(i) + 3.4));
      const g = new THREE.Group();
      const wood = mat(0x7a5a3a);
      const dark = mat(0x55402b);
      const box = (w, h, d, m, x, y, zz) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        b.position.set(x, y, zz);
        g.add(b);
      };
      box(12, 0.25, 5.4, wood, 0, 0.35, 0); // x along the road, z out over the drop
      for (const y of [0.9, 1.35]) {
        box(12, 0.1, 0.1, dark, 0, y, 2.6);
        for (const x of [-5.95, 5.95]) box(0.1, 0.1, 5.2, dark, x, y, 0);
      }
      for (let x = -6; x <= 6; x += 2) {
        box(0.14, 1.2, 0.14, dark, x, 0.85, 2.6);
        box(0.22, 9, 0.22, dark, x, -4.2, 2.3);
      }
      box(3, 0.1, 0.5, wood, -2.5, 0.85, -0.4);
      box(3, 0.1, 0.5, wood, 2.5, 0.85, -0.4);
      const h = road.heading[i];
      g.position.set(p[0], road.y[i], p[2]);
      const out = [Math.cos(h) * z.side, -Math.sin(h) * z.side];
      g.rotation.y = Math.atan2(out[0], out[1]);
      this.#addChunk(g, p[0], p[2], 12);

      const pos = [];
      const col = [];
      const c = new THREE.Color();
      for (let k = 0; k < 900; k++) {
        // Thickest around the town, thinning out over the plain.
        const far = 420 + noise2(k * 0.73, 2.1) ** 1.6 * 2600;
        const a = (noise2(k * 1.31, 8.4) - 0.5) * 1.7;
        const dx = out[0] * Math.cos(a) - out[1] * Math.sin(a);
        const dz = out[0] * Math.sin(a) + out[1] * Math.cos(a);
        pos.push(p[0] + dx * far, road.y[i] - 70 - far * 0.035 - noise2(k, 5) * 14, p[2] + dz * far);
        c.setHex([0xffc37a, 0xffe2b0, 0xffb060, 0xdfeaff][k % 4]).multiplyScalar(0.55 + noise2(k, 3) * 0.45);
        col.push(c.r, c.g, c.b);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2.6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      pts.frustumCulled = false;
      this.scene.add(pts);
      this.nightView = { pts, x: p[0], z: p[2] };
    }

    // Haruna-Fuji: the round green cone standing over the lake and the marsh.
    {
      const i = at('straight');
      const p = road.pointAt(i, 1150);
      const x = p[0] + Math.sin(road.heading[i]) * 520;
      const zz = p[2] + Math.cos(road.heading[i]) * 520;
      const geo = new THREE.ConeGeometry(760, 330, 40, 12);
      const v = geo.getAttribute('position');
      const cols = [];
      const c = new THREE.Color();
      for (let k = 0; k < v.count; k++) {
        const f = (v.getY(k) + 165) / 330; // 0 at the foot, 1 at the top
        const ang = Math.atan2(v.getZ(k), v.getX(k));
        const wob = 1 + (noise2(Math.cos(ang) * 4 + 9, Math.sin(ang) * 4 + f * 3) - 0.5) * 0.16;
        const flare = 1 - 0.22 * Math.sin(f * Math.PI); // hollow sides, like a volcano
        v.setX(k, v.getX(k) * flare * wob);
        v.setZ(k, v.getZ(k) * flare * wob);
        if (f > 0.97) v.setY(k, v.getY(k) - 12);
        c.setHex(0x3c5a34).lerp(new THREE.Color(0x6a7240), noise2(ang * 6, f * 9) * 0.7);
        cols.push(c.r, c.g, c.b);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      geo.computeVertexNormals();
      const cone = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
      cone.position.set(x, road.y[i] - 25 + 165, zz);
      this.scene.add(cone);
    }
  }

  // What you find alone on a quiet Japanese mountain road at night: a single vending machine
  // glowing at the edge of the forest, and an old bus stop (tin shelter, a bench, the round sign)
  // for a bus that comes twice a day. One or the other every couple of kilometres.
  #buildLonelyStops() {
    const road = this.road;
    const t = this.terrain;
    const lam = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
    const concrete = addPhotoDetail(lam(0x8d8b85), 'concrete_photo.jpg', CONCRETE);
    const tin = lam(0x6f7b80);
    const rust = lam(0x7a4a2c);
    const wood = lam(0x6b5236);
    const tex = (w, h, draw) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      draw(c.getContext('2d'));
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      tx.magFilter = THREE.NearestFilter;
      return tx;
    };
    // The machine's front: lit rows of cans and bottles behind glass, price buttons, the slot.
    const front = tex(32, 64, (g) => {
      g.fillStyle = '#e9eef2';
      g.fillRect(0, 0, 32, 64);
      g.fillStyle = '#f7fbff';
      g.fillRect(2, 3, 28, 30);
      const cans = ['#c4261d', '#1d5fb4', '#e0a020', '#2f8a3c', '#f2f2f2', '#6b3a1e', '#d84a8a'];
      for (let r = 0; r < 3; r++) {
        for (let k = 0; k < 6; k++) {
          g.fillStyle = cans[(r * 5 + k * 3) % cans.length];
          g.fillRect(3 + k * 4.5, 5 + r * 10, 3, 6);
          g.fillStyle = '#d93a2a';
          g.fillRect(3 + k * 4.5, 12 + r * 10, 3, 1);
        }
      }
      g.fillStyle = '#26323c';
      g.fillRect(4, 38, 10, 6);
      g.fillStyle = '#9aa4ac';
      g.fillRect(20, 38, 6, 3);
      g.fillStyle = '#1b1f23';
      g.fillRect(4, 52, 24, 7);
    });
    const machineMat = [lam(0xd9dee2), lam(0xd9dee2), lam(0xd9dee2), lam(0xd9dee2), new THREE.MeshBasicMaterial({ map: front }), lam(0xd9dee2)];
    const glow = glowTexture('rgba(205,235,255,0.55)', 'rgba(150,200,255,0)');
    const sign = tex(32, 32, (g) => {
      g.fillStyle = '#f4f4f0';
      g.beginPath();
      g.arc(16, 16, 15, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#1d4fa0';
      g.lineWidth = 3;
      g.stroke();
      g.fillStyle = '#1d4fa0';
      g.font = 'bold 11px sans-serif';
      g.textAlign = 'center';
      g.fillText('バス', 16, 20);
    });
    const signMat = new THREE.MeshLambertMaterial({ map: sign, side: THREE.DoubleSide });
    let k = 0;
    for (let i = 600; i < road.count - 200; i += 1100 + Math.floor(noise2(i * 0.01, 3) * 500)) {
      // Find a spot nearby with room beside the road and no rail in the way.
      let at = -1;
      let side = 1;
      for (let d = 0; d < 200 && at < 0; d += 4) {
        for (const sd of [1, -1]) {
          const j = i + d;
          if (this.layout?.rail?.[sd]?.[j] || road.clearance(j, sd, 14) < 14 || Math.abs(road.kappa[j]) > 1 / 60) continue;
          const p = road.pointAt(j, sd * (road.w.RAIL + 2));
          if (this.#onLot(p[0], p[2], j, 3) || t.inLake?.(p[0], p[2])) continue;
          at = j;
          side = sd;
          break;
        }
      }
      if (at < 0) continue;
      const g = new THREE.Group();
      const p = road.pointAt(at, side * (road.w.RAIL + 2.2));
      const y = Math.max(t.heightAt(p[0], p[2]), road.y[at] - 0.3);
      g.position.set(p[0], y, p[2]);
      g.rotation.y = road.heading[at] + (side > 0 ? -Math.PI / 2 : Math.PI / 2); // front to the road
      const pad = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, 2.2), concrete);
      pad.position.y = 0.08;
      g.add(pad);
      if (k++ % 2 === 0) {
        // Vending machine, glowing, with its little light on the ground.
        const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1.85, 0.75), machineMat);
        m.position.set(0, 1.12, 0.2);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false }));
        halo.scale.set(3.2, 3.2, 1);
        halo.position.set(0, 1.2, 0.75);
        const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.7, 8), lam(0x2e6a3a));
        bin.position.set(0.8, 0.55, 0.3);
        g.add(m, halo, bin);
        this.lampGlows?.push(halo);
      } else {
        // Bus stop: a tin shelter with a rusty edge, a wooden bench, the round sign on its post.
        const back = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2, 0.06), tin);
        back.position.set(0, 1.2, -0.8);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.06, 1.4), rust);
        roof.position.set(0, 2.25, -0.25);
        roof.rotation.x = -0.12;
        for (const x of [-1.25, 1.25]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.1, 0.06), tin);
          post.position.set(x, 1.15, 0.35);
          g.add(post);
        }
        const bench = new THREE.Mesh(new THREE.BoxGeometry(2, 0.08, 0.4), wood);
        bench.position.set(0, 0.55, -0.55);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6), lam(0xb8b8b0));
        pole.position.set(1.7, 1.2, 0.8);
        const disc = new THREE.Mesh(new THREE.CircleGeometry(0.3, 16), signMat);
        disc.position.set(1.7, 2.3, 0.82);
        disc.rotation.y = 0;
        g.add(back, roof, bench, pole, disc);
      }
      this.#addChunk(g, p[0], p[2], 8);
    }
  }

  // Recolour for the time of day and switch the streetlight glow on after dark.
  setTime(preset) {
    this.cloudSea.setTime(preset);
    ROAD_WET.value = preset.wet ? 1 : 0;
    // The gas station is open by day and at sunset, closed at night.
    if (this.openSigns) {
      const night = !!preset.night;
      this.openSigns.open.visible = !night;
      this.openSigns.closed.visible = night;
    }
    for (const o of this.lampGlows) o.visible = preset.lights;
    this.isNight = !!preset.night;
    for (const w of this.townMats ?? []) w.emissiveIntensity = preset.lights ? 0.9 : 0;
    this.lampsOn = !!preset.lights;
  }

  // Street lamps shine real light, like the headlights: two spotlights (always the same number,
  // so nothing has to be rebuilt) sit in the lamps nearest the camera and light whatever is under
  // them: road, rails, verge, your car.
  #updateLampLights(camPos) {
    const N = 2; // you only ever pass under one or two at a time; each costs every pixel a little
    if (!this.lampLights) {
      this.lampLights = [];
      for (let k = 0; k < N; k++) {
        // A pool round the foot of the lamp that fades very gradually to nothing by about 19 m.
        const l = new THREE.SpotLight(0xffd29a, 0, 19, 1.0, 1, 2);
        this.scene.add(l, l.target);
        this.lampLights.push(l);
      }
    }
    const near = (this.lampSpots || [])
      .map((p) => [p, (p.pos[0] - camPos.x) ** 2 + (p.pos[2] - camPos.z) ** 2])
      .sort((a, b) => a[1] - b[1])
      .slice(0, N);
    this.lampLights.forEach((l, k) => {
      l.visible = !!this.lampsOn; // (by day they're out altogether: even a dark light costs every pixel)
      const hit = near[k];
      if (!hit || !this.lampsOn || hit[1] > 240 * 240) {
        l.intensity = 0;
        return;
      }
      l.position.set(...hit[0].pos);
      l.target.position.set(...hit[0].aim);
      // Fade in as it becomes one of the nearest, so lamps never pop on.
      const fade = Math.min(1, Math.max(0, (240 - Math.sqrt(hit[1])) / 60));
      l.intensity = 520 * fade;
    });
  }

  // Show only what is within reach: detail (trees, signs) closer in, ground (road, terrain) further.
  update(camPos, detailRange, groundRange = detailRange, dt = 0) {
    this.#updateLampLights(camPos);
    for (const c of this.chunks) {
      const dx = c.x - camPos.x;
      const dz = c.z - camPos.z;
      const lim = (c.ground ? groundRange : detailRange) + c.r;
      const d2 = dx * dx + dz * dz;
      c.group.visible = d2 < lim * lim;
      // Trees: full detail near, the simple stand-ins further out.
      const lod = c.group.userData.lod;
      if (lod && c.group.visible) {
        const near = d2 < (LOD_NEAR * this.treeDetail + c.r * 0.3) ** 2;
        if (near !== c.lodNear) {
          c.lodNear = near;
          for (const [a, b] of lod) {
            a.visible = near;
            b.visible = !near;
          }
        }
      }
    }
    this.cloudSea.update(dt);
    // The night view shows from the overlook only.
    if (this.nightView) {
      const { pts, x, z } = this.nightView;
      const o = this.isNight ? Math.max(0, Math.min(1, (130 - Math.hypot(camPos.x - x, camPos.z - z)) / 60)) : 0;
      pts.visible = o > 0;
      pts.material.opacity = o;
    }
    this.waterfalls.update(dt);
    if (this.fallsTex) this.fallsTex.offset.y += dt * 1.6;
    this.#updateCrowds(camPos, dt);
  }

  // For the tiny reflections: every tree as its simple stand-in, then back again.
  #plainTrees(on) {
    for (const c of this.chunks) if (c.lodNear && c.group.visible) for (const [a, b] of c.group.userData.lod) {
      a.visible = !on;
      b.visible = on;
    }
  }

  // Height of the far ranges (for checking whether a peak hides the sun).
  rangeHeightAt(x, z) {
    return this.ranges.heightAt(x, z);
  }
}
