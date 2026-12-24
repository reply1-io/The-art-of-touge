import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAR, partsSetup, engineVoice, intakesFor, litresOf, boostAt } from '../src/config.js';
import { dynoRun } from '../src/physics/dyno.js';
import { Engine } from '../src/physics/engine.js';
import { workletSource } from '../src/audio/M20EngineSound.js';
import { ENGINES } from '../src/audio/m20-dsp.js';

const at = (t, rpm) => dynoRun(t).pts.find((p) => p.rpm === rpm).nm;

test('a litre of bore adds torque everywhere, by about its share of the engine', () => {
  const l = litresOf();
  const gain = dynoRun({ bore: 'big' }).peakHp.hp / dynoRun({}).peakHp.hp;
  assert.ok(at({ bore: 'big' }, 2000) > at({}, 2000) * 1.2);
  assert.ok(gain > 1.1 && gain < 1 + 1 / l, `${gain}`);
  assert.ok(engineVoice({ bore: 'big' }).pitch < 1 && engineVoice({ bore: 'big' }).pitch > 0.85);
  assert.equal(engineVoice({}).pitch, 1);
});

test('cams trade low-down torque for top-end power, track more than street', () => {
  const hp = (cams) => dynoRun({ cams }).peakHp.hp;
  assert.ok(hp('street') > hp('stock') * 1.03 && hp('track') > hp('street') * 1.03);
  assert.ok(at({ cams: 'track' }, 1500) < at({ cams: 'street' }, 1500) && at({ cams: 'street' }, 1500) < at({}, 1500));
});

test('a supercharger pushes from low revs with no lag; the road car makes what the dyno shows', () => {
  const p = partsSetup({ turbo: 'super', bore: 'big', cams: 'street' });
  assert.ok(boostAt(p.turbo, 1500) > 0.5 && boostAt(partsSetup({ turbo: 'big' }).turbo, 1500) === 0);
  const e = new Engine(CAR.engine);
  Object.assign(e, { turbo: p.turbo, intake: p.intake, breath: p.breath });
  assert.ok(Math.abs(e.fullTorque(4000, boostAt(p.turbo, 4000)) - at({ turbo: 'super', bore: 'big', cams: 'street' }, 4000)) < 0.01);
});

test('ITBs are race ITBs on engines that come with them', () => {
  assert.equal(intakesFor({ sound: 's50' }).itb.name, 'Race ITBs');
  assert.equal(intakesFor({ sound: 'f129' }).itb.name, 'Race ITBs');
  assert.equal(intakesFor({ sound: 'm20' }).itb.name, 'ITBs');
});

function render(set, sec = 2.5) {
  let Proc;
  class A { constructor() { this.port = { postMessage() {}, onmessage: null }; } }
  new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', workletSource())(A, (_n, C) => { Proc = C; }, 48000);
  const p = new Proc();
  p.port.onmessage({ data: { set } });
  p.port.onmessage({ data: { cmd: 'start' } });
  p.port.onmessage({ data: { set } });
  const out = [[new Float32Array(128)]];
  const r = [];
  for (let i = 0; i < (sec + 1) * 375; i++) {
    p.process([], out);
    if (i > 375) r.push(...out[0][0]);
  }
  return r;
}
// How much the loudness swings from moment to moment (25 ms steps).
function lope(x) {
  const e = [];
  for (let i = 0; i + 1200 < x.length; i += 1200) e.push(Math.sqrt(x.slice(i, i + 1200).reduce((a, v) => a + v * v, 0) / 1200));
  const m = e.reduce((a, b) => a + b) / e.length;
  return Math.sqrt(e.reduce((a, b) => a + (b - m) ** 2, 0) / e.length) / m;
}

test('cams make the idle lope on every kind of engine, track the most; the sound stays clean', () => {
  for (const engine of ['m20', 's50', 'sr20', 'rotary13b', 'f129']) {
    const idle = ENGINES[engine].idleRpm;
    const l = ['stock', 'street', 'track'].map((cams) => lope(render({ engine, idleRpm: idle, rpm: idle, throttle: 0, cams })));
    assert.ok(l[1] > l[0] * 1.2 && l[2] > l[1] * 1.1, `${engine} ${l}`);
    const x = render({ engine, idleRpm: idle, rpm: 6000, throttle: 1, cams: 'track', supercharger: 1, pitch: 0.9, exhaust: 'race', intake: 'pod' }, 1);
    assert.ok(x.every((v) => Number.isFinite(v) && Math.abs(v) <= 1), engine);
  }
});
