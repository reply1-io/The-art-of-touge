import { test } from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { Wallet, PRICES, CAR_PRICES } = await import('../src/game/wallet.js');
const { Cart } = await import('../src/game/cart.js');
const { partName } = await import('../src/ui/partNames.js');
const { TUNABLE_DEFAULTS, CARS } = await import('../src/config.js');

function setup(money) {
  mem.clear();
  const tune = { ...TUNABLE_DEFAULTS };
  const w = new Wallet(tune, 'e30');
  w.money = money;
  return { tune, w, c: new Cart(tune, w) };
}

test('trying parts on costs nothing and saves nothing until they are bought', () => {
  const { tune, w, c } = setup(1000);
  tune.brakes = 'bbk';
  tune.exhaust = 'street';
  tune.paint = '#112233'; // free
  c.settle();
  assert.equal(c.total, 2400 + 650);
  assert.equal(c.toSave().brakes, 'stock');
  assert.equal(c.toSave().paint, '#112233');
  assert.equal(c.buy(), null, 'not enough money: nothing is bought');
  assert.equal(w.money, 1000);
  c.remove('brakes');
  assert.equal(tune.brakes, 'stock');
  assert.equal(c.buy().length, 1);
  assert.equal(w.money, 350);
  assert.equal(c.items.length, 0);
  assert.equal(c.toSave().exhaust, 'street');
});

test('taking the forged internals off the list takes the turbo too, and a turbo never saves without them', () => {
  const { tune, w, c } = setup(20000);
  tune.internals = 'forged';
  c.settle();
  tune.turbo = 'big';
  tune.bov = 'bov';
  c.settle();
  assert.equal(c.items.length, 3);
  assert.equal(c.remove('internals'), true);
  assert.equal(c.items.length, 0);
  assert.equal(tune.turbo, 'none');
  // A turbo you own, on internals you haven't paid for.
  w.buy('turbo', 'big');
  tune.internals = 'forged';
  c.settle();
  tune.turbo = 'big';
  c.settle();
  assert.equal(c.toSave().turbo, 'none');
});

test('leaving without buying puts the old parts back', () => {
  const { tune, w, c } = setup(5000);
  w.buy('tire', 'semi');
  tune.tire = 'semi';
  c.settle();
  tune.tire = 'race';
  tune.wing = 'ducktail';
  c.settle();
  c.clear();
  assert.equal(tune.tire, 'semi');
  assert.equal(tune.wing, 'none');
});

test('every part for sale has a name on the list', () => {
  for (const [k, opts] of Object.entries(PRICES))
    for (const [v, p] of Object.entries(opts)) {
      if (!p) continue;
      const [kind, name] = partName(k, v);
      assert.ok(kind !== k && name && (name !== v || k === 'finalDrive' || k.startsWith('antiRoll')), `${k}:${v} -> ${kind}, ${name}`);
    }
});

test('the two 3 Series: three trims each, all with a price', () => {
  const t = (family) => Object.values(CARS).filter((c) => c.family === family);
  assert.deepEqual(t('1995 BMW 3 Series').map((c) => c.id), ['e36', 'e36it', 'e36m3']);
  assert.deepEqual(t('1989 BMW 3 Series').map((c) => c.id), ['e30', 'e30it', 'e30m3']);
  for (const c of Object.values(CARS)) if (c.family) assert.ok(c.trim && CAR_PRICES[c.id] > 0);
  assert.equal(CAR_PRICES.e30it, 15000);
});
