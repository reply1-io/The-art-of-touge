import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slide } from '../tools/slides.mjs';

// A small slide caught with the button held a bit too long used to throw the car right round.
for (const [car, tyre] of [['e30', 'street'], ['f355', 'street'], ['rx7', 'semi'], ['civic', 'stock'], ['e36m3', 'street'], ['nsx', 'street']])
  test(`${car} on ${tyre} tyres eases out of a slide, small or big`, () => {
    for (const kick of [5, 10, 18])
      for (const hold of [0.2, 0.5, 1]) {
        // (Off the gas for the long hold: full gas and full lock for a second is a power slide of its own.)
        const r = slide(car, tyre, kick, hold, hold === 0.5 ? 1 : 0, 21);
        assert.ok(r.back < 14, `${kick} deg, held ${hold} s: swung ${r.back.toFixed(1)} deg the other way`);
        assert.ok(r.rate < (kick > 12 ? 70 : 48), `${kick} deg, held ${hold} s: at ${r.rate.toFixed(0)} deg/s`);
      }
  });
