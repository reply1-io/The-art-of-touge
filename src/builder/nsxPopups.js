// The NSX's pop-up headlamps, taken out of its Car Builder body so the car can raise and lower them:
// each pod is three pieces (the pod, the lamp in its front and the lid), mirrored to the other side.
// Their back ends run deep under the bonnet; those are trimmed off here (nobody can see them), so
// that a pod folded down lies in the bonnet and doesn't come out through it further back.
import { MY_NSX } from './myNSX.js';

const isPod = (p) => p.mirror && p.type === 'box' && Math.abs(p.p[0] - 0.562) < 0.001 && p.r[0] === -6;
const TRIM = 0.33; // metres off the back
const trim = (p) => {
  const a = (p.r[0] * Math.PI) / 180;
  return { ...p, s: [p.s[0], p.s[1], p.s[2] - TRIM], p: [p.p[0], p.p[1] - (Math.sin(a) * TRIM) / 2, p.p[2] + (Math.cos(a) * TRIM) / 2] };
};
export const NSX_POPUPS = MY_NSX.parts.filter(isPod).map(trim);
export const NSX_BODY = { ...MY_NSX, parts: MY_NSX.parts.filter((p) => !isPod(p)) };
