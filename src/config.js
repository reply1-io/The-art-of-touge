import { loadDesigns } from './builder/customStore.js';
import { MY_M3 } from './builder/myM3.js';
import { MY_S13 } from './builder/myS13.js';
import { MY_RX7 } from './builder/myRx7.js';
import { F355_BODY } from './builder/f355Popups.js';
import { NSX_BODY } from './builder/nsxPopups.js';
import { MY_E36M3 } from './builder/myE36M3.js';
import { MY_E30 } from './builder/myE30.js';
import { MY_E36 } from './builder/myE36.js';
import { MY_E36_TOURING } from './builder/myE36Touring.js';
import { MY_CIVIC } from './builder/myCivic.js';
// BMW E30 325i (1988, M20B25 2.5 straight-six). Numbers follow the real car where known.
// Values in TUNABLE can be changed live from the dev tuning panel.

const E30 = {
  id: 'e30',
  // The E30 body you built in the Car Builder ("325i refresh").
  shape: MY_E30.id,
  design: MY_E30,
  name: '1987 BMW 325i',
  blurb: 'A classy, 2,700 lb, two-door, five-speed, rear-wheel-drive brick of a car. Its 2.5 L M20 six-cylinder makes 170 hp and 164 lb-ft of torque and revs to 6,500 rpm.',
  mass: 1230, // kg with driver and fuel (the six is heavier than the 318is four)
  springs: [23500, 20500], // N/m per wheel, front / rear: about 1.4 Hz: soft, it leans and pitches
  arbScale: [0.6, 0.15], // anti-roll bars against the base E30's, front / rear (a thin rear bar: the rear stays planted)
  // Body box used for the collider (half extents, metres): width, height, length.
  halfExtents: { x: 0.8, y: 0.32, z: 2.12 },
  // Centre of mass relative to the body origin (low, slightly forward).
  centerOfMass: { x: 0, y: -0.18, z: 0.07 }, // 53:47 with driver: a little nose-heavy with the long six
  // Principal moments of inertia (pitch about x, yaw about y, roll about z).
  inertia: { x: 1650, y: 2350, z: 470 }, // (yaw: a real E30's, about 2,350 kg m2: it rotates, but not like a spinning top)
  dragArea: 0.66, // Cd 0.38 x 1.74 m2
  rollingResistance: 0.013,

  wheelbase: 2.57,
  trackFront: 1.407,
  trackRear: 1.415,
  frontAxleZ: 1.28, // relative to the body origin
  rearAxleZ: -1.29,
  wheelMountY: -0.1, // suspension top, relative to the body origin
  wheelRadius: 0.305, // 195/65 R14 (325i: 14" BBS cross-spokes)
  wheelWidth: 0.195,
  wheelInertia: 1.0, // kg m2: wheel, tyre, hub and brake rotor
  suspensionRest: 0.3, // free length of the strut travel used by the raycast
  suspensionTravel: 0.18, // bump travel before the bump stop
  maxSteer: (36 * Math.PI) / 180,

  engine: {
    idleRpm: 945, // the idle control settles about 45 rpm below this, so it idles at 900
    idleMaxThrottle: 0.25, // most the idle control will open the throttle (it needs about 0.15 to hold idle)
    redline: 6500,
    limiterRpm: 6600,
    limiterResumeRpm: 6350,
    stallRpm: 430,
    inertia: 0.22, // kg m2: the six's longer crank and heavier flywheel
    // rpm -> N m at full throttle (M20B25: 170 hp at 5,800 rpm, 222 N m at 4,300 rpm)
    torqueCurve: [
      [0, 110],
      [800, 160],
      [1500, 182],
      [2500, 200],
      [3500, 214],
      [4300, 222],
      [5000, 218],
      [5800, 208],
      [6300, 196],
      [6600, 186],
      [7000, 165],
    ],
    frictionTorque: 22, // N m at zero rpm when off throttle
    frictionPerRpm: 0.008, // extra engine braking per rpm (closed-throttle pumping losses)
  },

  // Getrag 260 five-speed, 3.73 final drive (the 325i's limited-slip axle).
  gears: [3.83, 2.2, 1.4, 1.0, 0.81],
  reverse: 3.46,
  finalDrive: 3.73,
  drivelineEfficiency: 0.9,
  clutchTorque: 340, // N m capacity

  brakeTorqueFront: 1800, // N m per wheel at full pedal (vented front discs)
  brakeTorqueRear: 820,
  handbrakeTorque: 1900, // N m per rear wheel

  paint: 0xefeee6, // Alpine White
  engineName: 'M20B25',
  engineKg: 175, // the iron-block six, dressed
  sound: 'm20',
};

// Honda Civic SiR hatchback (EF9, 1989-91, Japan): B16A 1.6 DOHC VTEC, 160 PS at 7,600 rpm and
// 150 N m at 7,000, revving to 8,200; about 990 kg. Light, short and eager, with close gearing. (The real car drives its
// front wheels, like here.)
const CIVIC = {
  ...E30,
  id: 'civic',
  // The EF body you built in the Car Builder.
  shape: MY_CIVIC.id,
  design: MY_CIVIC,
  name: '1989 Honda Civic SiR',
  drive: 'fwd', // front-wheel drive
  // As it comes: an open front diff, and more of the braking up front (the nose carries the weight).
  tuneDefaults: { diff: 'open', brakeBias: 0.74, wheel: 'teardrop', rim: 14 },
  blurb: 'An overlooked, 2,200 lb, zippy hatchback: front-wheel drive with a five-speed manual, and a 1.6 L B16A DOHC VTEC four-cylinder under the hood that makes 158 hp and 111 lb-ft of torque and screams to 8,200 rpm.',
  mass: 1040, // the SiR (EF9): 990 kg, plus driver and fuel
  springs: [25000, 22000], // N/m per wheel, front / rear: about 1.5 / 1.6 Hz, a stiff rear bar so the FWD car rotates
  arbScale: [1.0, 1.4], // anti-roll bars against the base E30's, front / rear
  halfExtents: { x: 0.8, y: 0.3, z: 1.98 },
  centerOfMass: { x: 0, y: -0.18, z: 0.28 }, // about 61% on the front wheels: engine and gearbox over them
  inertia: { x: 1150, y: 1700, z: 380 },
  dragArea: 0.62, // Cd 0.35 x 1.77 m2
  wheelbase: 2.5,
  trackFront: 1.45,
  trackRear: 1.465,
  frontAxleZ: 1.25,
  rearAxleZ: -1.25,
  wheelRadius: 0.289, // 185/60 R14
  wheelWidth: 0.185,
  wheelInertia: 0.85,
  maxSteer: (37 * Math.PI) / 180,
  engine: {
    idleRpm: 795, // settles about 45 below: a 750 rpm idle
    idleMaxThrottle: 0.25,
    redline: 8000,
    limiterRpm: 8200,
    limiterResumeRpm: 7950,
    stallRpm: 450,
    inertia: 0.11, // a light little four: quick to rev
    // rpm -> N m at full throttle (B16A: 160 PS at 7,600, 150 N m at 7,000; VTEC's high cam
    // takes over at about 5,500)
    torqueCurve: [
      [0, 65],
      [800, 90],
      [1500, 104],
      [2500, 117],
      [3500, 125],
      [4500, 130],
      [5200, 131],
      [5500, 138],
      [6000, 145],
      [7000, 150],
      [7600, 148],
      [8000, 141],
      [8200, 136],
      [8600, 116],
    ],
    frictionTorque: 15,
    frictionPerRpm: 0.006,
  },
  gears: [3.23, 1.9, 1.36, 1.034, 0.787], // the SiR's closer box
  reverse: 3.153,
  finalDrive: 4.4,
  clutchTorque: 230,
  brakeTorqueFront: 1350,
  brakeTorqueRear: 520,
  handbrakeTorque: 1500,
  paint: 0xb3262b, // Rio Red
  engineName: 'B16A',
  engineKg: 125,
  sound: 'b16',
};

// Nissan Silvia K's (S13, 1991-93): SR20DET 2.0 turbo, 205 PS at 6,000 rpm and 275 N m at
// 4,000, 1,170 kg, rear-drive with a viscous LSD. Long, low and balanced: the drift car.
const S13 = {
  ...E30,
  id: 's13',
  // The body you built in the Car Builder.
  shape: MY_S13.id,
  design: MY_S13,
  name: '1991 Nissan S13',
  bodyLift: 0.06, // factory stance: a few fingers of gap over the tyres
  blurb: 'A 2,600 lb legend of touge and drift culture, with a 2.0 L SR20DET turbo four making 205 hp and 203 lb-ft of torque and a 7,000 rpm redline.',
  tuneDefaults: { diff: 'lsd', rim: 15, profile: 60, wheel: 'teardrop' }, // its own K's alloys
  mass: 1240, // with driver and fuel
  springs: [26500, 27000], // N/m per wheel, front / rear: about 1.5 / 1.6 Hz
  arbScale: [0.85, 0.85], // anti-roll bars against the base E30's, front / rear
  halfExtents: { x: 0.81, y: 0.3, z: 2.2 },
  centerOfMass: { x: 0, y: -0.2, z: 0.05 }, // close to 50:50
  inertia: { x: 1550, y: 2250, z: 430 },
  dragArea: 0.57, // Cd 0.33 x 1.73 m2
  wheelbase: 2.475,
  trackFront: 1.465,
  trackRear: 1.46,
  frontAxleZ: 1.22,
  rearAxleZ: -1.255,
  wheelRadius: 0.3, // 195/60 R15
  wheelWidth: 0.195,
  maxSteer: (37 * Math.PI) / 180,
  engine: {
    idleRpm: 845, // settles about 45 below: an 800 rpm idle
    idleMaxThrottle: 0.25,
    redline: 7000,
    limiterRpm: 7500,
    limiterResumeRpm: 7250,
    stallRpm: 450,
    inertia: 0.15,
    // rpm -> N m at full throttle, factory boost included: soft until the turbo spools around
    // 3,000, then a strong mid-range (275 N m at 4,000) that tapers past 6,000.
    torqueCurve: [
      [0, 100],
      [800, 135],
      [1500, 158],
      [2500, 200],
      [3000, 240],
      [3500, 265],
      [4000, 275],
      [5000, 270],
      [6000, 244],
      [6500, 228],
      [7000, 205],
      [7500, 178],
      [8000, 150],
    ],
    frictionTorque: 18,
    frictionPerRpm: 0.007,
  },
  gears: [3.321, 1.902, 1.308, 1.0, 0.759],
  reverse: 3.382,
  finalDrive: 4.083,
  clutchTorque: 330,
  brakeTorqueFront: 1700,
  brakeTorqueRear: 900,
  handbrakeTorque: 1900,
  paint: 0xb51a00, // red, as built
  engineName: 'SR20DET',
  engineKg: 155,
  sound: 'sr20',
};

// BMW M3 (E30, 1986-91): the homologation special. S14B23 2.3 four, 200 hp at 6,750 and 240 N m
// at 4,750, redline 7,250; box-flared wings, a raised boot lid and bench spoiler, LSD as standard;
// lighter than the 325i, with the weight spread more evenly.
const E30M3 = {
  ...E30,
  id: 'e30m3',
  // The body you built in the Car Builder.
  shape: MY_M3.id,
  design: MY_M3,
  name: 'E30 M3',
  noWidebody: true, // it has its own box flares
  blurb: 'Box flares, bench spoiler, twin tips. 2.3 S14 four, 200 hp, 7,250 rpm, LSD as standard: high-revving and balanced.',
  tuneDefaults: { diff: 'lsd', rim: 16, profile: 45, tireWidthFront: 10, tireWidthRear: 10 }, // 225/45 R16
  trackFront: 1.412,
  trackRear: 1.424,
  wheelRadius: 0.304,
  mass: 1260,
  springs: [30000, 31500], // N/m per wheel, front / rear: Evo-spec sport suspension, about 1.6 / 1.7 Hz
  arbScale: [1.0, 0.95], // anti-roll bars against the base E30's, front / rear
  centerOfMass: { x: 0, y: -0.19, z: 0.02 }, // 51:49: the light S14 four, battery in the boot
  inertia: { x: 1600, y: 2300, z: 470 },
  dragArea: 0.62, // Cd 0.33 x 1.88 m2
  engine: {
    idleRpm: 945,
    idleMaxThrottle: 0.25,
    redline: 7250,
    limiterRpm: 7350,
    limiterResumeRpm: 7120,
    stallRpm: 450,
    inertia: 0.16, // a light four with a light flywheel
    torqueCurve: [
      [0, 95],
      [800, 140],
      [1500, 168],
      [2500, 196],
      [3500, 218],
      [4750, 240],
      [5500, 236],
      [6000, 228],
      [6750, 211],
      [7250, 193],
      [7700, 170],
    ],
    frictionTorque: 20,
    frictionPerRpm: 0.0075,
  },
  gears: [3.83, 2.2, 1.4, 1.0, 0.81], // Getrag 265 dog-leg
  finalDrive: 4.1,
  clutchTorque: 330,
  brakeTorqueFront: 1950,
  brakeTorqueRear: 880,
  paint: 0xefeee6, // Alpine White, as built
  engineName: 'S14B23',
  engineKg: 150,
  sound: 's14',
};

// Mazda RX-7 (FC3S, 1989 GTU): 13B two-rotor, 160 hp at 7,000 rpm and 140 lb-ft at 4,000, a
// 7,500 rpm redline; front-mid engine behind the axle for near 50:50 balance, a light,
// quick-revving rotor pack and little engine braking.
const RX7 = {
  ...E30,
  id: 'rx7',
  // The FC body you built in the Car Builder.
  shape: MY_RX7.id,
  design: MY_RX7,
  name: '1989 Mazda RX-7',
  blurb: 'A 2,700 lb, pop-up-headlight FC with a 1.3 L 13B two-rotor making 160 hp and 140 lb-ft: smooth, light and happy to rev to 7,500 rpm, with the rotary brap.',
  tuneDefaults: { diff: 'lsd', rim: 15, profile: 60 },
  mass: 1300, // with driver and fuel
  springs: [25000, 28000], // N/m per wheel, front / rear: about 1.5 / 1.6 Hz
  arbScale: [1.05, 0.6], // anti-roll bars against the base E30's, front / rear (a softer rear bar for traction off the slower corners)
  halfExtents: { x: 0.83, y: 0.3, z: 2.14 },
  centerOfMass: { x: 0, y: -0.2, z: 0.15 }, // engine behind the front axle: 50.5:49.5 (Mazda's figure)
  inertia: { x: 1500, y: 2150, z: 440 },
  dragArea: 0.53, // Cd 0.31 x 1.7 m2
  wheelbase: 2.28,
  trackFront: 1.467,
  trackRear: 1.465,
  frontAxleZ: 1.28,
  rearAxleZ: -1.0,
  wheelRadius: 0.305, // 205/60 R15
  wheelWidth: 0.205,
  maxSteer: (36 * Math.PI) / 180,
  engine: {
    idleRpm: 790, // settles about 40 rpm lower: a 750 rpm idle
    idleMaxThrottle: 0.25,
    redline: 7500,
    limiterRpm: 7600,
    limiterResumeRpm: 7300,
    stallRpm: 450,
    inertia: 0.13, // rotors and a light flywheel: revs climb and fall quickly
    torqueCurve: [
      [0, 90],
      [800, 120],
      [1500, 140],
      [2500, 160],
      [3500, 182],
      [4000, 190],
      [5000, 188],
      [6000, 178],
      [7000, 163],
      [7500, 150],
      [8000, 125],
    ],
    frictionTorque: 14,
    frictionPerRpm: 0.005, // a rotary has little engine braking
  },
  gears: [3.475, 2.002, 1.366, 1.0, 0.711],
  reverse: 3.493,
  finalDrive: 4.1,
  clutchTorque: 300,
  brakeTorqueFront: 1750,
  brakeTorqueRear: 850,
  handbrakeTorque: 1850,
  paint: 0xe22400, // red, as built
  engineName: '13B',
  engineKg: 125,
  sound: 'rotary13b',
};

// Ferrari F355 Berlinetta (1995): F129B 3.5 L V8, five valves a cylinder, 375 hp at 8,250 rpm
// and 268 lb-ft at 6,000, an 8,500 rpm redline; mid-engined, six-speed gated manual.
const F355 = {
  ...E30,
  id: 'f355',
  // The F355 body you built in the Car Builder.
  shape: F355_BODY.id,
  design: F355_BODY, // (its pop-up headlamps are a part of their own: render/aero.js)
  name: '1995 Ferrari F355',
  blurb: 'A mid-engined, 3,200 lb Berlinetta with a 3.5 L F129B V8: five valves a cylinder, 375 hp at 8,250 rpm, a gated six-speed and an 8,500 rpm redline.',
  tuneDefaults: { diff: 'lsd', rim: 18, profile: 40, wheel: 'f355' }, // its own five-spokes
  mass: 1470, // with driver and fuel
  springs: [36000, 41000], // N/m per wheel, front / rear: about 1.8 Hz: firm, it stays flat
  arbScale: [1.3, 0.35], // (stiff at the front, soft at the back: the mid-engined car stays planted) // anti-roll bars against the base E30's, front / rear
  halfExtents: { x: 0.9, y: 0.3, z: 2.1 },
  centerOfMass: { x: 0, y: -0.22, z: -0.04 }, // engine behind you: 42:58
  inertia: { x: 1700, y: 2300, z: 480 },
  dragArea: 0.62, // Cd 0.33 x 1.88 m2
  wheelbase: 2.28,
  trackFront: 1.557,
  trackRear: 1.565,
  frontAxleZ: 1.28,
  rearAxleZ: -1.0,
  wheelRadius: 0.32, // 225/40 and 265/40 ZR18
  wheelWidth: 0.245,
  maxSteer: (34 * Math.PI) / 180,
  engine: {
    idleRpm: 950,
    idleMaxThrottle: 0.25,
    redline: 8500,
    limiterRpm: 8600,
    limiterResumeRpm: 8300,
    stallRpm: 500,
    inertia: 0.16, // a flat-plane V8 with titanium rods: quick to rev
    torqueCurve: [
      [0, 150],
      [1000, 210],
      [2000, 250],
      [3000, 285],
      [4000, 315],
      [5000, 340],
      [6000, 363],
      [7000, 355],
      [8250, 322],
      [8500, 305],
      [9000, 260],
    ],
    frictionTorque: 20,
    frictionPerRpm: 0.006,
  },
  gears: [3.077, 2.118, 1.522, 1.161, 0.928, 0.783],
  reverse: 2.67,
  finalDrive: 4.3,
  clutchTorque: 480,
  brakeTorqueFront: 2300,
  brakeTorqueRear: 1500,
  handbrakeTorque: 1900,
  paint: 0xffab01, // Giallo Modena, as built
  engineName: 'F129B',
  engineKg: 175,
  sound: 'f129',
};

// BMW 328i (E36 coupe, 1995): M52B28 2.8 L twin-cam straight-six, 190 hp at 5,300 rpm and 280 N m
// at 3,950, a 6,500 rpm redline; five-speed with a direct top gear and a long 2.93 final drive.
const E36 = {
  ...E30,
  id: 'e36',
  // The E36 body you built in the Car Builder.
  shape: MY_E36.id,
  design: MY_E36,
  name: '1995 BMW 328i',
  // One car in the shop, with its trims to pick from (each has its own parts and paint).
  family: '1995 BMW 3 Series',
  trim: '328i coupe',
  trimNote: '190 hp · 2.8 L six',
  blurb: 'A 3,100 lb E36 coupe with the 2.8 L M52 straight-six: 190 hp, 207 lb-ft of torque low in the revs, a 6,500 rpm redline and near 50:50 balance.',
  tuneDefaults: { diff: 'open', rim: 15, profile: 60, wheel: 'bbs' }, // Style 5s
  mass: 1470, // with driver and fuel
  springs: [28500, 30000], // N/m per wheel, front / rear: about 1.4 / 1.5 Hz
  arbScale: [1.0, 0.45], // anti-roll bars against the base E30's, front / rear
  halfExtents: { x: 0.85, y: 0.32, z: 2.1 },
  centerOfMass: { x: 0, y: -0.19, z: 0.09 }, // (set from the axles below: 50:50)
  inertia: { x: 1850, y: 2550, z: 520 },
  dragArea: 0.63, // Cd 0.32 x 1.96 m2
  wheelbase: 2.38,
  trackFront: 1.467,
  trackRear: 1.465,
  frontAxleZ: 1.28,
  rearAxleZ: -1.1,
  wheelRadius: 0.3135, // 205/60 R15
  wheelWidth: 0.205,
  maxSteer: (36 * Math.PI) / 180,
  engine: {
    idleRpm: 745, // settles about 45 below: a 700 rpm idle
    idleMaxThrottle: 0.25,
    redline: 6500,
    limiterRpm: 6600,
    limiterResumeRpm: 6350,
    stallRpm: 450,
    inertia: 0.18,
    torqueCurve: [
      [0, 140],
      [800, 185],
      [1500, 225],
      [2500, 256],
      [3500, 276],
      [3950, 280],
      [4500, 273],
      [5300, 255],
      [6000, 218],
      [6500, 190],
      [7000, 155],
    ],
    frictionTorque: 22,
    frictionPerRpm: 0.008,
  },
  gears: [4.21, 2.49, 1.66, 1.24, 1.0],
  reverse: 3.85,
  finalDrive: 2.93,
  clutchTorque: 360,
  brakeTorqueFront: 2050,
  brakeTorqueRear: 1050,
  handbrakeTorque: 1900,
  paint: 0x4e7a27, // green, as built
  engineName: 'M52B28',
  engineKg: 170,
  sound: 'm52',
};

// BMW 328i Touring (E36 wagon): the 328i's engine, gearbox and brakes under a longer roof. About
// 80 kg heavier, most of it at the back, with stiffer rear springs to carry it.
const E36IT = {
  ...E36,
  id: 'e36it',
  shape: MY_E36_TOURING.id,
  design: MY_E36_TOURING,
  name: '1995 BMW 328i Touring',
  trim: '328i Touring wagon',
  blurb: 'The wagon: the same 190 hp 2.8 L M52 straight-six as the 328i coupe, with a long roof and about 175 lb more, most of it over the rear wheels.',
  mass: 1550, // with driver and fuel
  springs: [28500, 33000],
  centerOfMass: { x: 0, y: -0.17, z: 0.05 }, // a little higher and further back than the coupe
  inertia: { x: 1980, y: 2720, z: 560 },
  dragArea: 0.66,
};

// BMW M3 (E36 coupe): the European/Japanese S50B30 3.0 L straight-six on six throttle
// bodies, 286 hp at 7,000 rpm and 320 N m at 3,600, a 7,200 rpm redline; 1,460 kg, a shorter 3.15 final drive, M suspension and brakes, LSD, 235/40 R17s.
const E36M3 = {
  ...E36,
  id: 'e36m3',
  shape: MY_E36M3.id,
  design: MY_E36M3,
  name: '1995 BMW M3',
  trim: 'M3 coupe',
  trimNote: '286 hp · 3.0 L six',
  noWidebody: true,
  blurb: 'The M version of the E36, with the 3.0 L S50B30 straight-six: 286 hp at 7,000 rpm, 236 lb-ft and a 7,200 rpm redline. Stiffer and lower-geared than the 328i, with bigger brakes and a limited-slip diff.',
  tuneDefaults: { diff: 'lsd', rim: 17, profile: 40, wheel: 'mdouble' },
  mass: 1535, // with driver and fuel
  springs: [36000, 38500], // N/m per wheel, front / rear: M suspension, about 1.6 / 1.7 Hz
  arbScale: [1.2, 0.55],
  dragArea: 0.62,
  wheelRadius: 0.31, // 235/40 R17
  wheelWidth: 0.235,
  engine: {
    idleRpm: 795, // settles about 45 below: a 750 rpm idle
    idleMaxThrottle: 0.25,
    redline: 7200,
    limiterRpm: 7300,
    limiterResumeRpm: 7050,
    stallRpm: 450,
    inertia: 0.17,
    torqueCurve: [
      [0, 150],
      [800, 200],
      [1500, 248],
      [2500, 290],
      [3600, 320],
      [4500, 317],
      [5500, 311],
      [6300, 303],
      [7000, 288],
      [7300, 268],
      [7800, 225],
    ],
    frictionTorque: 23,
    frictionPerRpm: 0.008,
  },
  finalDrive: 3.15,
  clutchTorque: 400,
  brakeTorqueFront: 2350,
  brakeTorqueRear: 1200,
  paint: 0xfecb3e, // yellow, as built
  engineName: 'S50B30',
  sound: 's50', // the S50's own sound, matched to a clip of a real E36 M3
};

// Honda NSX (NA1, 1990-91, Japanese spec, five-speed): C30A 3.0 L V6 with VTEC, 280 PS (276 hp) at
// 7,300 rpm and 294 N m at 5,400, an 8,000 rpm redline; mid-engined, aluminium, 1,350 kg. (Honda's
// own launch figures: honda.co.jp factbook, September 1990.)
const NSX = {
  ...E30,
  id: 'nsx',
  shape: NSX_BODY.id,
  design: NSX_BODY, // the body you built (its pop-up headlamps are a part of their own: render/aero.js)
  name: '1991 Honda NSX',
  blurb: 'An all-aluminium, mid-engined Honda with a 3.0 L C30A V6: 276 hp at 7,300 rpm, VTEC and an 8,000 rpm redline. Light and balanced.',
  tuneDefaults: { diff: 'lsd', rim: 16, profile: 50, wheel: 'nsx' }, // its own five-spokes
  mass: 1425, // with driver and fuel
  springs: [32000, 38000], // N/m per wheel, front / rear: about 1.7 Hz: firm but supple
  arbScale: [1.2, 0.4],
  halfExtents: { x: 0.8, y: 0.3, z: 1.95 },
  centerOfMass: { x: 0, y: -0.22, z: -0.04 }, // engine behind you: 42:58
  inertia: { x: 1550, y: 2050, z: 440 },
  dragArea: 0.57, // Cd 0.32 x 1.78 m2
  wheelbase: 2.28,
  trackFront: 1.35,
  trackRear: 1.37,
  frontAxleZ: 1.28,
  rearAxleZ: -1.0,
  wheelRadius: 0.311, // 16s
  wheelWidth: 0.215,
  maxSteer: (34 * Math.PI) / 180,
  engine: {
    idleRpm: 845, // settles about 45 below: an 800 rpm idle
    idleMaxThrottle: 0.25,
    redline: 8000,
    limiterRpm: 8100,
    limiterResumeRpm: 7850,
    stallRpm: 480,
    inertia: 0.14, // titanium rods: quick to rev
    // rpm -> N m at full throttle (294 at 5,400, 280 PS at 7,300; the high cam comes in at 5,800)
    torqueCurve: [
      [0, 140],
      [800, 185],
      [1500, 225],
      [2500, 252],
      [3500, 270],
      [4500, 284],
      [5400, 294],
      [6200, 288],
      [7000, 276],
      [7300, 269],
      [8000, 238],
      [8500, 195],
    ],
    frictionTorque: 21,
    frictionPerRpm: 0.007,
  },
  gears: [3.071, 1.952, 1.4, 1.033, 0.771],
  reverse: 3.186,
  finalDrive: 4.062,
  clutchTorque: 420,
  brakeTorqueFront: 2300,
  brakeTorqueRear: 1300,
  paint: 0xb80f18, // red, as built
  engineName: 'C30A',
  sound: 'c30a',
};

export const CARS = { e30: E30, e30m3: E30M3, civic: CIVIC, e36: E36, e36it: E36IT, e36m3: E36M3, s13: S13, rx7: RX7, nsx: NSX, f355: F355 };

// Wheels you moved in the Car Builder: the car drives on them where you put them.
function movedWheels(spec, w) {
  if (!w) return spec;
  const fz = w.fz ?? spec.frontAxleZ;
  const rz = w.rz ?? spec.rearAxleZ;
  return Object.assign(spec, { frontAxleZ: fz, rearAxleZ: rz, wheelbase: fz - rz, trackFront: w.ft ?? spec.trackFront, trackRear: w.rt ?? spec.trackRear });
}
// (builds on the E30 start from the game's own E30 body, so they keep its wheels)
const E30_STOCK_AXLES = { frontAxleZ: E30.frontAxleZ, rearAxleZ: E30.rearAxleZ, wheelbase: E30.wheelbase, trackFront: E30.trackFront, trackRear: E30.trackRear, design: undefined };
for (const c of Object.values(CARS)) movedWheels(c, c.design?.wheels);

// Cars you made in the Car Builder (kept in this browser): each drives like the car it is built on.
for (const d of loadDesigns()) {
  const base = d.base === 'e30' || !CARS[d.base] ? { ...E30, ...E30_STOCK_AXLES } : CARS[d.base];
  if (CARS[d.id]) continue;
  CARS[d.id] = { ...base, id: d.id, shape: d.id, name: d.name || 'My car', blurb: `Your build · drives like the ${base.name}`, custom: true, family: null, trim: null };
  movedWheels(CARS[d.id], d.wheels);
  if (d.paint) CARS[d.id].paint = parseInt(d.paint.slice(1), 16);
}

// ---------- Engine swaps (tuning shop, Engine tab) ----------
// Each: what it is, the car it comes from, its specs for the shop card, and (when it can be fitted)
// the engine model the physics runs. `ready: false` swaps are listed but not fittable yet.
// kg: the engine's dressed weight, so the car gets lighter or heavier than with its own engine.
export const ENGINE_SWAPS = {
  '1jz': {
    ready: true,
    name: '1JZ-GTE VVT-i',
    code: '1JZ',
    donor: 'Toyota Chaser / Mark II (JZX100)',
    layout: 'Inline-6, DOHC 24v',
    displacement: '2.5 L',
    aspiration: 'Single turbo',
    hp: 276,
    hpRpm: 6200,
    nm: 378,
    nmRpm: 2400,
    redline: 7000,
    kg: 200,
    blurb: 'The bulletproof Toyota six. Huge mid-range torque and loves more boost.',
    sound: 'jz1', // smooth, deep and tonal with the 4.5th-order ring; factory turbo with a soft poof
    engine: {
      idleRpm: 745, // the idle control settles about 45 rpm below this: a 700 rpm idle
      idleMaxThrottle: 0.25,
      redline: 7000,
      limiterRpm: 7100,
      limiterResumeRpm: 6850,
      stallRpm: 450,
      inertia: 0.2,
      // rpm -> N m at full throttle, factory boost included (276 hp at 6,200, 378 N m from 2,400)
      torqueCurve: [
        [0, 160],
        [800, 210],
        [1500, 290],
        [2400, 378],
        [3500, 378],
        [4500, 372],
        [5500, 345],
        [6200, 317],
        [6800, 285],
        [7000, 272],
        [7500, 230],
      ],
      frictionTorque: 22,
      frictionPerRpm: 0.008,
    },
  },
  '4age': {
    ready: false,
    name: '4A-GE',
    code: '4A-GE',
    donor: 'Toyota AE86 Sprinter Trueno / Corolla Levin',
    layout: 'Inline-4, DOHC 16v',
    displacement: '1.6 L',
    aspiration: 'Naturally aspirated',
    hp: 128,
    hpRpm: 6600,
    nm: 149,
    nmRpm: 5200,
    redline: 7600,
    kg: 115,
    blurb: 'The Hachi-Roku\'s twin-cam four. Not much torque, but it loves to rev and weighs next to nothing.',
  },
  s50: {
    ready: true,
    name: 'S50B32',
    code: 'S50B32',
    donor: 'BMW E36 M3 Evolution',
    layout: 'Inline-6, DOHC 24v, double VANOS, individual throttle bodies',
    displacement: '3.2 L',
    aspiration: 'Naturally aspirated',
    hp: 317,
    hpRpm: 7400,
    nm: 350,
    nmRpm: 3250,
    redline: 7600,
    kg: 200,
    blurb: 'The E36 M3 Evo\'s race six: a throttle body per cylinder, torque everywhere and a hard metallic howl to 7,600.',
    sound: 's50', // the M20's voice made a race six, matched to a clip of a real E36 M3
    engine: {
      idleRpm: 895, // settles about 45 below: an 850 rpm idle
      idleMaxThrottle: 0.25,
      redline: 7600,
      limiterRpm: 7650,
      limiterResumeRpm: 7400,
      stallRpm: 450,
      inertia: 0.17,
      // rpm -> N m at full throttle (S50B32: 321 PS at 7,400, 350 N m at 3,250)
      torqueCurve: [
        [0, 150],
        [800, 220],
        [1500, 280],
        [2500, 330],
        [3250, 350],
        [4500, 345],
        [5500, 335],
        [6500, 318],
        [7400, 305],
        [7650, 290],
        [8000, 250],
      ],
      frictionTorque: 24,
      frictionPerRpm: 0.009,
    },
  },
  s54: {
    ready: true,
    name: 'S54B32',
    code: 'S54B32',
    donor: 'BMW E46 M3',
    layout: 'Inline-6, DOHC 24v, double VANOS, individual throttle bodies',
    displacement: '3.2 L',
    aspiration: 'Naturally aspirated',
    hp: 333,
    hpRpm: 7900,
    nm: 365,
    nmRpm: 4900,
    redline: 8000,
    kg: 215,
    blurb: 'The E46 M3\'s six: a throttle body per cylinder and an 8,000 rpm redline. Hard, metallic and raspy, and it screams to the top.',
    sound: 's54', // matched to clips of a real S54: uneven and raspy, revving to 8,000
    engine: {
      idleRpm: 895, // settles about 45 below: an 850 rpm idle
      idleMaxThrottle: 0.25,
      redline: 8000,
      limiterRpm: 8050,
      limiterResumeRpm: 7800,
      stallRpm: 450,
      inertia: 0.11, // a light, very quick-revving crank (lighter than the S50's)
      // rpm -> N m at full throttle (S54B32: 343 PS at 7,900, 365 N m at 4,900)
      torqueCurve: [
        [0, 150],
        [800, 215],
        [1500, 270],
        [2500, 315],
        [3500, 340],
        [4900, 365],
        [6000, 355],
        [7000, 335],
        [7900, 302],
        [8050, 290],
        [8500, 240],
      ],
      frictionTorque: 25,
      frictionPerRpm: 0.009,
    },
  },
  k20: {
    ready: true,
    name: 'K20A',
    code: 'K20',
    donor: 'Honda Integra Type R (DC5) / Civic Type R (EP3)',
    layout: 'Inline-4, DOHC i-VTEC',
    displacement: '2.0 L',
    aspiration: 'Naturally aspirated',
    hp: 217,
    hpRpm: 8000,
    nm: 206,
    nmRpm: 7000,
    redline: 8400,
    kg: 140,
    blurb: 'The Type R four. Light and quiet low down, then VTEC hits at 5,800 and it screams to 8,600.',
    sound: 'k20',
    engine: {
      idleRpm: 845, // settles about 45 below: an 800 rpm idle
      idleMaxThrottle: 0.25,
      redline: 8400,
      limiterRpm: 8600,
      limiterResumeRpm: 8350,
      stallRpm: 450,
      inertia: 0.13, // light crank and flywheel: it spins up fast
      // rpm -> N m at full throttle (JDM K20A: 220 PS at 8,000, 206 N m at 7,000; the high cam
      // takes over at 5,800)
      torqueCurve: [
        [0, 95],
        [800, 130],
        [1500, 148],
        [2500, 163],
        [3500, 173],
        [4500, 178],
        [5500, 179],
        [5800, 186],
        [6500, 199],
        [7000, 206],
        [7600, 202],
        [8000, 194],
        [8400, 182],
        [8600, 174],
        [9000, 150],
      ],
      frictionTorque: 18,
      frictionPerRpm: 0.007,
    },
  },
  s14: {
    ready: true,
    name: 'S14B23',
    code: 'S14B23',
    donor: 'BMW M3 (E30)',
    layout: 'Inline-4, DOHC 16v',
    displacement: '2.3 L',
    aspiration: 'Naturally aspirated',
    hp: 195,
    hpRpm: 6750,
    nm: 240,
    nmRpm: 4750,
    redline: 7250,
    kg: 145,
    blurb: 'The E30 M3\'s own four: half an M1 six on a short stroke. A hard, raspy bark that loves the top end.',
    sound: 's14', // the M20's voice made a four: 1-3-4-2 through a 4-2-1 header
    engine: {
      idleRpm: 945, // settles about 45 below: a 900 rpm idle
      idleMaxThrottle: 0.25,
      redline: 7250,
      limiterRpm: 7300,
      limiterResumeRpm: 7050,
      stallRpm: 450,
      inertia: 0.15, // a light, short-stroke four: quicker to rev than the six
      // rpm -> N m at full throttle (S14B23 without a catalyst: 195 hp at 6,750, 240 N m at 4,750)
      torqueCurve: [
        [0, 100],
        [800, 150],
        [1500, 175],
        [2500, 200],
        [3500, 220],
        [4000, 230],
        [4750, 240],
        [5500, 233],
        [6000, 224],
        [6750, 206],
        [7250, 190],
        [7500, 178],
        [8000, 150],
      ],
      frictionTorque: 20,
      frictionPerRpm: 0.008,
    },
  },
  f129: {
    ready: true,
    name: 'Tipo F129',
    code: 'F129B',
    donor: 'Ferrari F355',
    layout: 'V8, DOHC 40v, flat-plane crank',
    displacement: '3.5 L',
    aspiration: 'Naturally aspirated',
    hp: 375,
    hpRpm: 8250,
    nm: 363,
    nmRpm: 6000,
    redline: 8500,
    kg: 170,
    blurb: 'The F355\'s five-valve flat-plane V8. Thin at the bottom, then it wails all the way to 8,500.',
    sound: 'f129', // flat-plane: each bank fires like a four, a pipe per bank: the Ferrari scream
    engine: {
      idleRpm: 1045, // settles about 45 below: a 1,000 rpm idle
      idleMaxThrottle: 0.25,
      redline: 8500,
      limiterRpm: 8600,
      limiterResumeRpm: 8350,
      stallRpm: 500,
      inertia: 0.14, // a light flat-plane crank: it spins up fast
      // rpm -> N m at full throttle (F355 Berlinetta: 380 PS at 8,250, 363 N m at 6,000)
      torqueCurve: [
        [0, 140],
        [1000, 200],
        [2000, 250],
        [3000, 290],
        [4000, 320],
        [5000, 345],
        [6000, 363],
        [7000, 355],
        [7500, 345],
        [8250, 323],
        [8600, 305],
        [9000, 270],
      ],
      frictionTorque: 24,
      frictionPerRpm: 0.009,
    },
  },
  m50: {
    ready: false,
    name: 'M50B25',
    code: 'M50',
    donor: 'BMW E36 325i',
    layout: 'Inline-6, DOHC 24v',
    displacement: '2.5 L',
    aspiration: 'Naturally aspirated',
    hp: 189,
    hpRpm: 5900,
    nm: 245,
    nmRpm: 4700,
    redline: 6500,
    kg: 180,
    blurb: 'The classic E30 swap: a twin-cam BMW six that bolts in where the M20 sat.',
  },
  sr20: {
    ready: false,
    name: 'SR20DET',
    code: 'SR20',
    donor: 'Nissan Silvia S13 / 180SX',
    layout: 'Inline-4, DOHC 16v',
    displacement: '2.0 L',
    aspiration: 'Single turbo',
    hp: 202,
    hpRpm: 6000,
    nm: 274,
    nmRpm: 4000,
    redline: 7500,
    kg: 155,
    blurb: 'The drift-scene staple. Light, punchy and endlessly tunable.',
  },
};

// Read straight from storage: the car and engine are fixed for the session (changing either
// reloads the game).
function stored(key) {
  try {
    return typeof localStorage === 'undefined' ? null : JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
// The car you drive, picked in the tuning shop, as it left the factory.
export const BASE_CAR = CARS[stored('touge.settings.v4')?.car] || E30;

// Each car keeps its own tuning and builds. Saves from before that (one setup shared by every car)
// go to whichever car is loaded first, and the other cars start from stock.
const LEGACY = { tuning: 'touge.tuning.v3', builds: 'touge.builds.v1' };
export function carKey(kind, id = BASE_CAR.id) {
  return `touge.${kind}.v4.${id}`;
}
// The saved data of `kind` for this car, falling back to the old shared save if this car may claim it.
export function carSave(kind, id = BASE_CAR.id) {
  const own = stored(carKey(kind, id));
  if (own) return own;
  const claim = stored('touge.legacyClaim') || {};
  if (claim[kind] && claim[kind] !== id) return null;
  return stored(LEGACY[kind]);
}
// ...and with any engine swap fitted.
function withSwap(car, id) {
  const sw = ENGINE_SWAPS[id];
  if (!sw?.ready || !sw.engine || sw.code === car.engineName) return car;
  return { ...car, engine: { ...sw.engine }, mass: car.mass + sw.kg - car.engineKg, engineName: sw.code, sound: sw.sound, swap: id };
}
export const CAR = withSwap(BASE_CAR, carSave('tuning')?.engine);

// Tyre compounds (tuning shop).
//   mu         peak friction on dry asphalt
//   peakAngle  slip angle (rad) where grip peaks: wider = more progressive, easier to hold angle
//   peakSlip   wheelspin / lock-up slip ratio where grip peaks
//   slide      share of peak grip left once fully sliding
//   falloff    how quickly grip drops past the peak (higher = more sudden)
//   gravel / grass  grip multipliers off the asphalt; grassNoise makes grass grip jump around
export const TIRES = {
  drift: {
    name: 'Drift',
    blurb: 'Hard compound. Breaks loose easily and holds big, steady angles. The most controllable slide.',
    mu: 0.84, peakAngle: 0.21, peakSlip: 0.17, slide: 0.94, falloff: 0.22, gravel: 0.8, grass: 0.65, grassNoise: 0.05,
  },
  stock: {
    name: 'Stock',
    blurb: 'Everyday 195/65 tyre. Modest grip that fades like a real road tyre when you push too hard.',
    mu: 0.8, peakAngle: 0.13, peakSlip: 0.12, slide: 0.72, falloff: 0.8, gravel: 0.75, grass: 0.6, grassNoise: 0.08,
  },
  street: {
    name: 'Street',
    blurb: 'Sticky performance road tyre. Ideal for touge: grippy, but you can still build slip angle.',
    mu: 0.98, peakAngle: 0.15, peakSlip: 0.14, slide: 0.86, falloff: 0.45, gravel: 0.72, grass: 0.55, grassNoise: 0.1,
  },
  semi: {
    name: 'Semi-slick',
    blurb: 'Near-race rubber. Huge grip that almost never lets go on asphalt, but nervous and unpredictable on grass.',
    mu: 1.24, peakAngle: 0.13, peakSlip: 0.11, slide: 0.88, falloff: 0.6, gravel: 0.58, grass: 0.32, grassNoise: 0.45,
  },
  race: {
    name: 'Race slick',
    blurb: 'GT3-style slick: enormous grip (about 1.7 g in a corner), peaks at a small slip angle and drops off past it. Useless on grass.',
    mu: 1.55, peakAngle: 0.12, peakSlip: 0.12, slide: 0.88, falloff: 0.65, gravel: 0.5, grass: 0.28, grassNoise: 0.5,
  },
};

export const DIFFS = {
  open: { name: 'Open', blurb: 'Power goes to the wheel with least grip: the inside rear spins up out of tight corners.' },
  lsd: { name: 'LSD', blurb: 'Clutch-type limited slip (the 325i had one). Keeps both rears driving; predictable slides.' },
  welded: { name: 'Welded', blurb: 'Both rears locked together. Snaps into slides and holds them; scrubs and hops in tight turns.' },
};
// The same choice on a front-wheel-drive car (no welded front: it would barely steer).
export const DIFFS_FWD = {
  open: { name: 'Open', blurb: 'As it came: the inside front spins up out of tight corners and the nose pushes wide on the gas.' },
  lsd: { name: 'Helical LSD', blurb: 'A Quaife-style front diff: both fronts pull, so it claws out of hairpins and holds a tighter line on the throttle. Tugs the wheel a little.' },
};

// Live-tunable values (tuning shop and dev panel). Defaults chosen for a planted but slidable street car.
export const TUNABLE_DEFAULTS = {
  internals: 'stock', // 'forged' is needed before a turbo can be fitted
  ecu: 'stock', // 'tuned' unlocks the settings below
  revLimit: 0, // rpm added to the rev limiter (tuned ECU, up to REV_LIMIT_MAX)
  popAmount: 4, // pops after each lift-off (tuned ECU; 0 = none)
  popSpeed: 5, // 1 slow burble .. 10 machine-gun
  limiterSpeed: 5, // tuned ECU: how fast the rev limiter bounces, 1 slow .. 10 fast (5 = stock)
  flames: false, // flames with the pops (tuned ECU)
  tire: 'street',
  diff: 'lsd',
  rideHeight: 0, // (old: one ride height for both ends; now added to each end's own)
  rideHeightFront: 0, // mm from stock at the front (negative = lowered), coilovers only
  rideHeightRear: 0, // ...and at the rear
  tireWidthFront: 0, // mm wider (or narrower) than the rim's usual tyre, front axle
  tireWidthRear: 0, // ...rear axle
  brakeBias: 0.68, // share of braking on the front axle
  grip: 1.0, // overall grip multiplier (dev panel)
  springFront: 32000, // N/m per wheel
  springRear: 30000,
  damping: 0.32, // damping ratio (0 = bouncy, 1 = critical)
  antiRollFront: 14000, // N/m
  antiRollRear: 7000,
  torque: 1.0, // engine torque multiplier
  steering: 1.0, // steering sensitivity multiplier
  steerSpeedFalloff: 0.55, // fraction of lock removed at high speed
  lsdLock: 0.3, // limited-slip locking ratio (E30 factory LSD is about 25%)
  // Aero and bolt-ons (Exterior tab).
  frontLip: 'none', // 'none' | 'splitter'
  sideSkirts: false,
  diffuser: false,
  wing: 'none', // 'none' | 'ducktail' | 'gt' | 'huge'
  towHook: 'none', // 'none' | 'front' | 'both'
  chinLip: false, // the E30's front lip (under its late-model or Euro bumper)
  towColor: '#38d13a',
  flareColor: '', // widebody fenders: '' = same as the body
  // Body kit pieces' own colours ('' = same as the body).
  frontColor: '',
  sideColor: '',
  rearColor: '',
  hoodColor: '',
  wingColor: '',
  mirrorColor: '',
  hoodPins: false,
  hood: 'stock', // 'stock' | 'custom' (the S13's custom kit)
  mirrors: 'stock',
  roofWing: 'none', // 'none' | 'custom' (the RX-7's roof spoiler)
  popups: 'stock', // 'stock' | 'sleepy' (the RX-7's half-raised pop-up headlights)
  roofColor: '', // 'stock' | 'custom' (the Civic's custom kit)
  widebody: false,
  lsdPreload: 40, // N m
  wheel: 'bbs', // rim style (looks only)
  wheelColor: 'silver', // rim colour (see wheelColorOf: falls back to the wheel's own colour)
  rim: 14, // rim diameter, inches
  profile: 65, // tyre sidewall height as % of width
  camberFront: 1.0, // degrees of negative camber
  camberRear: 0.5,
  strutFront: false, // strut tower braces
  strutRear: false,
  exhaust: 'stock',
  stretch: false,
  seats: 'stock',
  offsetFront: 0, // mm the wheel sits out from stock (+ pokes out, - tucks in)
  offsetRear: 0,
  plateStyle: 'okinawa', // the only plate: a photo of a real Okinawa plate
  plateText: 'AE 318',
  intake: 'stock',
  bore: 'stock', // 'big': one litre bigger
  cams: 'stock', // 'street' | 'track'
  turbo: 'none', // 'small' | 'big' | 'super' (supercharger)
  bov: 'flutter', // on a lift with a turbo: 'flutter' (back through the turbo) | 'bov' (blow-off valve)
  engine: 'stock', // engine swap (ENGINE_SWAPS), or the car's own engine
  clutch: 'stock',
  gearbox: 'stock',
  finalDrive: CAR.finalDrive,
  coilovers: false,
  bump: 0.3, // coilover damping ratios (compression / extension)
  rebound: 0.36,
  brakes: 'stock',
  handbrake: 'stock',
  angleKit: 'stock',
  weight: 'stock',
  paint: '#' + CAR.paint.toString(16).padStart(6, '0'), // the car's factory colour
  headlights: 'white',
  taillights: 'red',
  numbers: false,
  number: 18,
  numberW: 0.4, // metres
  numberH: 0.3,
};

// ---------- Performance parts (tuning shop). Each option has a name and a one-line blurb. ----------
export const INTAKES = {
  stock: { name: 'Stock airbox', blurb: 'Quiet factory airbox and paper filter.' },
  pod: { name: 'Pod filter', blurb: 'Open cone filter. A few extra Nm up top and an audible gulp of air.' },
  itb: { name: 'ITBs', blurb: 'Individual throttle bodies in a carbon airbox: +20 Nm and +15 hp, razor response, and a deep, hollow trumpet howl that takes over on the throttle. Louder and angrier with a race exhaust.' },
};
// Engines that come with a throttle body per cylinder: theirs are swapped for race ones.
const STOCK_ITBS = ['s14', 's50', 'f129'];
export const intakesFor = (car = CAR) =>
  STOCK_ITBS.includes(car.sound)
    ? {
        ...INTAKES,
        stock: { name: 'Stock ITBs', blurb: 'The factory throttle bodies, one per cylinder, under their standard airbox.' },
        itb: { name: 'Race ITBs', blurb: 'Bigger race throttle bodies with open trumpets in place of the factory ones: +20 Nm and +15 hp, razor response, and the full trumpet howl on the throttle. Louder and angrier with a race exhaust.' },
      }
    : INTAKES;

// ---- Bore: a big-bore build, one litre bigger ----
// Litres of the engine that's fitted (its own, or the swap's).
const LITRES = { m20: 2.5, s14: 2.3, b16: 1.6, m52: 2.8, s50: 3.0, sr20: 2.0, rotary13b: 1.3, f129: 3.5, c30a: 3.0 };
export const litresOf = (car = CAR) => parseFloat(ENGINE_SWAPS[car.swap]?.displacement) || LITRES[car.sound] || 2.5;
export const boresFor = (car = CAR) => {
  const l = litresOf(car);
  return {
    stock: { name: `Stock ${l.toFixed(1)} L`, blurb: 'The size it left the factory.' },
    big: { name: `Big bore ${(l + 1).toFixed(1)} L`, blurb: `${car.sound === 'rotary13b' ? 'Wider rotors and housings' : 'Bored out with a longer stroke'}: +1.0 litre. A lot more torque everywhere, a bit less of it at the top where the head runs out of breath, and a deeper note.` },
  };
};
// ---- Cams ----
export const CAMS = {
  stock: { name: 'Stock cams', blurb: 'Mild factory cams: a smooth idle and torque from low down.' },
  street: { name: 'Street cams', blurb: 'More lift and duration: about +8% power up top for a little torque lost low down. A choppy, lopey idle and a touch louder.' },
  track: { name: 'Track cams', blurb: 'Race duration: about +16% power up top, and soft below half the rev range. It idles high, hunting and thumping like it wants to stall.' },
};

// What bore and cams do to the torque, as a multiplier at an rpm (null when both are stock).
function breathing(t, car) {
  const r = car.engine.redline || 6500;
  const grow = t.bore === 'big' ? 1 / litresOf(car) : 0; // (+1 litre over what it had)
  const low = t.cams === 'track' ? 0.14 : t.cams === 'street' ? 0.04 : 0;
  const top = t.cams === 'track' ? 0.16 : t.cams === 'street' ? 0.08 : 0;
  if (!grow && !top) return null;
  return (rpm) => {
    const x = rpm / r;
    // The extra size fills well low down; at the top the same ports and valves have to feed it.
    const bore = 1 + grow * (0.95 - 0.35 * smooth01(0.45, 1, x));
    const cam = 1 - low * (1 - smooth01(0.28, 0.58, x)) + top * smooth01(0.55, 0.92, x);
    return bore * cam;
  };
}
// How the sound changes: a bigger engine plays lower; cams make the idle lope.
export function engineVoice(t, car = CAR) {
  return {
    cams: CAMS[t.cams] ? t.cams : 'stock',
    pitch: t.bore === 'big' ? (1 + 1 / litresOf(car)) ** -0.22 : 1,
  };
}

// Engine internals. The stock bottom end can't take boost: forged internals come before a turbo.
// ECU: a tuned map unlocks a higher rev limit and lift-off pops you set yourself.
export const ECUS = {
  stock: { name: 'Stock ECU', blurb: 'The factory map. Rev limit as it left the factory, the odd pop on lift-off.' },
  tuned: { name: 'Tuned ECU', blurb: 'A custom map: raise the rev limiter up to 1,750 rpm, and set the pops and bangs on lift-off, flames too.' },
};
export const REV_LIMIT_MAX = 1750; // most the tuned ECU can raise the limiter by (rpm)
// How much a tuned ECU raises the rev limit (0 on the stock map).
// How far the revs drop before a tuned ECU lets the engine fire again off the limiter (rpm):
// a small gap bounces quickly (a buzz), a big one slowly (a lazy bwap-bwap). null = stock.
export const LIMITER_GAPS = [700, 520, 400, 310, 250, 190, 140, 100, 70, 45];
export function limiterGap(t) {
  if (t?.ecu !== 'tuned') return null;
  const k = Math.max(1, Math.min(10, Math.round(t.limiterSpeed ?? 5)));
  return LIMITER_GAPS[k - 1];
}
export function revExtra(t) {
  return t?.ecu === 'tuned' ? Math.max(0, Math.min(REV_LIMIT_MAX, t.revLimit || 0)) : 0;
}

export const INTERNALS = {
  stock: { name: 'Stock internals', blurb: 'Cast pistons and factory rods. Fine as it comes, but boost would break it.' },
  forged: { name: 'Forged internals', blurb: 'Forged pistons, H-beam rods, lower compression and head studs. Built to take boost: you need these before you can fit a turbo.' },
};
export const TURBOS = {
  none: { name: 'None', blurb: 'Naturally aspirated. Smooth, linear and predictable.' },
  small: { name: 'Small turbo', blurb: 'T25-size. Spools early, about +45% torque, gentle lag. A high whistle on boost and flutter when you lift.' },
  big: { name: 'Big turbo', blurb: 'T3-size. Nothing below 4,000 rpm, then it doubles the torque. Laggy, savage, loud: a deep whistle and slow flutter on lift-off.' },
  super: { name: 'Supercharger', blurb: 'Belt-driven, so it pushes from just off idle with no lag: about +35% torque all the way round, building with the revs. A mechanical whine that climbs with the engine. Mild enough for stock internals.' },
};
export const CLUTCHES = {
  stock: { name: 'Stock', blurb: 'Smooth and forgiving. Can slip if you add a lot of power.' },
  sport: { name: 'Sport', blurb: 'Stronger, with a shorter bite point. Easier clutch kicks.' },
  race: { name: 'Race paddle', blurb: 'Grabs hard and holds anything. Pulling away without stalling takes care.' },
};
export const GEARBOXES = {
  stock: { name: 'Stock', blurb: 'Getrag 260: 3.83 / 2.20 / 1.40 / 1.00 / 0.81.' },
  close: { name: 'Close-ratio', blurb: 'Gears packed together: 3.35 / 2.17 / 1.58 / 1.24 / 1.00. Stays in the power band through the bends.' },
  sequential: { name: 'Sequential', blurb: 'Dog-engaged sequential, clutch deleted: bang through the gears with no clutch, a split-second ignition cut on each shift. Motorsport ratios: 3.60 / 2.35 / 1.66 / 1.24 / 0.98, a clear drop on every shift.' },
};

export const FINAL_DRIVES = [3.46, 3.64, 3.73, 3.91, 4.1, 4.27, 4.45];
export const BRAKES = {
  stock: { name: 'Stock', blurb: 'Fine for the road. Fades if you lean on them run after run.' },
  bbk: { name: 'Big brake kit', blurb: '4-pot calipers and bigger discs: about 30% more bite and far less fade.' },
};
export const HANDBRAKES = {
  stock: { name: 'Stock', blurb: 'Cable handbrake. Good enough to tuck the tail in.' },
  hydro: { name: 'Hydraulic', blurb: 'Hydro handbrake: locks the rears instantly and hard. Made for drift entries.' },
};
export const ANGLE_KITS = {
  stock: { name: 'Stock', blurb: '36° of steering lock.' },
  kit: { name: 'Angle kit', blurb: 'Modified knuckles: 48° of lock to hold bigger angles.' },
  full: { name: 'Full lock', blurb: '58° of lock. Huge angle, twitchy at speed.' },
};
export const WEIGHTS = {
  stock: { name: 'Stock', blurb: '1,230 kg with you and a tank of fuel.', kg: 0 },
  light: { name: 'Light', blurb: 'Rear seats, spare wheel and sound deadening out: -55 kg.', kg: -55 },
  stripped: { name: 'Stripped', blurb: 'Bare shell, bucket seats, carbon bonnet: -120 kg.', kg: -120 },
};
export const PAINTS = [
  ['Alpine White', '#efeee6'],
  ['Henna Red', '#9e1b1e'],
  ['Diamond Black', '#16171b'],
  ['Lachssilber', '#a9adb1'],
  ['Brilliantrot', '#c8241d'],
  ['Zinnoberrot', '#d9411e'],
  ['Royal Blue', '#1d3a8a'],
  ['Laguna Green', '#2f6b4f'],
  ['Dakar Yellow', '#e6b72b'],
];
// Licence plates, Japanese style. Text colours follow the real plates.
// The licence plate: one style, a photo of a real Okinawa plate (dark green on white).
export const PLATES = {
  okinawa: { name: 'Okinawa (JDM)', bg: '#f0f0ea', ink: '#16422a', image: 'textures/plate_okinawa.png' },
};

// Up to 7 letters, numbers, spaces and dashes, upper case.
export function cleanPlate(text) {
  return String(text ?? '').toUpperCase().replace(/[^A-Z0-9 \-]/g, '').slice(0, 7);
}

export const SEATS = {
  stock: { name: 'Road seats', blurb: 'Comfy cloth seats. Your head moves with every corner and brake.' },
};

export const HEADLIGHTS = { white: ['White', 0xfff2d8], yellow: ['Yellow', 0xffc94a], blue: ['Cool blue', 0xcfe2ff] };
export const TAILLIGHTS = { red: ['Red', 0xd0141c], smoked: ['Smoked', 0x4a0a10], clear: ['Clear', 0xcfc6c6] };

const smooth01 = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Steady full-throttle boost (0..1) at an rpm: a turbo spools up; a supercharger is geared to the
// crank, so it's already pushing at idle and climbs in a straight line with the revs.
export function boostAt(tb, rpm) {
  const k = Math.min(1, Math.max(0, (rpm - tb.spool) / tb.range));
  return tb.belt ? 0.45 + 0.55 * k : k * k * (3 - 2 * k);
}

// Everything the physics takes from the performance parts.
export function partsSetup(t) {
  const turbo = t.turbo === 'small' ? { gain: 0.45, spool: 2700, range: 1500, lag: 0.35 } : t.turbo === 'big' ? { gain: 1.0, spool: 3900, range: 1600, lag: 0.85 } : t.turbo === 'super' ? { gain: 0.35, belt: true, spool: 0, range: (CAR.engine.redline || 6500) * 0.8, lag: 0.06 } : null;
  // Intake: extra torque (N m) added at an rpm. ITBs: +20 N m through the mid-range, tapering to
  // about +17 at the top, which is about +15 hp at the peak.
  const intake = t.intake === 'itb' ? (rpm) => 20 * smooth01(1500, 3200, rpm) - 3 * smooth01(5000, 6500, rpm) : t.intake === 'pod' ? (rpm) => 6 * smooth01(3500, 6800, rpm) : null;
  const clutch = CLUTCHES[t.clutch] ? t.clutch : 'stock';
  const massDelta = (WEIGHTS[t.weight] || WEIGHTS.stock).kg;
  return {
    mass: CAR.mass + massDelta,
    maxSteer: ((t.angleKit === 'full' ? 58 : t.angleKit === 'kit' ? 48 : 36) * Math.PI) / 180,
    brakeScale: t.brakes === 'bbk' ? 1.3 : 1,
    brakeCapacity: t.brakes === 'bbk' ? 1.8 : 1,
    handbrakeTorque: t.handbrake === 'hydro' ? 3600 : CAR.handbrakeTorque,
    // (a car that came with a stronger clutch keeps it, and its upgrades start from there)
    clutchTorque: { stock: Math.max(340, CAR.clutchTorque), sport: Math.max(440, CAR.clutchTorque * 1.25), race: Math.max(600, CAR.clutchTorque * 1.6) }[clutch],
    // Pedal travel over which the clutch bites (fraction pressed): narrower = grabbier.
    bite: { stock: [0.25, 0.8], sport: [0.33, 0.72], race: [0.44, 0.6] }[clutch],
    gears: t.gearbox === 'close' ? [3.35, 2.17, 1.58, 1.24, 1.0] : t.gearbox === 'sequential' ? [3.6, 2.35, 1.66, 1.24, 0.98] : CAR.gears,
    sequential: t.gearbox === 'sequential',
    finalDrive: FINAL_DRIVES.includes(t.finalDrive) ? t.finalDrive : CAR.finalDrive,
    turbo,
    intake,
    breath: breathing(t, CAR), // bore and cams: rpm -> torque multiplier
    idleExtra: t.cams === 'track' ? 180 : t.cams === 'street' ? 60 : 0, // cams need a higher idle
    revExtra: revExtra(t),
    limiterGap: limiterGap(t),
  };
}

// Exhausts (tuning shop). Sound and looks only.
export const EXHAUSTS = {
  stock: { name: 'Stock', blurb: 'Factory silencer. Smooth, quiet, the odd pop when you lift off.', tip: 0.034 },
  street: { name: 'Street', blurb: 'Free-flowing back box. Deeper tone, crackles and pops on shifts and lift-off.', tip: 0.046 },
  race: { name: 'Race', blurb: 'Straight-through race pipe. Same deep bark, plus little flames off the limiter, on shifts and lift-off.', tip: 0.054 },
};

// Wheels (tuning shop). Looks only: size, sidewall and camber are separate settings.
export const WHEELS = {
  bbs: { name: 'Style 5 Basket Weave', blurb: 'The factory BBS-made cross-spoke: a silver basket weave round a roundel cap.', face: '#c7c9cf', lip: '#d8dadf', dish: '#26272b', spokes: 'mesh', image: 'wheels/style5.png', colors: { silver: 'wheels/style5_silver.png', gold: 'wheels/style5_gold.png', bronze: 'wheels/style5_bronze.png', black: 'wheels/style5_black.png' } },
  bottlecap: { name: 'Factory Bottle Caps', blurb: 'The E30\'s standard 14-inch alloys: a flat silver face with a ring of slots and a metal centre cap.', face: '#c3c5ca', lip: '#c3c5ca', dish: '#2a2b2f', spokes: 'bottlecap', image: 'wheels/bottlecap.png', colors: { silver: 'wheels/bottlecap.png' } },
  watanabe: { name: 'Watanabe 8-Spoke', blurb: 'Eight slender spokes in gunmetal with a red centre cap. Old-school Japanese street racing.', face: '#6f716c', lip: '#7a7c78', dish: '#1a1b1c', spokes: 'watanabe', image: 'wheels/watanabe.png', colors: { gunmetal: 'wheels/watanabe_gunmetal.png', silver: 'wheels/watanabe_silver.png', gold: 'wheels/watanabe_gold.png', bronze: 'wheels/watanabe_bronze.png' } },
  teardrop: { name: 'Honda teardrop', blurb: 'The EF Civic Si\'s own 14-inch alloys: eight teardrop holes round a flat silver face.', face: '#c9cbce', lip: '#c9cbce', dish: '#1a1b1c', spokes: 'six', image: 'wheels/teardrop.png', colors: { silver: 'wheels/teardrop.png' } },
  e88: { name: 'BBS E88', blurb: 'Two-piece forged mesh: twenty Y spokes in a deep, polished stepped lip. The motorsport classic.', face: '#c9cbce', lip: '#e2e4e8', dish: '#1a1b1c', spokes: 'mesh', image: 'wheels/e88_silver.png', colors: { silver: 'wheels/e88_silver.png', gold: 'wheels/e88_gold.png', bronze: 'wheels/e88_bronze.png', black: 'wheels/e88_black.png' } },
  rpf1: { name: 'Enkei RPF1', blurb: 'Six pairs of twin spokes in silver. Light, cheap, and on every time-attack car.', face: '#c9cbce', lip: '#c9cbce', dish: '#1a1b1c', spokes: 'six', image: 'wheels/rpf1.png', colors: { silver: 'wheels/rpf1_silver.png', gunmetal: 'wheels/rpf1_gunmetal.png', gold: 'wheels/rpf1_gold.png', bronze: 'wheels/rpf1_bronze.png' } },
  f355: { name: 'F355 five-spoke', blurb: "The F355's own 18-inch five-spoke alloys: wide, curving spokes round a flat centre. Silver from the factory, or white or black.", face: '#c9cbce', lip: '#c9cbce', dish: '#1a1b1c', spokes: 'te37', image: 'wheels/f355.png', colors: { silver: 'wheels/f355_silver.png', white: 'wheels/f355_white.png', black: 'wheels/f355_black.png' } },
  nsx: { name: 'NSX five-spoke', blurb: "The NSX's own forged five-spoke alloys: broad, flat silver spokes round a plain cap.", face: '#c9cbce', lip: '#c9cbce', dish: '#1a1b1c', spokes: 'te37', image: 'wheels/nsx_silver.png', colors: { silver: 'wheels/nsx_silver.png' } },
  mdouble: { name: 'M double-spoke', blurb: "The E36 M3's own Motorsport alloys: ten slim twin spokes round a wide flat centre with a roundel cap.", face: '#b9bbc0', lip: '#c9cbce', dish: '#1a1b1c', spokes: 'mesh', image: 'wheels/mdouble_silver.png', colors: { silver: 'wheels/mdouble_silver.png' } },
  mds2: { name: 'M double-spoke II', blurb: "Five split spokes from a wide, dished Motorsport centre: the later E36 M3 wheel.", face: '#c9cbce', lip: '#c9cbce', dish: '#1a1b1c', spokes: 'te37', image: 'wheels/mds2_silver.png', colors: { silver: 'wheels/mds2_silver.png' } },
  mstar: { name: 'Throwing Stars', blurb: "Five hooked blades that look like they are spinning when parked, in a polished lip.", face: '#c9cbce', lip: '#c9cbce', dish: '#1a1b1c', spokes: 'te37', image: 'wheels/mstar_silver.png', colors: { silver: 'wheels/mstar_silver.png' } },
  touring: { name: 'Super Touring BBS', blurb: "The E36 Super Touring car's white centre-lock BBS mesh, with a deep lip.", face: '#eceef0', lip: '#eceef0', dish: '#1a1b1c', spokes: 'mesh', image: 'wheels/touring_white.png', colors: { white: 'wheels/touring_white.png' } },
  mcontour: { name: 'M Contour', blurb: "Five broad, smooth spokes with rounded windows between them.", face: '#c9cbce', lip: '#c9cbce', dish: '#1a1b1c', spokes: 'te37', image: 'wheels/mcontour_silver.png', colors: { silver: 'wheels/mcontour_silver.png' } },
  te37: { name: 'TE37', blurb: 'Six wide, flat forged spokes in bronze. Light, stiff, legendary.', face: '#8d7a55', lip: '#8d7a55', dish: '#1e160d', spokes: 'te37', image: 'wheels/te37.png', colors: { bronze: 'wheels/te37_bronze.png', gold: 'wheels/te37_gold.png', gunmetal: 'wheels/te37_gunmetal.png', silver: 'wheels/te37_silver.png' } },
};

// Wheels only the E30s get (their factory rims), and wheels with another name on some cars:
// on the S13 the eight-hole alloys are its own factory Silvia K's wheels.
const E30_ONLY_WHEELS = ['bbs', 'bottlecap']; // (and the 328i comes on Style 5s)
const E36_ONLY_WHEELS = ['mdouble', 'mds2', 'mstar', 'mcontour', 'touring'];
const F355_ONLY_WHEELS = ['f355']; // (its factory rims)
const WHEEL_NAMES = {
  s13: { teardrop: { name: "Silvia K's alloys", blurb: "The S13 Silvia K's own 15-inch alloys: eight teardrop holes round a flat silver face." } },
};
export const isE36 = (carId) => carId === 'e36' || carId === 'e36it' || carId === 'e36m3';
export const isE30 = (carId) => carId === 'e30' || carId === 'e30m3';
// The wheels a car can fit, with the names they go by on it.
export function wheelsFor(carId) {
  const out = {};
  for (const [id, w] of Object.entries(WHEELS)) {
    if (E30_ONLY_WHEELS.includes(id) && !isE30(carId) && !(id === 'bbs' && isE36(carId) && carId !== 'e36m3')) continue;
    if (E36_ONLY_WHEELS.includes(id) && !isE36(carId)) continue;
    if (F355_ONLY_WHEELS.includes(id) && carId !== 'f355') continue;
    if (id === 'nsx' && carId !== 'nsx') continue; // (its factory rims)
    out[id] = { ...w, ...(WHEEL_NAMES[carId]?.[id] || {}) };
  }
  return out;
}
// A wheel's name on a car.
export const wheelName = (carId, id) => (wheelsFor(carId)[id] || WHEELS[id] || WHEELS.bbs).name;

// Rim colours. Each wheel comes in its own set (WHEELS[id].colors: colour -> picture); the first
// listed is how it comes from the factory.
export const WHEEL_COLORS = {
  silver: ['Silver', '#c9ccd1'],
  white: ['White', '#eceef0'],
  gunmetal: ['Gunmetal', '#5c5f63'],
  black: ['Black', '#2c2d31'],
  gold: ['Gold', '#d4a843'],
  bronze: ['Bronze', '#8c6a3c'],
};
// The colour a wheel is actually wearing: the chosen one if that wheel comes in it, else its own.
export function wheelColorOf(wheelId, color) {
  const cols = Object.keys(WHEELS[wheelId]?.colors || {});
  return cols.includes(color) ? color : cols[0];
}

// Wheel and tyre sizes: tyre width grows with the rim, as you would fit on the real car.
export const RIM_SIZES = [14, 15, 16, 17, 18, 19, 20];
const TYRE_WIDTH = { 14: 195, 15: 205, 16: 215, 17: 225, 18: 235, 19: 245, 20: 255 };
export const RIM_WIDTH_IN = { 14: 6.5, 15: 7, 16: 7.5, 17: 8, 18: 8.5, 19: 9, 20: 9.5 };

// Anti-roll (sway) bar options, as front / rear bar rates in N/m.
export const SWAY_FRONT = { soft: 7000, stock: 14000, sport: 22000, race: 32000 };
export const SWAY_REAR = { off: 0, stock: 7000, sport: 14000, race: 22000 };

// Lateral grip multiplier from negative camber: more cornering grip up to about 3 degrees, then
// the tyre starts to ride on its inner edge.
function camberLateral(deg) {
  return deg <= 3 ? 1 + 0.04 * deg : 1.12 - 0.06 * (deg - 3);
}

// Everything the physics needs from the wheel, tyre and chassis setup.
// Ride height at each end, in metres from stock (coilovers only; -0.2 to +0.05).
export function rideHeights(t) {
  if (!t?.coilovers) return { front: 0, rear: 0 };
  const lim = (v) => clamp(v / 1000, -0.2, 0.05);
  return { front: lim((t.rideHeightFront || 0) + (t.rideHeight || 0)), rear: lim((t.rideHeightRear || 0) + (t.rideHeight || 0)) };
}

export function wheelSetup(t) {
  const rim = RIM_SIZES.includes(t.rim) ? t.rim : 14;
  // Stretched tyres (stance): a tyre two sizes narrower than the rim, pulled over it so the
  // sidewalls angle in. Not made in semi-slick.
  const stretched = !!t.stretch && t.tire !== 'semi' && t.tire !== 'race';
  const rimWidth = TYRE_WIDTH[rim];
  const width = stretched ? rimWidth - 30 : rimWidth;
  const profile = clamp(t.profile ?? 65, 30, 75);
  const sidewall = (width / 1000) * (profile / 100);
  const radius = rim * 0.0127 + sidewall;
  // Low, stiff sidewalls build grip sooner (smaller relaxation length and peak slip angle); tall
  // ones are softer and more forgiving. Wider tyres grip a little more.
  const p = profile / 65;
  const brace = (on) => (on ? 1 : 0);
  const cf = clamp(t.camberFront ?? 1, 0, 6);
  const cr = clamp(t.camberRear ?? 0.5, 0, 6);
  // Each axle's tyre width: the rim's usual size, made wider or narrower in the shop. A wider
  // tyre puts more rubber on the road: more grip at that end (and a narrower one, less).
  const widthFront = clamp(width + (t.tireWidthFront || 0), 155, 295);
  const widthRear = clamp(width + (t.tireWidthRear || 0), 155, 295);
  const gripOf = (w) => (1 + ((w - 195) / 195) * 0.35) * (stretched ? 0.93 : 1);
  return {
    rim,
    width,
    widthFront,
    widthRear,
    gripFront: gripOf(widthFront),
    gripRear: gripOf(widthRear),
    rimWidth,
    stretched,
    profile,
    radius,
    rimRadius: rim * 0.0127,
    inertia: CAR.wheelInertia * (radius / CAR.wheelRadius) ** 2 * (1 + (rim - 14) * 0.07),
    // A stretched sidewall is tight: instant response, but a smaller, edgier contact patch.
    relaxation: 0.45 * (0.45 + 0.55 * p) * (stretched ? 0.75 : 1),
    peakScale: (0.8 + 0.2 * p) * (stretched ? 0.85 : 1),
    gripScale: (1 + ((width - 195) / 195) * 0.25) * (stretched ? 0.93 : 1),
    // Strut braces stop the towers flexing: a touch more grip and a sharper turn-in on that axle.
    latFront: camberLateral(cf) * (1 + 0.02 * brace(t.strutFront)),
    latRear: (camberLateral(cr) / camberLateral(0.5)) * (1 + 0.02 * brace(t.strutRear)),
    lonFront: 1 - 0.035 * Math.max(0, cf - 1),
    lonRear: 1 - 0.035 * Math.max(0, cr - 1),
    // Offset: how far each wheel sits out from stock, widening (or narrowing) the track.
    pokeFront: clamp(t.offsetFront ?? 0, -20, 85) / 1000,
    pokeRear: clamp(t.offsetRear ?? 0, -20, 85) / 1000,
    relaxFront: t.strutFront ? 0.85 : 1,
    relaxRear: t.strutRear ? 0.85 : 1,
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export const TUNABLE_RANGES = {
  grip: [0.6, 1.5, 0.01],
  springFront: [15000, 70000, 500],
  springRear: [15000, 70000, 500],
  damping: [0.1, 0.9, 0.01],
  antiRollFront: [0, 40000, 500],
  antiRollRear: [0, 40000, 500],
  torque: [0.5, 2.0, 0.05],
  steering: [0.5, 1.6, 0.05],
  steerSpeedFalloff: [0, 0.85, 0.01],
  lsdLock: [0, 0.9, 0.01],
  lsdPreload: [0, 200, 5],
};
