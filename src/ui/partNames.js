// What each part is called on the shopping list: [what kind of part, which one].
import { TIRES, DIFFS, DIFFS_FWD, WHEELS, wheelName, EXHAUSTS, GEARBOXES, INTAKES, CAMS, TURBOS, BRAKES, HANDBRAKES, ANGLE_KITS, INTERNALS, ECUS, CAR } from '../config.js';

const TABLES = { tire: TIRES, exhaust: EXHAUSTS, gearbox: GEARBOXES, intake: INTAKES, cams: CAMS, turbo: TURBOS, brakes: BRAKES, handbrake: HANDBRAKES, angleKit: ANGLE_KITS, internals: INTERNALS, ecu: ECUS };
const KINDS = {
  tire: 'Tyres', frontLip: 'Front bumper', sideSkirts: 'Side skirts', diffuser: 'Rear bumper', roofWing: 'Roof', roofRack: 'Roof', lowSpoiler: 'Tailgate', popups: 'Headlights', wing: 'Wing', hood: 'Hood',
  mirrors: 'Mirrors', towHook: 'Tow hook', chinLip: 'Front lip', hoodPins: 'Bonnet pins', widebody: 'Widebody', diff: 'Differential', wheel: 'Rims', rim: 'Rim size', stretch: 'Tyre fit',
  exhaust: 'Exhaust', intake: 'Intake', internals: 'Internals', ecu: 'ECU', turbo: 'Turbo & supercharger', bore: 'Bore', cams: 'Cams', bov: 'Lift-off', clutch: 'Clutch',
  gearbox: 'Gearbox', finalDrive: 'Final drive', coilovers: 'Suspension', antiRollFront: 'Front sway bar', antiRollRear: 'Rear sway bar', strutFront: 'Front strut brace',
  strutRear: 'Rear strut brace', brakes: 'Brakes', handbrake: 'Handbrake', angleKit: 'Steering angle', weight: 'Weight', seats: 'Seats', numbers: 'Number boards', engine: 'Engine',
};
const WORDS = {
  street: 'Street', custom: 'Custom', track: 'Track', touring: 'Super Touring', gtr: 'M3 GTR', bm: 'BM Sports', splitter: 'Splitter', ducktail: 'Ducktail', late: 'Late-model', euro: 'Euro', mtech2: 'M Tech 2 wing', gt: 'Track wing', huge: 'Big wing',
  dtm: 'DTM', racing: 'Racing', sleepy: 'Sleepy', front: 'Front', both: 'Front and rear', true: 'Fitted', bov: 'Blow-off valve', flutter: 'Flutter', big: 'Big bore', sport: 'Sport', race: 'Race',
  light: 'Lightened', stripped: 'Stripped', bucket: 'Bucket seats',
};
// The shop's own wording for a chip, if you tapped one ("M3 GTR bumper +150 lb"), reads best.
export function partName(key, value, seen) {
  const v = String(value);
  let name = seen;
  if (key === 'wheel') name = v in WHEELS ? wheelName(CAR.id, v) : v;
  else if (key === 'rim') name = `${v}" rims`;
  else if (key === 'diff') name = (CAR.drive === 'fwd' ? DIFFS_FWD : DIFFS)[v]?.name || DIFFS[v]?.name;
  else if (key === 'coilovers') name = 'Coilovers';
  else if (TABLES[key]?.[v]) name = TABLES[key][v].name;
  return [KINDS[key] || key, name || WORDS[v] || v];
}
