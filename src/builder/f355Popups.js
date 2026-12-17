// The F355's pop-up headlamps, taken out of its Car Builder body so the car can raise and lower
// them: each pod is three pieces (the pod, its sloping lid and the lamp in its front face),
// mirrored to the other side. The rest of the body stays as it was built.
import { MY_F355 } from './myF355.js';

const isPod = (p) =>
  p.mirror && (p.type === 'box' || p.type === 'wedge') && Math.abs(p.p[0] - 0.6625) < 0.01 && p.p[1] > 0.45 && p.p[1] < 0.65 && p.p[2] > 1.85 && p.p[2] < 2.05;

export const F355_POPUPS = MY_F355.parts.filter(isPod);
export const F355_BODY = { ...MY_F355, parts: MY_F355.parts.filter((p) => !isPod(p)) };
