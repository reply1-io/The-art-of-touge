// The story: buying and fixing a rough car, what worn parts do on the road, and that every rival
// gets down their stretch of road at a pace worth racing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), key: (i) => [...store.keys()][i], get length() { return store.size; } };

const { Story, STORY, LISTINGS, FAULTS, RARE, RaceTalk, haggled } = await import('../src/game/story.js');
const { clearStory, splitSettings, storyWorld } = await import('../src/game/profile.js');
const { Vehicle } = await import('../src/physics/vehicle.js');
const { SoftBarrier } = await import('../src/physics/barrier.js');
const { CARS, TUNABLE_DEFAULTS } = await import('../src/config.js');
const { TRACKS } = await import('../src/world/tracks.js');
const { Terrain } = await import('../src/world/terrain.js');
const { buildMountainPhysics } = await import('../src/world/mountainPhysics.js');
const { BotDriver } = await import('../src/game/bot.js');
const { rivalFor } = await import('../src/game/rivals.js');
await RAPIER.init();

const purse = (money) => ({ money, cars: new Set(), save() {} });

test('checking a car finds its faults and brings the price down; buying and fixing it', () => {
  clearStory();
  const s = new Story();
  const l = LISTINGS[0];
  for (const f of ['clutch', 'shocks', 'brakes']) assert.ok(s.check(l.id, f));
  assert.ok(!s.check(l.id, 'engine'), 'only three checks');
  const price = haggled(l, s.foundOn(l.id));
  assert.ok(price < l.price);
  const w = purse(2600);
  assert.ok(s.buy(l, w));
  assert.equal(w.money, 2600 - price);
  assert.ok(w.cars.has(l.car));
  assert.equal(s.condition(l.car, 'clutch'), 'bad');
  assert.equal(s.condition(l.car, 'brakes'), 'good');
  assert.equal(s.condition(l.car, 'engine'), 'unknown');
  assert.ok(s.wearFor(l.car).clutch < 1);
  assert.ok(s.repair(l.car, 'clutch', w));
  assert.equal(new Story().wearFor(l.car).clutch, 1, 'kept');
  assert.ok(!s.repair(l.car, 'engine', purse(10)), 'no money, no repair');
});

test('every first car can be bought by someone who checks nothing', () => {
  for (const l of LISTINGS) assert.ok(l.price <= 2600 && l.faults.every((f) => FAULTS[f]));
});

test('beating the rivals moves the story on; losing costs nothing', () => {
  clearStory();
  const s = new Story();
  const w = purse(0);
  w.cars.add('e30');
  s.finish(STORY[0], false, w);
  assert.equal(s.rival.id, 'takahashi');
  assert.ok(w.cars.has('e30') && w.money === 0);
  for (const r of STORY) {
    const got = s.finish(r, true, w);
    if (r.part) assert.ok(RARE[got.part]);
  }
  assert.ok(w.cars.has('s13'), 'won his car');
  assert.equal(s.rival, null);
});

test('the story keeps its hands off the free play save', () => {
  const free = { car: 'f355', map: 'us276-down', time: 'day', money: 'unlimited', steering: 'buttons' };
  const shared = splitSettings({ ...free, car: 'e30', map: 'dragon', time: 'night', money: 'career', steering: 'slider' }, free);
  assert.deepEqual([shared.car, shared.map, shared.time, shared.money], ['f355', 'us276-down', 'day', 'unlimited']);
  assert.equal(shared.steering, 'slider');
  assert.equal(storyWorld().car, 'e30');
  localStorage.setItem('touge.wallet.v2', 'x');
  clearStory();
  assert.equal(localStorage.getItem('touge.wallet.v2'), 'x');
});

test('rivals talk, but not all the time', () => {
  const said = [];
  const t = new RaceTalk(STORY[0], (r, l) => said.push(l));
  for (let i = 0; i < 60 * 120; i++) t.step(1 / 60, Math.sin(i / 600) * 20, i / 7200);
  assert.ok(said.length >= 4 && said.length <= 14, `${said.length} lines`);
});

function flat(wear) {
  const w = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  w.timestep = 1 / 60;
  w.createCollider(RAPIER.ColliderDesc.cuboid(3000, 0.5, 3000).setTranslation(0, -0.5, 0));
  const car = new Vehicle(w, CARS.e30, { ...TUNABLE_DEFAULTS, ...CARS.e30.tuneDefaults, tire: 'stock' }, 'auto');
  car.setWear(wear);
  car.reset([0, 0.8, 0], 0);
  const run = (s, i) => {
    for (let k = 0; k < s * 60; k++) {
      car.step(1 / 60, { throttle: 0, brake: 0, handbrake: 0, clutch: false, steer: 0, ...i });
      w.step();
    }
  };
  run(1, {});
  run(6, { throttle: 0.5 }); // (rolling, so it's the engine that counts, not the launch)
  const x0 = Math.abs(car.body.translation().x);
  const v0 = car.forwardSpeed;
  run(8, { throttle: 1 });
  const top = car.forwardSpeed - v0;
  const v1 = car.forwardSpeed;
  run(1, { brake: 1 });
  return { top, drift: x0, stop: v1 - car.forwardSpeed };
}
test('worn parts can be felt', () => {
  const ok = flat(null);
  const s = new Story();
  const with_ = (f) => {
    s.s.faults = { e30: [f] };
    s.s.parts = [];
    return flat(s.wearFor('e30'));
  };
  assert.ok(with_('engine').top < ok.top - 1, 'tired engine');
  assert.ok(with_('clutch').top < ok.top - 1, `slipping clutch ${with_('clutch').top} vs ${ok.top}`);
  assert.ok(with_('brakes').stop < ok.stop * 0.97, 'worn brakes');
  assert.ok(with_('align').drift > ok.drift + 1, 'bent alignment');
});

for (const r of STORY)
  test(`${r.name} gets down the run`, () => {
    const road = TRACKS[r.road].road();
    const [start, finish] = r.run;
    const terrain = new Terrain(road, { margin: 180, relief: TRACKS[r.road].relief });
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    world.timestep = 1 / 60;
    const layout = buildMountainPhysics(world, road, terrain);
    const rv = rivalFor(r.level, r.car, r);
    const car = new Vehicle(world, rv.car, rv.setup, 'auto');
    car.surfaceOf = layout.surfaceOf;
    let hint = start - 2;
    const p = road.pointAt(hint, 0);
    car.reset([p[0], p[1] + 0.8, p[2]], road.heading[hint]);
    car.trans.setDrive('D', 0);
    const bot = new BotDriver(road, { drift: rv.drift });
    bot.gripScale = rv.gripScale;
    const q = {};
    const rq = {};
    const barrier = new SoftBarrier((x, z, out) => {
      road.query(x, z, hint, rq);
      const side = rq.lateral > 0 ? 1 : -1;
      if (!layout.rail[side][rq.index]) return false;
      const pen = Math.abs(rq.lateral) - (road.w.RAIL - 0.45);
      if (pen <= 0 || pen > 1.5) return false;
      out.pen = pen;
      out.nx = -side * Math.cos(rq.heading);
      out.nz = side * Math.sin(rq.heading);
      return true;
    });
    let t = 0;
    let off = 0;
    for (; t < 400; t += 1 / 60) {
      const pos = car.body.translation();
      road.query(pos.x, pos.z, hint, q);
      hint = q.index;
      if (hint >= finish) break;
      if (car.speed < 1.5 && t > 5) off++;
      car.step(1 / 60, bot.drive(car, q, null));
      barrier.apply(car.body);
      world.step();
    }
    const kmh = (((finish - start) * 2) / t) * 3.6;
    console.log(`${r.name}: ${((finish - start) * 2) / 1000} km in ${t.toFixed(0)} s, ${kmh.toFixed(0)} km/h, stopped ${off}`);
    assert.ok(hint >= finish, 'finished');
    assert.ok(t > 80 && t < 260);
    assert.equal(off, 0, 'never got stuck');
  });
