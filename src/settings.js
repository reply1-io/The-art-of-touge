// Player settings and tuning values, saved on the device.
import { TUNABLE_DEFAULTS, WHEELS, BASE_CAR, carKey, carSave } from './config.js';

const KEY = 'touge.settings.v4';
// The roads there are (kept here so settings need not load the road code).
const ROADS = ['dragon', 'haruna', 'tsukuba', 'meihan', 'ebisu', 'tunitas-down', 'tunitas-up', 'us276-up', 'us276-down'];
// Roads only offered one way: an old save naming the other direction moves to the best one.
const BEST = { 'tunitas-up': 'tunitas-down', 'us276-up': 'us276-down' };

// Each camera's adjustments as it comes.
export const CAM_DEFAULTS = {
  chase: { fov: 60, tilt: 0, x: 0, closer: 0, pitch: 0 },
  locked: { fov: 60, tilt: 0, x: 0, closer: 0, pitch: 0 },
  cockpit: { fov: 88, tilt: 0, x: 0, closer: 0, pitch: 0 },
  bumper: { fov: 70, tilt: 0, x: 0, closer: 0, pitch: 0 },
  hood: { fov: 70, tilt: 0, x: 0, closer: 0, pitch: 0 },
  roof: { fov: 70, tilt: 0, x: 0, closer: 0, pitch: 0 },
};

const DEFAULTS = {
  mode: 'manual', // 'manual' | 'autoClutch' | 'auto'
  camera: 'chase', // 'chase' | 'locked' | 'roof' | 'hood' | 'cockpit' | 'bumper'
  sound: true,
  steering: 'buttons', // 'buttons' | 'slider'
  steerFeel: 1, // how aggressive the steering is: 0.6 gentle .. 1.7 very sharp
  handling: 'midnight', // 'midnight' | 'original' (see physics/handling.js)
  ghost: true, // race a see-through ghost of your best timed run
  shifter: 'drag', // 'drag' | 'tap'
  vhs: true,
  picture: 'sharp', // 'sharp' | 'retro'
  map: 'dragon', // which road (see TRACKS)
  time: 'night', // 'morning' | 'day' | 'sunset' | 'night'
  weather: 'clear', // 'clear' | 'rain' (rain works with any time of day)
  traffic: 'off', // 'off' | 'light' | 'heavy': other cars on the road, both ways
  stage: -1, // world map: which road to start on (-1 = the whole route)
  money: 'career', // 'career' (earn it) | 'unlimited'
  fov: 60, // (old: one field of view for every camera; now per camera in cams)
  driveMode: 'free', // 'free' (Free Roam) | 'touge' (races)
  driveMusic: 'song1', // music while driving: 'song1' | 'song2' | 'menu' | 'off'
  netName: '',
  netServer: '',
};

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    return {};
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable (private browsing); settings then last for this visit only.
  }
}

export function loadSettings() {
  // Older saves may name a road that is gone (Akina, Kaido Mountain): back to the Dragon's Tail.
  const s = { ...DEFAULTS, ...read(KEY), stage: -1 };
  if (!ROADS.includes(s.map)) s.map = 'dragon';
  s.map = BEST[s.map] ?? s.map;
  // Camera adjustments, one set per camera: field of view, tilt (deg, + looks up), centre (-100
  // left .. 100 right), closer (-100 further back .. 100 closer to the windscreen / car) and pitch
  // (deg: the chase cameras swing up over the car, + higher).
  const old = (s.fov ?? 60) - 60; // an older single FOV setting carries over
  const def = { chase: 60 + old, locked: 60 + old, cockpit: 88 + old, bumper: 70 + old, hood: 70 + old, roof: 70 + old };
  s.cams = s.cams || {};
  for (const m of Object.keys(CAM_DEFAULTS)) s.cams[m] = { ...CAM_DEFAULTS[m], fov: Math.max(40, Math.min(150, def[m])), ...(s.cams[m] || {}) };
  return s;
}

export function saveSettings(s) {
  write(KEY, s);
}

// Tuning and builds are kept per car. The first car to load claims any old shared save
// (see carSave), so another car never picks up the same setup.
function claim(kind) {
  const c = read('touge.legacyClaim');
  if (!c[kind]) write('touge.legacyClaim', { ...c, [kind]: BASE_CAR.id });
}

export function loadTuning() {
  const t = carSave('tuning');
  claim('tuning');
  // The short-lived "factory" wheels (from the downloaded E30 model, since removed) go back to BBS.
  // Rims no longer sold (and the short-lived factory ones) go back to the Style 5s.
  if (t && !(t.wheel in WHEELS)) t.wheel = 'bbs';
  // Cars already running a turbo from before internals existed keep it, on forged internals.
  if (t && t.turbo && t.turbo !== 'none' && t.turbo !== 'super' && t.internals !== 'forged') t.internals = 'forged';
  // One ride height for both ends becomes the same height front and rear.
  if (t && t.rideHeight && t.rideHeightFront == null && t.rideHeightRear == null) {
    t.rideHeightFront = t.rideHeight;
    t.rideHeightRear = t.rideHeight;
    t.rideHeight = 0;
  }
  // The Civic now comes on its own teardrop alloys: a Civic still on the Style 5s it started
  // with (before it had its own) gets them, once.
  if (t && BASE_CAR.id === 'civic' && !t.teardropFitted) {
    if (t.wheel === 'bbs') t.wheel = 'teardrop';
    t.teardropFitted = true;
  }
  // The 328i's stock wheels are Style 5s: one still on the M double-spokes it briefly came on
  // gets them, once.
  if (t && BASE_CAR.id === 'e36' && !t.style5Fitted) {
    if (t.wheel === 'mdouble') t.wheel = 'bbs';
    t.style5Fitted = true;
  }
  // Bucket seats (and their locked camera) are gone.
  if (t?.seats === 'bucket') t.seats = 'stock';
  const out = { ...TUNABLE_DEFAULTS, ...(BASE_CAR.tuneDefaults || {}), ...(t || {}) };
  // Cars with their own flared body (the E30 M3) take no bolt-on widebody.
  if (BASE_CAR.noWidebody && out.widebody !== 'gtr' && out.widebody !== 'bm') out.widebody = false;
  // The custom bumpers moved into the Front and Rear rows.
  if (out.frontBumper === 'custom') out.frontLip = 'custom';
  if (out.rearBumper === 'custom') out.diffuser = 'custom';
  if (BASE_CAR.id === 'e36') out.style5Fitted = true;
  delete out.frontBumper;
  delete out.rearBumper;
  // Style 5s and bottle caps are the E30s' own: any other car on them goes onto its own wheels.
  if (BASE_CAR.id !== 'e30' && BASE_CAR.id !== 'e30it' && BASE_CAR.id !== 'e30m3' && ((out.wheel === 'bbs' && BASE_CAR.id !== 'e36' && BASE_CAR.id !== 'e36it') || out.wheel === 'bottlecap')) out.wheel = BASE_CAR.tuneDefaults?.wheel || 'teardrop';
  // The track wing is for the E30s only.
  if (BASE_CAR.id !== 'e30' && BASE_CAR.id !== 'e30it' && BASE_CAR.id !== 'e30m3' && out.wing === 'gt') out.wing = 'none';
  // Custom kit parts only on the cars that have one (the E30's bumpers and skirts; the S13's
  // bumpers, skirts, hood and wing).
  const kit = BASE_CAR.id === 'e30' ? ['front', 'side', 'rear', 'late', 'euro', 'sport', 'mtech2', 'sportSide', 'chinLip'] : BASE_CAR.id === 'e30it' ? ['front', 'side', 'rear', 'late', 'euro', 'sportSide', 'chinLip', 'roof', 'lowSpoiler', 'roofRack'] : BASE_CAR.id === 'e30m3' ? ['dtm'] : BASE_CAR.id === 's13' ? ['front', 'side', 'rear', 'hood', 'wing'] : BASE_CAR.id === 'civic' ? ['front', 'side', 'rear', 'wing', 'mirrors', 'hood', 'fenders', 'track'] : BASE_CAR.id === 'rx7' ? ['front', 'side', 'rear', 'wing', 'track', 'roof', 'lights'] : BASE_CAR.id === 'f355' ? ['track', 'roof'] : BASE_CAR.id === 'nsx' ? ['front', 'side', 'rear', 'hood', 'wing'] : BASE_CAR.id === 'e36m3' ? ['splitter', 'wing', 'touring', 'gtr', 'bm'] : BASE_CAR.id === 'e36it' ? ['splitter', 'touring', 'gtr', 'bm'] : BASE_CAR.id === 'e36' ? ['touring'] : [];
  // (the NSX's street lip and skirts are its own)
  // The street lip, street skirts and ducktail are gone from every car.
  if (out.frontLip === 'street') out.frontLip = 'none';
  if (out.sideSkirts === 'street') out.sideSkirts = false;
  if (out.wing === 'ducktail') out.wing = 'none';
  // The time attack parts are gone from the shop (each car gets its own kit instead).
  if (out.frontLip === 'splitter') out.frontLip = 'none';
  if (out.sideSkirts === true) out.sideSkirts = false;
  if (out.diffuser === true) out.diffuser = false;
  if (out.wing === 'huge') out.wing = 'none';
  if (out.frontLip === 'custom' && !kit.includes('front')) out.frontLip = 'none';
  if (out.sideSkirts === 'custom' && !kit.includes('side')) out.sideSkirts = false;
  if (out.diffuser === 'custom' && !kit.includes('rear')) out.diffuser = false;
  if (out.hood === 'custom' && !kit.includes('hood')) out.hood = 'stock';
  if (out.wing === 'custom' && !kit.includes('wing')) out.wing = 'none';
  if (out.mirrors === 'custom' && !kit.includes('mirrors')) out.mirrors = 'stock';
  if (!kit.includes('gtr')) {
    for (const [k, none] of [['frontLip', 'none'], ['sideSkirts', false], ['diffuser', false], ['widebody', false], ['wing', 'none']]) if (out[k] === 'gtr') out[k] = none;
  }
  // The E30's late-model front bumper, Euro rear bumper and sport spoiler.
  if (out.diffuser === 'euro' && !kit.includes('euro')) out.diffuser = false;
  if (out.frontLip === 'euro' && !kit.includes('euro')) out.frontLip = 'none';
  if (out.wing === 'mtech2' && !kit.includes('mtech2')) out.wing = 'none';
  if (out.sideSkirts === 'sport' && !kit.includes('sportSide')) out.sideSkirts = false;
  // (the front lip only goes under the late-model or Euro bumper)
  if (!kit.includes('chinLip') || (out.frontLip !== 'late' && out.frontLip !== 'euro')) out.chinLip = false;
  if (out.frontLip === 'late' && !kit.includes('late')) out.frontLip = 'none';
  if (out.wing === 'sport' && !kit.includes('sport')) out.wing = 'none';
  // The BM Sports kit (the E36 M3's): bumpers, skirts and arches.
  if (!kit.includes('bm')) {
    for (const [k, none] of [['frontLip', 'none'], ['sideSkirts', false], ['diffuser', false], ['widebody', false]]) if (out[k] === 'bm') out[k] = none;
  }
  // The E30 M3's DTM bumper and wing.
  if (!kit.includes('dtm')) {
    if (out.frontLip === 'dtm') out.frontLip = 'none';
    if (out.wing === 'dtm') out.wing = 'none';
  }
  if (!kit.includes('touring')) {
    if (out.frontLip === 'touring') out.frontLip = 'none';
    if (out.wing === 'touring') out.wing = 'none';
  }
  if (!kit.includes('lowSpoiler')) out.lowSpoiler = false;
  if (!kit.includes('roofRack')) out.roofRack = false;
  if (BASE_CAR.id === 'e36it' || BASE_CAR.id === 'e30it') out.wing = 'none'; // (no boot lid to put one on)
  // The EF Civic's track kit (bumper, skirts, wing, racing mirrors) and over fenders.
  if (!kit.includes('track')) {
    if (out.frontLip === 'track' && !kit.includes('splitter')) out.frontLip = 'none';
    if (out.sideSkirts === 'track') out.sideSkirts = false;
    if (out.wing === 'track') out.wing = 'none';
    if (out.mirrors === 'racing') out.mirrors = 'stock';
  }
  if (out.widebody === 'custom' && !kit.includes('fenders')) out.widebody = false;
  // The RX-7's custom rear bumper, roof spoiler and sleepy lights.
  if (out.diffuser === 'track' && BASE_CAR.id !== 'rx7' && BASE_CAR.id !== 'f355') out.diffuser = false;
  if (!kit.includes('roof')) out.roofWing = 'none';
  if (!kit.includes('lights')) out.popups = 'stock';
  return out;
}

export function saveTuning(t) {
  claim('tuning');
  write(carKey('tuning'), t);
}

// Saved builds: three named slots per car, each a copy of the tuning-shop setup.
export function loadBuilds() {
  const b = carSave('builds') || {};
  claim('builds');
  const slots = Array.isArray(b.slots) ? b.slots : [];
  return [0, 1, 2].map((i) => (slots[i] && typeof slots[i] === 'object' ? slots[i] : null));
}

export function saveBuilds(slots) {
  claim('builds');
  write(carKey('builds'), { slots });
}
