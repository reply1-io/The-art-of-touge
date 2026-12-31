// The sport kit for the low-poly E30, modelled by Brennon in this builder: the only kit made for it.
// plain: just paint and shine, none of the pictures drawn on the car (see paintLayer.js).
// (as he built them, each pair of overlapping halves made one piece)
const part = (name, tag, more) => ({ name, tag, r: [0, 0, 0], mat: 'paint', d: 1, plain: true, ...more });
export const E30_LOW_KIT = {
  lip: [part('Front lip', 'lip', { type: 'box', p: [0, 0.188, 1.67], s: [1.493, 0.058, 0.203] })],
  skirts: [part('Side skirt', 'skirts', { type: 'box', p: [0.711, 0.188, -0.085], s: [0.03, 0.058, 1.842], mirror: true })],
  spoiler: [part('Spoiler', 'spoiler', { type: 'wedge', p: [0, 0.902, -2.163], s: [1.351, 0.05, 0.134] })],
};
