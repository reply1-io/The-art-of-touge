// Rain: a fine mist of spray thrown up behind the tyres at speed (a rooster tail hanging in the
// air behind the car), and a big splash of droplets when a tyre ploughs through a puddle.
import * as THREE from 'three';
import { softTexture } from './softTexture.js';

const MIST = 200;
const DROPS = 260;

export class Spray {
  constructor(scene) {
    const tex = softTexture([255, 255, 255], [[0, 0.7], [0.45, 0.3], [1, 0]]);
    this.mist = [];
    for (let i = 0; i < MIST; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, color: 0xd8dde2, opacity: 0 }));
      s.visible = false;
      s.renderOrder = 5;
      scene.add(s);
      this.mist.push({ s, life: 0, max: 1, vel: new THREE.Vector3(), size: 1 });
    }
    this.next = 0;
    this.carry = [0, 0, 0, 0];
    // Droplets: fast little points flung out of a puddle.
    this.dropPos = new Float32Array(DROPS * 3).fill(1e9);
    this.drops = Array.from({ length: DROPS }, () => ({ life: 0, vel: new THREE.Vector3(), p: new THREE.Vector3(1e9, 0, 0) }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.dropPos, 3));
    this.dropMat = new THREE.PointsMaterial({ color: 0xe6ecf2, size: 0.05, transparent: true, opacity: 0.8, depthWrite: false });
    this.points = new THREE.Points(g, this.dropMat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.nextDrop = 0;
    this.wasIn = [0, 0, 0, 0];
    this.tint = new THREE.Color(0xd8dde2);
  }

  setTint(hex) {
    this.tint.setHex(hex);
  }

  #mist(x, y, z, vel, strength, side) {
    const p = this.mist[this.next];
    this.next = (this.next + 1) % MIST;
    p.life = p.max = 0.5 + Math.random() * 0.7;
    p.size = 0.35 + Math.random() * 0.35;
    // Thrown up and back off the tread, trailing the car.
    p.vel.set(vel.x * 0.55 + side.x * (Math.random() - 0.5) * 1.5, 1.2 + Math.random() * 1.6, vel.z * 0.55 + side.z * (Math.random() - 0.5) * 1.5);
    p.s.position.set(x, y + 0.15, z);
    p.s.material.color.copy(this.tint);
    p.strength = strength;
    p.s.visible = true;
  }

  #splash(x, y, z, vel, side, depth) {
    const n = Math.round(18 + depth * 30);
    for (let k = 0; k < n; k++) {
      const d = this.drops[this.nextDrop];
      this.nextDrop = (this.nextDrop + 1) % DROPS;
      d.life = 0.5 + Math.random() * 0.5;
      const out = (Math.random() < 0.5 ? 1 : -1) * (2 + Math.random() * 4);
      d.p.set(x, y + 0.05, z);
      d.vel.set(vel.x * 0.6 + side.x * out, 1.5 + Math.random() * 3.5 * depth, vel.z * 0.6 + side.z * out);
    }
  }

  // wet: 0..1; vehicle: the simulation (wheels with puddle depth from the tyre model);
  // onSplash(strength): called when a tyre hits a puddle.
  update(dt, wet, vehicle, onSplash) {
    const v = vehicle.body.linvel();
    const speed = Math.hypot(v.x, v.z);
    const side = new THREE.Vector3(-v.z, 0, v.x).normalize();
    if (wet > 0 && speed > 6) {
      vehicle.wheels.forEach((w, k) => {
        if (!w.grounded || !w.contact || w.surface === 'grass' || w.surface === 'gravel') return;
        // Spray: more with speed, most off the driven and rear wheels.
        const amount = wet * Math.min(1.4, (speed - 6) / 22) * (k >= 2 ? 1 : 0.6);
        this.carry[k] += amount * dt * 16;
        while (this.carry[k] >= 1) {
          this.carry[k] -= 1;
          this.#mist(w.contact[0], w.contact[1], w.contact[2], v, Math.min(1, amount), side);
        }
        // Into a puddle: a splash (once, as the tyre enters it).
        const depth = w.puddle || 0;
        if (depth > 0.15 && this.wasIn[k] <= 0.15 && speed > 8) {
          this.#splash(w.contact[0], w.contact[1], w.contact[2], v, side, depth);
          onSplash?.(Math.min(1, depth * (speed / 25)));
        }
        this.wasIn[k] = depth;
      });
    }
    for (const p of this.mist) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.s.visible = false;
        continue;
      }
      const age = 1 - p.life / p.max;
      p.vel.multiplyScalar(1 - dt * 2.2);
      p.vel.y -= dt * 1.5;
      p.s.position.addScaledVector(p.vel, dt);
      const size = p.size * (1 + age * 2);
      p.s.scale.set(size, size, 1);
      p.s.material.opacity = 0.15 * p.strength * (1 - age) ** 1.5;
    }
    let any = false;
    this.drops.forEach((d, i) => {
      if (d.life <= 0) {
        if (this.dropPos[i * 3] !== 1e9) this.dropPos[i * 3] = 1e9;
        return;
      }
      any = true;
      d.life -= dt;
      d.vel.y -= 9.8 * dt;
      d.p.addScaledVector(d.vel, dt);
      this.dropPos.set([d.p.x, d.p.y, d.p.z], i * 3);
    });
    this.points.visible = any;
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}
