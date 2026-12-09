// Headlight beams you can see in the air (at night, and in rain or mist), and the bugs and dust
// drifting through them, lit up as they cross the light.
import * as THREE from 'three';

const LEN = 24; // metres the visible beam reaches before it fades out

const beamVertex = /* glsl */ `
  varying float vAlong;
  varying vec3 vNormalW;
  varying vec3 vViewW;
  void main() {
    vAlong = position.z / ${LEN.toFixed(1)};
    vec4 w = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewW = cameraPosition - w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
// Brightest through the middle of the cone (where you look through the most lit air), nothing at
// its edges, fading in just off the lamp and out along its length.
const beamFragment = /* glsl */ `
  uniform vec3 color;
  uniform float strength;
  varying float vAlong;
  varying vec3 vNormalW;
  varying vec3 vViewW;
  void main() {
    float face = abs(dot(normalize(vNormalW), normalize(vViewW)));
    float a = strength * pow(face, 2.2) * pow(1.0 - clamp(vAlong, 0.0, 1.0), 1.7) * smoothstep(0.0, 0.06, vAlong);
    gl_FragColor = vec4(color * a, 1.0);
  }
`;

export class HeadBeams {
  constructor() {
    this.group = new THREE.Group();
    // A cone opening from the lamp: apex at the lamp, axis along +z, open at the far end.
    const geo = new THREE.CylinderGeometry(2.6, 0.12, LEN, 20, 6, true);
    geo.rotateX(Math.PI / 2); // axis along z, the narrow end toward -z
    geo.translate(0, 0, LEN / 2);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: beamVertex,
      fragmentShader: beamFragment,
      uniforms: { color: { value: new THREE.Color(1, 0.93, 0.8) }, strength: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    for (const x of [0.55, -0.55]) {
      const m = new THREE.Mesh(geo, this.mat);
      m.position.set(x, -0.05, 2.0);
      m.rotation.x = 0.045; // aimed a little down the road
      m.rotation.y = x * -0.04; // and a touch outward
      m.renderOrder = 5;
      m.frustumCulled = false;
      this.group.add(m);
    }
    // Bugs and dust in the beam.
    const N = 70;
    this.motes = Array.from({ length: N }, () => ({ p: new THREE.Vector3(1e9, 0, 0), v: new THREE.Vector3(), ph: Math.random() * 10 }));
    this.motePos = new Float32Array(N * 3);
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(this.motePos, 3));
    this.moteMat = new THREE.PointsMaterial({ color: 0xfff3d8, size: 0.045, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.points = new THREE.Points(mg, this.moteMat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    this.tmp = new THREE.Vector3();
    this.inv = new THREE.Matrix4();
  }

  // Put the beams on the car (once): they ride with its body.
  attach(root, scene) {
    if (this.group.parent !== root) root.add(this.group);
    if (this.points.parent !== scene) scene.add(this.points);
    this.root = root;
  }

  // strength: how visible the beams are (0 off .. about 1.5 thick rain at night); lightsOn: the
  // headlights are on; bugs: how many bugs there are about (0..1).
  update(dt, strength, lightsOn, bugs) {
    const on = lightsOn ? strength : 0;
    this.mat.uniforms.strength.value += (on * 0.1 - this.mat.uniforms.strength.value) * Math.min(1, dt * 4);
    this.group.visible = this.mat.uniforms.strength.value > 0.0005;
    const root = this.root;
    const want = lightsOn ? bugs : 0;
    this.moteMat.opacity += (want - this.moteMat.opacity) * Math.min(1, dt * 2);
    this.points.visible = this.moteMat.opacity > 0.01 && !!root;
    if (!this.points.visible) return;
    root.updateMatrixWorld();
    this.inv.copy(root.matrixWorld).invert();
    const t = performance.now() / 1000;
    this.motes.forEach((m, i) => {
      // In the car's frame: is it still in the lit area ahead?
      const local = this.tmp.copy(m.p).applyMatrix4(this.inv);
      if (m.p.x > 1e8 || local.z < 1.5 || local.z > 22 || Math.abs(local.x) > 1.5 + local.z * 0.12 || local.y < -0.6 || local.y > 2.2) {
        // Somewhere new in the beam ahead, mostly far out (you drive into them).
        local.set((Math.random() - 0.5) * (2 + Math.random() * 3), -0.4 + Math.random() * 2.2, 4 + Math.random() * 18);
        m.p.copy(local).applyMatrix4(root.matrixWorld);
        m.v.set((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.8);
      }
      // Bugs flit about; the dust just hangs.
      const flit = i % 3 === 0 ? 1.6 : 0.3;
      m.v.x += Math.sin(t * 7 + m.ph) * flit * dt;
      m.v.y += Math.cos(t * 5 + m.ph * 1.7) * flit * dt;
      m.p.addScaledVector(m.v, dt);
      this.motePos.set([m.p.x, m.p.y, m.p.z], i * 3);
    });
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}
