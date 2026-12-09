// Leaves blowing across the road in the daytime: a few dozen around the car, tumbling on the
// breeze, skittering along the tarmac, swirling up as you pass.
import * as THREE from 'three';

const N = 60;
const COLORS = [0xd8741e, 0xe8a030, 0xb8401a, 0xe6c040, 0x8a9a30, 0xcc5a1c, 0xf0c050];

export class Leaves {
  constructor(scene) {
    const geo = new THREE.PlaneGeometry(0.22, 0.15);
    this.mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: 0x3a2008 });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, N);
    this.mesh.frustumCulled = false;
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) this.mesh.setColorAt(i, c.setHex(COLORS[i % COLORS.length]));
    scene.add(this.mesh);
    this.leaves = Array.from({ length: N }, () => ({
      p: new THREE.Vector3(1e9, 0, 0),
      v: new THREE.Vector3(),
      rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      spin: new THREE.Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8),
      ph: Math.random() * 10,
    }));
    this.wind = new THREE.Vector3(1.6, 0, 0.6);
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.one = new THREE.Vector3(1, 1, 1);
    this.dir = new THREE.Vector3();
    this.side = new THREE.Vector3();
    this.hidden = new THREE.Vector3(0, -1e4, 0);
    this.rel = new THREE.Vector3();
    this.t = 0;
    this.amount = 0;
  }

  // amount: 0 (none) .. 1; carPos, carVel: the car's world position and velocity; groundAt(x, z):
  // the height of the ground there.
  update(dt, amount, carPos, carVel, groundAt) {
    this.amount += (amount - this.amount) * Math.min(1, dt * 1.5);
    this.mesh.visible = this.amount > 0.02;
    if (!this.mesh.visible) {
      for (const l of this.leaves) l.p.x = 1e9;
      return;
    }
    this.t += dt;
    const t = this.t;
    // The breeze swings round slowly and gusts.
    const gust = 1 + 0.8 * Math.max(0, Math.sin(t * 0.37) * Math.sin(t * 0.11 + 1));
    this.wind.set(Math.cos(t * 0.05) * 1.8 * gust, 0, Math.sin(t * 0.05) * 1.8 * gust);
    const speed = Math.hypot(carVel.x, carVel.z);
    this.dir.set(carVel.x, 0, carVel.z);
    if (speed > 0.5) this.dir.divideScalar(speed);
    else this.dir.set(0, 0, 1);
    this.side.set(-this.dir.z, 0, this.dir.x);
    const shown = Math.round(N * this.amount);
    this.leaves.forEach((l, i) => {
      const rel = l.p.x > 1e8 ? null : this.rel.set(l.p.x - carPos.x, 0, l.p.z - carPos.z);
      const ahead = rel ? rel.dot(this.dir) : 0;
      if (!rel || ahead < -8 || ahead > 45 || Math.abs(rel.dot(this.side)) > 10) {
        // Somewhere ahead, on the road or just off it.
        const d = 6 + Math.random() * 36;
        l.p.set(carPos.x, 0, carPos.z).addScaledVector(this.dir, d).addScaledVector(this.side, (Math.random() - 0.5) * 13);
        l.g = groundAt(l.p.x, l.p.z);
        l.p.y = l.g + Math.random() * 1.8;
        l.v.set(0, 0, 0);
      }
      // The ground under it (looked up again now and then as it drifts).
      if ((i + Math.floor(t * 10)) % 8 === 0) l.g = groundAt(l.p.x, l.p.z);
      const groundY = l.g;
      // Blown along, fluttering down, skittering along the ground once it lands.
      const onGround = l.p.y <= groundY + 0.03;
      l.v.x += (this.wind.x - l.v.x) * dt * (onGround ? 1.2 : 2.5);
      l.v.z += (this.wind.z - l.v.z) * dt * (onGround ? 1.2 : 2.5);
      l.v.y += onGround ? 0 : (-0.9 - l.v.y) * dt * 2 + Math.sin(t * 6 + l.ph) * 1.5 * dt;
      // The car's wake lifts the ones it passes close to.
      const dx = l.p.x - carPos.x;
      const dz = l.p.z - carPos.z;
      const near = dx * dx + dz * dz;
      if (near < 9 && speed > 6) l.v.y += Math.min(4, speed * 0.12) * dt * 6;
      l.p.addScaledVector(l.v, dt);
      if (l.p.y < groundY + 0.02) {
        l.p.y = groundY + 0.02;
        l.v.y = 0;
      }
      const spin = onGround ? 0.15 : 1;
      l.rot.x += l.spin.x * dt * spin;
      l.rot.y += l.spin.y * dt * spin;
      l.rot.z += l.spin.z * dt * spin;
      this.q.setFromEuler(l.rot);
      this.m.compose(i < shown ? l.p : this.hidden, this.q, this.one);
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
