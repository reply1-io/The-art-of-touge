// Handling setups the player can switch between (Settings -> Handling).
//   original - the game's own physics, untouched (handlingSetup returns null).
//   midnight - after the Midnight Racing: Tokyo touge / C1 setup. That game runs on Roblox's
//              A-Chassis, so its numbers are converted to real units here.
// Tyre compounds, weight, brakes and aero are the game's own in both.

export const HANDLINGS = { midnight: 'Midnight', original: 'Original' };

// A-Chassis 1.7's own conversions: stiffness / 447.18324 = kgf/mm, damping / 45.6 = thousand kg/s.
export const springFromMrt = (v) => (v / 447.18324) * 9806.65; // -> N/m
export const damperFromMrt = (v) => (v / 45.6) * 1000; // -> N s/m

const ROAD = { spring: 0.6, damper: 0.7 };

const MIDNIGHT = {
  // Players' recommended range is 5,500 to 7,800 and 400 to 900: front spring at the top, rear at
  // the bottom, with a stiff front bar (an even set spun the rear-drive cars far more than the
  // original does). Those numbers are for the smooth C1. On Mt. Haruna they skipped and jolted, so
  // ROAD takes the springs to 60% and the dampers to 70%.
  spring: [springFromMrt(7800) * ROAD.spring, springFromMrt(5500) * ROAD.spring], // front, rear, on a car of refMass
  damper: [damperFromMrt(450) * ROAD.damper, damperFromMrt(420) * ROAD.damper],
  bars: [4.5, 1], // times the car's anti-roll bars
  springMax: springFromMrt(10000) * ROAD.spring, // for coilovers set stiffer than standard
  refMass: 1230,
  lower: 0.014, // m: ride height -0.05 studs (0.28 m each)
  camber: [2.5, 2.2], // degrees negative, front more than rear (range 1 to 4)
  steerRate: 27 / 23, // a 23:1 rack for the standard 27:1
  lowTorque: 0.08, // extra pull low in the revs, gone by the power peak
  firstGear: 0.92, // a longer first gear to go with it
  // Slides you can catch. Past its peak a tyre keeps more of its grip and loses it more gently...
  slideGrip: 0.92, // share of peak grip left (at least)
  falloff: 0.5, // (at most)
  // ...the countersteer goes on fast, as a drifter lets the wheel spin through the hands...
  counterRate: 2.5, // times the usual steering speed
  // ...and the car's swing is damped once the tail is out (per second; not on the handbrake).
  swing: 4,
  spinFade: 0.4, // a spinning tyre pulls this much less, so the revs climb freely
};

export const handlingSetup = (id) => (id === 'midnight' ? MIDNIGHT : null);

// Spring, damper and preload for one wheel. stock: the rate this wheel has in the original
// handling (own coilover settings included), base: the standard rate. Coilovers set stiffer or
// softer than standard shift the Midnight spring by the same share. The preload keeps the car at the
// ride height it had, less `lower`, where springs this stiff would otherwise jack it up.
export function midnightSpring(h, front, mass, stock, base) {
  const e = front ? 0 : 1;
  const m = mass / h.refMass;
  const k = Math.min(h.spring[e] * (stock / base), h.springMax) * m;
  const load = (mass * 9.81) / 4;
  const settle = load / stock + h.lower;
  return { k, c: h.damper[e] * m, settle, pre: load - k * settle };
}

// Is this steering (+ = right) into the slide (slideAngle, radians)?
export const countering = (steer, slide) => Math.abs(slide) > 0.09 && steer * slide < 0;

// Torque multiplier at a share of the redline.
export function lowEnd(h, share) {
  const x = Math.min(1, Math.max(0, (share - 0.45) / 0.4));
  return 1 + h.lowTorque * (1 - x * x * (3 - 2 * x));
}
