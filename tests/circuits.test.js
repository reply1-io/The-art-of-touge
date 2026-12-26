import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { CIRCUITS } from '../src/world/circuits.js';
import { CircuitGround, buildCircuitPhysics } from '../src/world/circuitGround.js';
import { Vehicle } from '../src/physics/vehicle.js';
import { BotDriver } from '../src/game/bot.js';
import { RIVALS, rivalFor } from '../src/game/rivals.js';

await RAPIER.init();
const LAP = { tsukuba: 2045, meihan: 660, ebisu: 540 };

for (const [id, def] of Object.entries(CIRCUITS)) {
  const road = def.make();
  const ground = new CircuitGround(road, def);
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  const layout = buildCircuitPhysics(world, road, ground, def);

  test(`${id}: a closed lap of the right length, that counts on past the line`, () => {
    assert.ok(Math.abs(road.lapLength - LAP[id]) / LAP[id] < 0.04, `${road.lapLength}`);
    const { x, z } = road.base;
    assert.ok(Math.hypot(x[0] - x[road.lap - 1], z[0] - z[road.lap - 1]) < 2.6);
    let hint = road.startIndex;
    for (let i = 0; i < road.lap * 2.5; i++) {
      const p = road.pointAt(i % road.lap, 1.5);
      if (i < road.line) continue;
      hint = road.query(p[0], p[2], hint).index;
    }
    assert.ok(Math.abs(hint - (road.startIndex + road.lap * 2.5 - road.line)) < 4, `${hint}`);
  });

  test(`${id}: no ground over the track, no barrier on it`, () => {
    for (let i = 0; i < road.lap; i++)
      for (let l = -road.r[i]; l <= road.l[i]; l += 1) {
        const p = road.pointAt(i, l);
        assert.ok(ground.heightAt(p[0], p[2]) < p[1] - 0.05, `ground at ${i}`);
      }
    for (const r of layout.runs) for (const p of r.pts) assert.ok(ground.pastEdge(p[0], p[2]).d > 0.8, `${r.kind} on the track`);
  });

  for (const level of ['easy', 'medium', 'hard'])
    for (const car of RIVALS[level].cars)
    test(`${id}: the ${level} rival drives a race in the ${car}`, () => {
      const rv = rivalFor(level, car);
      const v = new Vehicle(world, rv.car, rv.setup, 'auto');
      v.surfaceOf = layout.surfaceOf;
      const i = road.startIndex - 6;
      const p = road.pointAt(i, 0);
      v.reset([p[0], p[1] + 0.8, p[2]], road.heading[i]);
      v.trans.setDrive('D', 0);
      const d = new BotDriver(road, { drift: rv.drift });
      d.gripScale = rv.gripScale;
      const q = { index: i };
      let t = 0;
      let off = 0;
      let stuck = 0;
      const laps = [];
      const where = {};
      while (q.index < road.finishIndex && t < 420) {
        const b = v.body.translation();
        road.query(b.x, b.z, q.index, q);
        v.step(1 / 60, d.drive(v, q, null));
        world.step();
        t += 1 / 60;
        const j = q.index % road.lap;
        if (Math.abs(q.lateral) > (q.lateral > 0 ? road.l[j] : road.r[j]) + 0.6) {
          off++;
          where[Math.round((j - road.line) * 2 / 10) * 10] = (where[Math.round((j - road.line) * 2 / 10) * 10] ?? 0) + 1;
        }
        stuck = v.speed < 1 && t > 3 ? stuck + 1 : 0;
        assert.ok(stuck < 200, `stuck at ${((q.index - road.startIndex) % road.lap) * 2} m`);
        if (q.index >= road.startIndex + road.lap * (laps.length + 1)) laps.push(t);
      }
      world.removeRigidBody(v.body);
      console.log(`# ${id} ${level} ${car}: ${laps.map((l, k) => (l - (laps[k - 1] ?? 0)).toFixed(1)).join(' ')} off ${(off / 60).toFixed(1)} s ${JSON.stringify(where)}`);
      assert.ok(q.index >= road.finishIndex, `got to ${q.index} of ${road.finishIndex}`);
      assert.ok(off / 60 < 3, `off the track for ${(off / 60).toFixed(1)} s`);
    });
}
