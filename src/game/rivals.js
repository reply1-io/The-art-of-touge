// The tandem rival, at three levels. Each brings its own car and build (no engine swaps) and
// drives to match: Easy is a stock car driven briskly, Medium a sorted street car, Hard a
// car with everything done for the mountain, driven by a pro.
import { CARS, TUNABLE_DEFAULTS, TIRES, WHEELS, PAINTS } from '../config.js';

const stock = (car) => ({ ...TUNABLE_DEFAULTS, ...car.tuneDefaults, finalDrive: car.finalDrive, tire: 'stock' });

export const RIVALS = {
  easy: {
    name: 'Easy',
    blurb: 'A stock E30 or Civic, as it left the factory.',
    cars: ['e30', 'civic'],
    skill: 1.0, // grip its car control is worth (1 = what the tyres give anyone)
    plan: 0.62, // how hard it drives at that grip (corner and braking speeds it aims for)
    prize: 0.6, // share of the usual prize
    drift: false, // stock tyres and an open diff: it just drives it neatly
    build: (car) => stock(car),
    look: { paint: '#d9d9d4', wheel: 'bbs', wheelColor: 'silver', rim: 14, profile: 60, number: 7 },
  },
  medium: {
    name: 'Medium',
    blurb: 'A sorted street build: tyres, coilovers, brakes, LSD, a map and some weight out.',
    cars: ['e30', 'civic'],
    skill: 1.15,
    plan: 0.75,
    prize: 1,
    build: (car) => ({
      ...stock(car),
      tire: 'street',
      diff: 'lsd',
      intake: 'pod',
      ecu: 'tuned',
      revLimit: 750,
      exhaust: 'street',
      brakes: 'bbk',
      weight: 'light',
      coilovers: true,
      rideHeightFront: -25,
      rideHeightRear: -25,
      springFront: 42000,
      springRear: 38000,
      camberFront: 2,
      camberRear: 1.2,
      strutFront: true,
      clutch: 'sport',
    }),
    look: { paint: '#2a3f66', wheel: 'te37', wheelColor: 'bronze', rim: 15, profile: 55, number: 33 },
  },
  hard: {
    name: 'Hard',
    blurb: 'Everything done for the mountain except an engine swap, and a pro at the wheel.',
    cars: ['e30'],
    skill: 1.5,
    plan: 0.86,
    prize: 1.8,
    drift: false, // semi-slicks let go suddenly sideways: a pro on them grips
    build: (car) => ({
      ...stock(car),
      tire: 'semi',
      diff: 'lsd',
      lsdLock: 0.45,
      internals: 'forged',
      turbo: 'small',
      intake: 'pod',
      ecu: 'tuned',
      revLimit: 1750,
      exhaust: 'race',
      clutch: 'race',
      gearbox: 'close',
      finalDrive: 4.1,
      brakes: 'bbk',
      handbrake: 'hydro',
      weight: 'stripped',
      coilovers: true,
      rideHeightFront: -40,
      rideHeightRear: -40,
      springFront: 52000,
      springRear: 46000,
      antiRollFront: 18000,
      antiRollRear: 9000,
      camberFront: 3,
      camberRear: 1.8,
      strutFront: true,
      strutRear: true,
    }),
    look: { paint: '#16171b', wheel: 'te37', wheelColor: 'gold', rim: 15, profile: 50, number: 86 },
  },
};

// The rival's car spec, build and driving plan for a level.
// A street driver met on the mountain: one of the everyday cars, with exactly your performance
// upgrades (engine, gearbox, suspension, tyres, brakes), on random aftermarket wheels, never a
// body kit. tune: your setup.
const STREET_CARS = ['e30', 'civic', 's13', 'rx7'];
const STREET_WHEELS = ['watanabe', 'e88', 'rpf1', 'te37'];
const LOOKS_ONLY = ['roofWing', 'popups', 'roofColor', 'frontLip', 'sideSkirts', 'diffuser', 'wing', 'widebody', 'hood', 'mirrors', 'flareColor', 'frontColor', 'sideColor', 'rearColor', 'hoodColor', 'wingColor', 'mirrorColor', 'livery', 'stripes', 'twoTone', 'banner', 'numbers', 'towHook', 'hoodPins', 'paint', 'wheel', 'wheelColor', 'finalDrive', 'plateText', 'plateStyle'];
export function streetRival(tune) {
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const car = CARS[pick(STREET_CARS)];
  const mine = { ...tune };
  for (const k of LOOKS_ONLY) delete mine[k];
  // (grip: a local who drives this road every night: car control worth a good bit more grip than
  // the tyres alone give a newcomer, like the Hard rival)
  const setup = { ...TUNABLE_DEFAULTS, ...car.tuneDefaults, finalDrive: car.finalDrive, ...mine, frontLip: 'none', sideSkirts: false, diffuser: false, wing: 'none', widebody: false, hood: 'stock', mirrors: 'stock', roofWing: 'none', popups: 'stock', grip: 1.4 };
  const wheel = pick(STREET_WHEELS);
  const colors = Object.keys((WHEELS[wheel] || {}).colors || { silver: 1 });
  const look = { paint: pick(PAINTS)[1], wheel, wheelColor: pick(colors), number: 0, numbers: false, livery: [], stripes: 'none', twoTone: 'none', banner: 'none' };
  const mu = (TIRES[setup.tire]?.mu ?? 1.13) / TIRES.street.mu;
  return {
    car,
    setup,
    look,
    // Cruising: brisk, but well inside what the car can do. Pushing: everything it's got.
    cruiseGrip: mu * 0.7,
    gripScale: mu * 1.02,
    rival: { name: 'Street', prize: 0.8, look },
    drift: false, // (racing for real, it grips; see Race.challenge)
  };
}

// story: a story rival's own additions to the build, and the pace they drive at.
export function rivalFor(level, carId = null, story = null) {
  const r = RIVALS[level] || RIVALS.medium;
  const car = CARS[carId] || CARS[r.cars[Math.floor(Math.random() * r.cars.length)]];
  const setup = { ...r.build(car), ...(story?.build || {}), grip: r.skill };
  // The bot plans its corners for its tyres, at the level's pace (against the street-tyre plan
  // it was tuned on).
  const gripScale = ((TIRES[setup.tire]?.mu ?? 1.13) / TIRES.street.mu) * (story?.pace ?? r.plan);
  return { car, setup, gripScale, rival: r, drift: r.drift !== false };
}
