// Tuning shop: the car in a home workshop, with tabs for wheels, tyres, suspension and
// drivetrain. Every change shows on the car straight away (wheels, sidewalls, camber and ride
// height are all visible), applies to the physics, and is saved on the device.
import * as THREE from 'three';
import {
  CAR, BASE_CAR, CARS, ENGINE_SWAPS, TIRES, DIFFS, DIFFS_FWD, WHEELS, wheelsFor, wheelName, EXHAUSTS, RIM_SIZES, SWAY_FRONT, SWAY_REAR, TUNABLE_DEFAULTS, wheelSetup,
  RIM_WIDTH_IN, GEARBOXES, intakesFor, boresFor, CAMS, TURBOS, BRAKES, HANDBRAKES, ANGLE_KITS, PAINTS, WHEEL_COLORS, wheelColorOf, INTERNALS, ECUS, REV_LIMIT_MAX, rideHeights,
} from '../config.js';
import { dynoRun } from '../physics/dyno.js';
import { money } from '../game/wallet.js';
import { Cart } from '../game/cart.js';
import { partName } from './partNames.js';
import { buildGarage } from '../render/garage.js';
import { PIXEL_ICONS } from './pixelIcons.js';
import { STRIPES, TONES, BANNERS, liveryOf } from '../render/decals.js';
import { LIPS, WINGS, wingsFor, kitParts, TOW_HOOKS, DOWNFORCE, aeroOf } from '../render/aero.js';
import { loadBuilds, saveBuilds } from '../settings.js';
import { CarModel } from '../render/carModel.js';

// ---------- Colour conversions for the paint wheel (h, s, l all 0..1) ----------
function hslToRgb(h, s, l) {
  const k = (n) => (n + h * 12) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

function hslToHex(h, s, l) {
  return '#' + hslToRgb(h, s, l).map((v) => v.toString(16).padStart(2, '0')).join('');
}

function hexToHsl(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

const SHOP_KEYS = ['roofRack', 'lowSpoiler', 'lowSpoilerColor', 'roofWing', 'popups', 'roofColor', 'seats', 'offsetFront', 'offsetRear', 'plateStyle', 'plateText', 'stretch', 'intake', 'bore', 'cams', 'internals', 'turbo', 'bov', 'ecu', 'revLimit', 'popAmount', 'popSpeed', 'flames', 'clutch', 'gearbox', 'finalDrive', 'coilovers', 'brakes', 'handbrake', 'angleKit', 'weight', 'paint', 'numbers', 'number', 'numberW', 'numberH', 'exhaust', 'tire', 'diff', 'rideHeight', 'rideHeightFront', 'rideHeightRear', 'tireWidthFront', 'tireWidthRear', 'brakeBias', 'springFront', 'springRear', 'antiRollFront', 'antiRollRear', 'wheel', 'wheelColor', 'rim', 'profile', 'camberFront', 'camberRear', 'strutFront', 'strutRear', 'livery', 'stripes', 'stripeColor', 'twoTone', 'toneColor', 'banner', 'frontLip', 'chinLip', 'sideSkirts', 'diffuser', 'wing', 'towHook', 'towColor', 'hoodPins', 'hood', 'widebody', 'flareColor', 'mirrors', 'frontColor', 'sideColor', 'rearColor', 'hoodColor', 'wingColor', 'mirrorColor', 'limiterSpeed'];

// Category icons for the rail down the left (24x24, drawn in strokes).
const ICONS = {
  car: '<path d="M21.2 15.2A2.9 2.9 0 0 0 15.4 15.2H9.6A2.9 2.9 0 0 0 3.8 15.2H2.6L1.8 13.9L2.4 12.4L3.4 11.9L5.6 11.4L8 7.6H13.8L17.4 11.2L21.2 11.6L22.2 12.4L22.6 13.9L22 15.2Z"/><circle cx="6.7" cy="15.4" r="1.9"/><circle cx="18.3" cy="15.4" r="1.9"/>',
  kit: '<path d="M2.5 6v4.5M21.5 6v4.5M2.5 8.2h19"/><path d="M8 8.2v7.6M16 8.2v7.6M6.5 15.8h3M14.5 15.8h3"/>',
  body: '<rect x="7" y="9.5" width="8.5" height="11.5" rx="1.4"/><path d="M9.2 9.5V7h4.1v2.5M11.25 7V5.2h2.6M17.5 5.5l2.5-1.2M17.5 8h3M17.5 10.5l2.5 1.2"/>',
  wheels: '<path d="M11.2 3.5A8.5 8.5 0 0 0 11.2 20.5Z"/><path d="M11.2 6.6A5.4 5.4 0 0 0 11.2 17.4"/><path d="M11.2 12L7 8.4M11.2 12L5.8 12M11.2 12L7 15.6"/><rect x="12.4" y="3" width="8.6" height="18" rx="2.2"/><path d="M14.2 7.4l1.6-1.8 1.6 1.8 1.6-1.8M14.2 11.4l1.6-1.8 1.6 1.8 1.6-1.8M14.2 15.4l1.6-1.8 1.6 1.8 1.6-1.8M14.2 19.2l1.6-1.8 1.6 1.8 1.6-1.8"/>',
  chassis: '<path d="M7.5 4h9c3 0 3 3.2 0 3.2h-9c-3 0-3 3.2 0 3.2h9c3 0 3 3.2 0 3.2h-9c-3 0-3 3.2 0 3.2h9c3 0 3 3.2 0 3.2h-9"/><path d="M20.5 3.5l1.3-1.3M19.6 2.2l.5-1.2M3.5 20.5l-1.3 1.3M4.4 21.8l-.5 1.2"/>',
  brakes: '<circle cx="10.5" cy="13" r="8"/><circle cx="10.5" cy="13" r="2.8"/><path d="M10.5 11.7v.01M9.2 13.4v.01M11.8 13.4v.01"/><path d="M5.5 9.5l.01 0M4.6 13.6l.01 0M6.6 17.4l.01 0M10 19.3l.01 0M14.3 18l.01 0M7.8 7.1l.01 0"/><path d="M12.6 2.8a10.2 10.2 0 0 1 8.6 10.2h-2.6a7.6 7.6 0 0 0-6-7.5z" fill="currentColor"/>',
  ecu: '<rect x="6.5" y="6.5" width="11" height="11" rx="1"/><path d="M9.5 3.5v3M12 3.5v3M14.5 3.5v3M9.5 17.5v3M12 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 12h3M3.5 14.5h3M17.5 9.5h3M17.5 12h3M17.5 14.5h3"/><path d="M10.4 9.6h3.1l-1.7 2.1c2.2-.1 2.4 3.1-.1 3.1-.7 0-1.2-.3-1.5-.8"/>',
  engine: '<path d="M3 10.5v4.5M3 12.75h2.5"/><path d="M5.5 9.5v6.5h2.3l2 2h7v-2.3h2v1.5H21V9h-2.2v1.5h-2V8.5l-2-2H9.5v3z"/><path d="M8 4.5h5.5M10.75 4.5v2"/>',
  dyno: '<path d="M4 3v17.5h17"/><path d="M4 18c5 0 5.5-9.5 10.5-9.5 2.5 0 4 .7 5.5 1.3"/><path d="M4 19.4c6 0 7-6.4 11.5-6.4 2 0 3.5.5 5 1"/>',
  builds: '<path d="M4 4h12.5L20 7.5V20H4z"/><path d="M8 4v5h7.5V4M12.8 5.6v1.8M7 20v-6.5h10V20"/>',
};

const TABS = [
  ['car', 'Car'],
  ['body', 'Exterior'],
  ['kit', 'Body kit'],
  ['wheels', 'Wheels'],
  ['chassis', 'Suspension'],
  ['brakes', 'Brakes'],
  ['engine', 'Engine'],
  ['ecu', 'ECU'],
  ['dyno', 'Dyno'],
  ['builds', 'Builds'],
];

function stiffness(v) {
  const word = v < 26000 ? 'Soft' : v < 38000 ? 'Stock' : v < 52000 ? 'Firm' : 'Race';
  return `${word} · ${Math.round(v / 1000)} N/mm`;
}

// Wheel offset as the ET number (stock ET35) and how far the wheel sits out.
const offset = (v) => `ET${35 - v} · ${v === 0 ? 'Stock' : v > 0 ? `${v} mm out` : `${-v} mm in`}${v >= 40 ? ' · poke' : ''}`;

const deg = (v) => (v === 0 ? '0°' : `-${v.toFixed(1)}°`);

function nearestKey(table, value) {
  let best = null;
  for (const [k, v] of Object.entries(table)) if (best === null || Math.abs(v - value) < Math.abs(table[best] - value)) best = k;
  return best;
}

// ---------- The garage ----------


// Wheel positions for a car model standing still (what syncWheels needs in place of the physics).
function fakeWheels(spec) {
  return {
    mountY: spec.wheelMountY,
    wheels: [
      [spec.trackFront / 2, spec.frontAxleZ, true],
      [-spec.trackFront / 2, spec.frontAxleZ, true],
      [spec.trackRear / 2, spec.rearAxleZ, false],
      [-spec.trackRear / 2, spec.rearAxleZ, false],
    ].map(([x, z, front]) => ({ x, z, front, compression: 0, steer: 0, angle: 0 })),
  };
}

// Set a car model on its wheels with its setup: each corner sinks by its share of the weight over
// its spring rate, wheels pushed out by their offset. lifted: up on the lift, so the body sits at
// its normal height (the lift raises the whole thing) and the wheels hang down at full droop.
function seatCar(model, spec, t, fake, lifted = false) {
  const ws = wheelSetup(t);
  model.applySetup(t);
  const heights = rideHeights(t);
  const mountY = spec.wheelMountY - (heights.front + heights.rear) / 2;
  fake.mountY = mountY;
  const g = (spec.mass * 9.81) / 4;
  for (const w of fake.wheels) {
    w.baseX ??= w.x;
    w.x = w.baseX + Math.sign(w.baseX) * (w.front ? ws.pokeFront : ws.pokeRear);
    w.mountY = spec.wheelMountY - (w.front ? heights.front : heights.rear);
    w.compression = Math.min(spec.suspensionRest, (g * (w.front ? 1.04 : 0.96)) / (t.coilovers ? (w.front ? t.springFront : t.springRear) : w.front ? TUNABLE_DEFAULTS.springFront : TUNABLE_DEFAULTS.springRear));
  }
  const yF = fake.wheels[0].mountY - spec.suspensionRest + fake.wheels[0].compression;
  const yR = fake.wheels[2].mountY - spec.suspensionRest + fake.wheels[2].compression;
  // Body origin height so the tyres sit on the floor, with the rake from the springs.
  model.root.position.y = 0.08 + ws.radius - (yF + yR) / 2;
  model.root.rotation.x = lifted ? 0 : Math.atan2(yF - yR, spec.frontAxleZ - spec.rearAxleZ);
  if (lifted) for (const w of fake.wheels) w.compression = 0;
  model.syncWheels(fake);
}

// Your last dyno pull for each car (so the next one can be compared with it).
function loadLastPull(carId) {
  try {
    return JSON.parse(localStorage.getItem(`touge.dyno.${carId}`));
  } catch {
    return null;
  }
}
function saveLastPull(carId, r) {
  try {
    const pts = r.pts.filter((p, i) => i % 2 === 0).map((p) => ({ rpm: p.rpm, nm: Math.round(p.nm * 10) / 10, hp: Math.round(p.hp * 10) / 10 }));
    localStorage.setItem(`touge.dyno.${carId}`, JSON.stringify({ pts, peakHp: r.peakHp, peakNm: r.peakNm }));
  } catch {
    // (not kept)
  }
}

export class Shop {
  constructor(el, tune, onChange, wallet) {
    this.el = el;
    this.tune = tune;
    this.onChange = onChange;
    this.wallet = wallet;
    this.cart = new Cart(tune, wallet);
    this.seen = {}; // what the shop called each part you tapped
    this.tab = 'car';
    this.isOpen = false;
    this.scene = new THREE.Scene();
    // Outside the door: the time of day you last drove at.
    let time = 'day';
    try {
      time = JSON.parse(localStorage.getItem('touge.settings.v4'))?.time || 'day';
    } catch {
      // (day it is)
    }
    this.table = buildGarage(this.scene, time);
    this.camera = new THREE.PerspectiveCamera(64, 1, 0.1, 120); // (wide: it's a small garage)
    this.car = new CarModel(CAR);
    this.table.add(this.car.root);
    // The camera walks round the car: which way it looks from, how high, and how far back.
    this.yaw = -2.4; // front three-quarter view
    this.pitch = 0.22;
    this.dist = 6.4;
    this.dragging = false;
    this.revHeld = false; // the rev button is held down
    this.fake = fakeWheels(CAR);
    this.#applyCar();
  }

  open() {
    this.checkout = null;
    this.family = null;
    this.cart.start();
    this.#restoreCart();
    this.before = { ...this.tune }; // what each setting was when you walked in (for the undo arrows)
    this.render();
    this.el.classList.remove('hidden');
    document.body.classList.add('in-shop');
    this.isOpen = true;
  }

  close() {
    this.revHeld = false;
    this.pull = null;
    this.el.classList.add('hidden');
    document.body.classList.remove('in-shop');
    this.isOpen = false;
    this.onClose?.();
  }

  // Parts on the car but not bought yet, kept over a reload (an engine swap).
  keepCart() {
    try {
      sessionStorage.setItem('touge.cart', JSON.stringify({ car: CAR.id, seen: this.seen, items: this.cart.items.map((i) => [i.key, i.value]) }));
    } catch {
      // (they come off)
    }
  }
  #restoreCart() {
    try {
      const c = JSON.parse(sessionStorage.getItem('touge.cart'));
      sessionStorage.removeItem('touge.cart');
      if (c?.car !== CAR.id) return;
      this.seen = c.seen || {};
      for (const [k, v] of c.items) this.tune[k] = v;
      this.cart.settle();
      this.#applyCar();
      this.onChange();
    } catch {
      // (none kept)
    }
  }

  // Leaving (or changing car): first, whether you want the parts you've put on.
  #leave(next) {
    if (!this.cart.items.length) {
      next();
      return;
    }
    this.checkout = { next };
    this.render();
  }

  // The shopping list, over the shop: slide a part to the left to take it off.
  #checkout() {
    const { next } = this.checkout;
    const cart = this.cart;
    const items = cart.items;
    const back = document.createElement('div');
    back.className = 'cart-back';
    const card = document.createElement('div');
    card.className = 'cart';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    const h = document.createElement('h2');
    h.textContent = next ? 'Before you leave, would you like to buy your parts?' : 'Your parts';
    card.setAttribute('aria-label', h.textContent);
    const top = document.createElement('p');
    top.className = 'cart-top';
    top.innerHTML = '<span></span><b></b>';
    top.querySelector('span').textContent = items.length ? '◀ Slide a part left if you don’t want it' : 'No parts left on the list';
    top.querySelector('b').textContent = `You have ${money(this.wallet.balance)}`;
    const list = document.createElement('div');
    list.className = 'cart-list';
    const changed = (off) => {
      if (off) this.flashMsg = 'Turbo removed: stock internals can’t take boost';
      this.#applyCar();
      this.onChange();
      this.render();
    };
    for (const it of items) list.append(this.#cartRow(it, () => changed(cart.remove(it.key))));
    const done = () => {
      this.checkout = null;
      if (next) next();
      else this.render();
    };
    const btn = (text, cls, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.textContent = text;
      b.addEventListener('click', fn);
      return b;
    };
    const foot = document.createElement('div');
    foot.className = 'cart-foot';
    if (items.length) {
      const buy = btn(cart.short > 0 ? `YOU NEED ${money(cart.short)} MORE` : `BUY · ${money(cart.total)}`, 'big cart-buy', () => {
        const total = cart.total;
        const got = cart.buy();
        if (!got) return;
        this.#applyCar();
        this.onChange();
        this.flashMsg = `Bought ${got.length} part${got.length > 1 ? 's' : ''} for ${money(total)}`;
        done();
      });
      buy.disabled = cart.short > 0;
      foot.append(buy);
    }
    const row = document.createElement('div');
    row.className = 'cart-more';
    row.append(
      btn('KEEP TUNING', '', () => {
        this.checkout = null;
        this.render();
      }),
    );
    if (next)
      row.append(
        btn(items.length ? 'LEAVE WITHOUT THEM' : 'LEAVE', '', () => {
          cart.clear();
          this.#applyCar();
          this.onChange();
          done();
        }),
      );
    foot.append(row);
    card.append(h, top, list, foot);
    back.append(card);
    return back;
  }

  #cartRow({ key, value, price }, gone) {
    const [kind, name] = partName(key, value, this.seen[`${key}:${value}`]);
    const row = document.createElement('div');
    row.className = 'cart-row';
    row.tabIndex = 0;
    row.setAttribute('aria-label', `${kind}, ${name}, ${money(price)}. Slide left or press Delete to remove.`);
    row.innerHTML = '<i>REMOVE</i><div><span><small></small><strong></strong></span><em></em></div>';
    const face = row.querySelector('div');
    face.querySelector('small').textContent = kind;
    face.querySelector('strong').textContent = name;
    face.querySelector('em').textContent = money(price);
    let from = null;
    let dx = 0;
    let leaving = false;
    const off = () => {
      if (leaving) return;
      leaving = true;
      face.style.transition = 'transform 0.16s ease-in';
      face.style.transform = 'translateX(-100%)';
      setTimeout(gone, 170);
    };
    row.addEventListener('pointerdown', (e) => {
      if (leaving || from !== null) return;
      from = e.clientX;
      dx = 0;
      face.style.transition = 'none';
      row.setPointerCapture(e.pointerId);
    });
    row.addEventListener('pointermove', (e) => {
      if (from === null) return;
      dx = Math.min(0, e.clientX - from);
      face.style.transform = `translateX(${dx}px)`;
    });
    const end = (keep) => {
      if (from === null) return;
      from = null;
      if (!keep && dx < -Math.min(110, row.clientWidth * 0.3)) off();
      else {
        face.style.transition = 'transform 0.16s ease-out';
        face.style.transform = '';
      }
    };
    row.addEventListener('pointerup', () => end(false));
    row.addEventListener('pointercancel', () => end(true)); // (it was a scroll)
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
        off();
      }
    });
    return row;
  }

  // Size the view so the car sits in the open space left of the panel.
  resize(w, h) {
    this.camera.aspect = w / Math.max(1, h);
    const panel = Math.min(w * 0.42, 380);
    const rail = 64;
    this.camera.setViewOffset(w, h, (panel - rail) / 2, 0, w, h);
    this.camera.updateProjectionMatrix();
  }

  // Aim the camera at the car from where you have walked to, staying inside the workshop.
  update(dt) {
    this.car.updateFx(dt);
    this.#stepPull(dt);
    this.table.userData.update?.(dt); // (the friends on the couch, the candle)
    const at = this.table.position;
    const target = new THREE.Vector3(at.x, 0.8, at.z + 0.1);
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    // Pull the camera in rather than through the walls (out through the open door is fine).
    const b = this.table.userData.bounds;
    let d = this.dist;
    if (dir.x > 1e-3) d = Math.min(d, (b.x1 - target.x) / dir.x);
    if (dir.x < -1e-3) d = Math.min(d, (b.x0 - target.x) / dir.x);
    if (dir.z > 1e-3) d = Math.min(d, (b.z1 - target.z) / dir.z);
    if (dir.z < -1e-3) d = Math.min(d, (b.z0 - target.z) / dir.z);
    if (dir.y > 1e-3) d = Math.min(d, (b.y1 - target.y) / dir.y);
    d = Math.max(1.6, d);
    this.camera.position.copy(target).addScaledVector(dir, d);
    // Low down you can crouch and look under the car on the lift, but not through the floor.
    this.camera.position.y = Math.max(0.3, this.camera.position.y);
    this.camera.lookAt(target);
  }

  #applyCar() {
    seatCar(this.car, CAR, this.tune, this.fake, this.table.userData.lift > 0);
    // The car on the stand shows its knocks too (until they're repaired).
    if (this.damage && this.shownDamage !== this.damage.strokes.length + this.damage.dents.length * 1000) {
      this.shownDamage = this.damage.strokes.length + this.damage.dents.length * 1000;
      this.car.setDamage(this.damage);
    }
  }

  #change(key, value, rerender = false) {
    // A turbo needs forged internals under it.
    if (key === 'turbo' && value !== 'none' && value !== 'super' && this.tune.internals !== 'forged') {
      this.flashMsg = 'Not yet: fit forged internals before a turbo';
      this.render();
      return;
    }
    // Any part can be tried on; what isn't yours yet goes on the list to buy (see Cart).
    this.tune[key] = value;
    if (this.cart.settle()) {
      this.flashMsg = 'Turbo removed: stock internals can’t take boost';
      rerender = true;
    }
    if (key === 'wheel') rerender = true; // its colour choices change with it
    this.#applyCar();
    this.onChange();
    if (rerender) this.render();
  }

  // ---------- Parts list: a category with several parts shows them as a list; tapping one
  // opens its own page (with BACK to the list). ----------
  #partsPages(sections) {
    const named = sections.filter((s) => s.querySelector?.(':scope > h3'));
    if (named.length < 2 || this.swapView) return sections;
    const title = (s) => s.querySelector(':scope > h3').textContent;
    const open = this.page?.tab === this.tab ? named.find((s) => title(s) === this.page.title) : null;
    if (open) {
      const back = document.createElement('button');
      back.type = 'button';
      back.className = 'shop-back';
      back.textContent = '◀ ALL PARTS';
      back.addEventListener('click', () => {
        this.page = null;
        this.render();
      });
      return [back, open];
    }
    const list = document.createElement('div');
    list.className = 'shop-list';
    for (const s of sections) {
      if (!named.includes(s)) {
        list.append(s); // (notes and the like stay on the list)
        continue;
      }
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'shop-list-row';
      // What is fitted now: the picked card or chip in it.
      const now = [...s.querySelectorAll('.sel')]
        .map((n) => (n.querySelector('strong') || n).textContent.trim())
        .filter(Boolean)
        .slice(0, 2)
        .join(' · ');
      row.innerHTML = '<b></b><span></span><i>›</i>';
      row.querySelector('b').textContent = title(s);
      row.querySelector('span').textContent = now;
      row.addEventListener('click', () => {
        this.page = { tab: this.tab, title: title(s) };
        this.render();
      });
      list.append(row);
    }
    return [list];
  }

  // ---------- Panel building blocks ----------
  #section(title, ...children) {
    const box = document.createElement('div');
    box.className = 'shop-section';
    const h = document.createElement('h3');
    h.textContent = title;
    box.append(h, ...children);
    return box;
  }

  #cards(options, key, valueOf = (id) => id) {
    const row = document.createElement('div');
    row.className = 'shop-cards';
    for (const [id, opt] of Object.entries(options)) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'shop-card' + (this.tune[key] === valueOf(id) ? ' sel' : '');
      card.innerHTML = '<strong></strong><span></span><em></em>';
      card.querySelector('strong').textContent = opt.name;
      card.querySelector('span').textContent = opt.blurb;
      this.#tag(card.querySelector('em'), key, valueOf(id));
      card.addEventListener('click', () => this.#change(key, valueOf(id), true));
      row.append(card);
    }
    return row;
  }

  // Turbos: locked until forged internals are fitted.
  #turbos() {
    const row = this.#cards(TURBOS, 'turbo');
    // With a turbo on: what it does when you lift.
    if (this.tune.turbo === 'small' || this.tune.turbo === 'big') {
      const wrap = document.createElement('div');
      wrap.append(row, this.#chips('Lift-off', 'bov', [['flutter', 'Flutter'], ['bov', 'Blow-off valve']], this.tune.bov || 'flutter'));
      return wrap;
    }
    if (this.tune.internals !== 'forged') {
      const ids = Object.keys(TURBOS);
      for (const [i, card] of [...row.children].entries()) {
        if (card.classList.contains('sel') || ids[i] === 'none' || ids[i] === 'super') continue; // (a supercharger runs on stock internals)
        card.classList.add('locked');
        const em = card.querySelector('em');
        em.textContent = 'NEEDS FORGED INTERNALS';
        em.className = 'lock';
      }
    }
    return row;
  }

  // Price tag on a card: OWNED, or the price (red when you cannot afford it).
  #tag(el, key, value) {
    const w = this.wallet;
    if (w && String(this.tune[key]) === String(value) && this.cart.has(key)) {
      el.textContent = `${money(w.price(key, value))} · ON YOUR LIST`;
      el.className = 'price';
      return;
    }
    if (!w || !w.price(key, value) || w.owns(key, value)) {
      el.textContent = w && w.price(key, value) ? 'OWNED' : '';
      el.className = 'owned';
      return;
    }
    el.textContent = money(w.price(key, value));
    el.className = w.price(key, value) > w.balance ? 'price pricey' : 'price';
  }

  // A row of small toggle buttons: [[value, label], ...].
  #chips(label, key, options, current = this.tune[key]) {
    const wrap = document.createElement('div');
    wrap.className = 'shop-chips';
    const name = document.createElement('span');
    name.textContent = label;
    const row = document.createElement('div');
    for (const [value, text] of options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      const price = this.wallet && !this.wallet.owns(key, value) ? this.wallet.price(key, value) : 0;
      if (price) {
        const tag = document.createElement('small');
        tag.textContent = money(price);
        b.append(tag);
        if (price > this.wallet.balance) b.classList.add('pricey');
      }
      if (current === value) b.classList.add('sel');
      b.addEventListener('click', () => {
        this.seen[`${key}:${value}`] = value === true ? '' : text;
        this.#change(key, value, true);
      });
      row.append(b);
    }
    wrap.append(name, row);
    return wrap;
  }

  #slider(key, label, min, max, step, show) {
    const el = document.createElement('label');
    el.className = 'shop-slider';
    const name = document.createElement('span');
    name.textContent = label;
    const val = document.createElement('span');
    val.className = 'val';
    const input = document.createElement('input');
    input.type = 'range';
    input.id = `shop-${key}`;
    input.min = min;
    input.max = max;
    input.step = step;
    input.value = this.tune[key];
    val.textContent = show(Number(input.value));
    // The little circular arrow under a changed value puts it back how it was.
    const undo = document.createElement('button');
    undo.type = 'button';
    undo.className = 'shop-undo';
    undo.setAttribute('aria-label', 'Undo');
    undo.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 12a7 7 0 1 0 2-5"/><path d="M5 3v5h5"/></svg>';
    const was = this.before?.[key];
    const sync = () => undo.classList.toggle('on', was !== undefined && Number(input.value) !== Number(was));
    undo.addEventListener('click', (e) => {
      e.preventDefault();
      input.value = was;
      val.textContent = show(Number(was));
      this.#change(key, Number(was));
      this.#readout();
      sync();
    });
    input.addEventListener('input', () => {
      const v = Number(input.value);
      val.textContent = show(v);
      this.#change(key, v);
      this.#readout();
      sync();
    });
    sync();
    el.append(name, val, input, undo);
    return el;
  }

  // The colours the fitted wheel comes in (none shown if it only comes in one).
  #wheelColorChips() {
    const id = this.tune.wheel in WHEELS ? this.tune.wheel : 'bbs';
    const cols = Object.keys(WHEELS[id].colors || {});
    if (cols.length < 2) return [];
    return [this.#chips('Colour', 'wheelColor', cols.map((k) => [k, WHEEL_COLORS[k][0]]), wheelColorOf(id, this.tune.wheelColor))];
  }

  #readout() {
    if (!this.readoutEl) return;
    const t = this.tune;
    const ws = wheelSetup(t);
    const style = { name: wheelName(CAR.id, t.wheel) };
    const run = dynoRun(t);
    const hp = Math.round(run.peakHp.hp);
    const nm = Math.round(run.peakNm.nm);
    this.readoutEl.textContent = `${hp} HP · ${nm} NM · ${Math.round(run.mass).toLocaleString('en-US')} KG · ${style.name} ${ws.rim}"`;
  }

  #tabContent() {
    if (!TABS.some(([id]) => id === this.tab)) this.tab = 'car';
    const t = this.tune;
    const label = { soft: 'Soft', stock: 'Stock', sport: 'Sport', race: 'Race', off: 'None' };
    if (this.tab === 'body') {
      return [
        this.#section('Paint', this.#paint(), ...(t.widebody ? [this.#swatches('flareColor', 'Widebody fenders', true)] : [])),
        this.#section(
          'Livery',
          this.#toggles('Stripes (pick any)', STRIPES),
          ...(liveryOf(t).some((k) => STRIPES.some(([id]) => id === k)) ? [this.#swatches('stripeColor', 'Stripe colour')] : []),
          this.#toggles('Panels (pick any)', TONES),
          ...(liveryOf(t).some((k) => TONES.some(([id]) => id === k)) ? [this.#swatches('toneColor', 'Panel colour')] : []),
          this.#chips('Screen banner', 'banner', BANNERS, t.banner || 'none'),
        ),
        ...(this.damage ? [this.#repair()] : []),
        this.#section(
          'Number boards',
          this.#chips('On the doors', 'numbers', [[false, 'None'], [true, 'Fitted']]),
          ...(t.numbers
            ? [
                this.#slider('number', 'Number', 0, 99, 1, (v) => String(v)),
                this.#slider('numberW', 'Width', 0.2, 0.7, 0.02, (v) => `${Math.round(v * 100)} cm`),
                this.#slider('numberH', 'Height', 0.16, 0.36, 0.02, (v) => `${Math.round(v * 100)} cm`),
              ]
            : []),
        ),
      ];
    }
    if (this.tab === 'kit') {
      const kit = kitParts(CAR.id);
      const lipKit = CAR.id === 'civic';
      const nsx = CAR.id === 'nsx'; // its street kit takes the place of the plain street parts
      const rx7 = CAR.id === 'rx7'; // street parts (lip, skirts, diffuser) and a custom kit (bumpers, skirts)
      // A colour row under each kit piece that's fitted (it starts as the body colour).
      const kitPiece = (v) => v === 'custom' || v === 'track' || v === 'racing' || v === 'touring' || v === 'gtr' || v === 'bm' || v === 'late' || v === 'euro' || v === 'sport' || v === 'mtech2' || v === 'dtm';
      const colour = (on, key) => (on ? [this.#swatches(key, 'Colour', true)] : []);
      const aero = this.#hint(`Downforce at 100 mph: +${aeroOf(t).lb} lb (front +${aeroOf(t).lbFront}, rear +${aeroOf(t).lbRear}). It grows with speed squared: about a third of that at 60 mph.`);
      return [
        // (the Civic's custom front and rear pieces are a lip and a diffuser, not whole bumpers)
        this.#section('Front bumper', this.#chips('Front', 'frontLip', [...LIPS, ...(kit.includes('dtm') ? [['dtm', `DTM bumper +${DOWNFORCE.dtmFront.lb} lb`]] : []), ...(kit.includes('front') ? [['custom', rx7 || nsx ? 'Street lip' : lipKit ? 'Custom lip' : 'Custom bumper']] : []), ...(kit.includes('late') ? [['late', 'Late-model bumper']] : []), ...(kit.includes('euro') ? [['euro', 'Euro bumper']] : []), ...(kit.includes('track') ? [['track', `${rx7 ? 'Custom bumper' : 'Track bumper'} +${DOWNFORCE.trackFront.lb} lb`]] : []), ...(kit.includes('splitter') ? [['track', `M3 GT splitter +${DOWNFORCE.trackFront.lb} lb`]] : []), ...(kit.includes('touring') ? [['touring', `Super Touring bumper +${DOWNFORCE.touringFront.lb} lb`]] : []), ...(kit.includes('gtr') ? [['gtr', `M3 GTR bumper +${DOWNFORCE.gtrFront.lb} lb`]] : []), ...(kit.includes('bm') ? [['bm', 'BM Sports bumper']] : [])], t.frontLip || 'none'), ...colour(kitPiece(t.frontLip) && !(t.frontLip === 'track' && kit.includes('splitter')), 'frontColor'),
          // (the E30's front lip goes under its late-model or Euro bumper only)
          ...(kit.includes('chinLip') && (t.frontLip === 'late' || t.frontLip === 'euro') ? [this.#chips('Front lip', 'chinLip', [[false, 'None'], [true, 'Front lip']], !!t.chinLip)] : [])),
        this.#section('Side skirts', this.#chips('Side skirts', 'sideSkirts', [[false, 'Stock'], ...(kit.includes('sportSide') ? [['sport', 'Sport skirts']] : []), ...(kit.includes('side') ? [['custom', rx7 || nsx ? 'Street kit' : 'Custom']] : []), ...(kit.includes('track') ? [['track', rx7 ? 'Custom' : 'Track']] : []), ...(kit.includes('gtr') ? [['gtr', 'M3 GTR']] : []), ...(kit.includes('bm') ? [['bm', 'BM Sports']] : [])], typeof t.sideSkirts === 'string' ? t.sideSkirts : false), ...colour(kitPiece(t.sideSkirts), 'sideColor')),
        this.#section(lipKit ? 'Rear diffuser' : 'Rear bumper', this.#chips('Rear', 'diffuser', [[false, 'Stock'], ...(kit.includes('rear') ? [['custom', nsx ? 'Street exhaust tips' : rx7 ? 'Street diffuser' : lipKit ? 'Custom diffuser' : 'Custom bumper']] : []), ...(rx7 ? [['track', 'Custom bumper']] : CAR.id === 'f355' ? [['track', 'Track diffuser']] : []), ...(kit.includes('gtr') ? [['gtr', 'M3 GTR bumper']] : []), ...(kit.includes('bm') ? [['bm', 'BM Sports bumper']] : []), ...(kit.includes('euro') ? [['euro', 'Euro bumper']] : [])], kitPiece(t.diffuser) ? t.diffuser : false), ...colour(kitPiece(t.diffuser), 'rearColor'), ...(kit.includes('gtr') ? [this.#hint('The M3 GTR rear bumper moves the exhaust to the side skirts.')] : [])),
        // The E30 wagon's rack and its two spoilers: any of them, or all together.
        ...(kit.includes('roofRack')
          ? [
              this.#section('Roof rack', this.#chips('Roof rack', 'roofRack', [[false, 'None'], [true, 'Roof rack']], !!t.roofRack)),
              this.#section('Spoilers', this.#chips('Upper', 'roofWing', [['none', 'None'], ['custom', 'Upper spoiler']], t.roofWing || 'none'), ...colour(t.roofWing === 'custom', 'roofColor'), this.#chips('Lower', 'lowSpoiler', [[false, 'None'], [true, 'Lower spoiler']], !!t.lowSpoiler), ...colour(!!t.lowSpoiler, 'lowSpoilerColor'), this.#hint('Fit one, or both at once.')),
            ]
          : []),
        ...(kit.includes('roof') && !kit.includes('roofRack') ? [this.#section(CAR.id === 'f355' ? 'Roof' : 'Roof spoiler', this.#chips('Roof spoiler', 'roofWing', [['none', 'None'], ['custom', CAR.id === 'f355' ? 'Roof intake' : 'Roof spoiler']], t.roofWing || 'none'), ...colour(t.roofWing === 'custom', 'roofColor'))] : []),
        ...(kit.includes('lights') ? [this.#section('Headlights', this.#chips('Pop-ups', 'popups', [['stock', 'Stock'], ['sleepy', 'Sleepy']], t.popups || 'stock'))] : []),
        ...(kit.includes('mirrors') ? [this.#section('Mirrors', this.#chips('Mirrors', 'mirrors', [['stock', 'Stock'], ['custom', 'Aero'], ...(kit.includes('track') ? [['racing', 'Racing']] : [])], t.mirrors || 'stock'), ...colour(kitPiece(t.mirrors), 'mirrorColor'))] : []),
        ...(kit.includes('hood') ? [this.#section('Hood', this.#chips('Hood', 'hood', [['stock', 'Stock'], ['custom', nsx ? 'Vented hood' : lipKit ? 'Exhaust hood' : 'Custom']], t.hood || 'stock'), ...colour(t.hood === 'custom', 'hoodColor'))] : []),
        ...(kit.includes('gtr')
          ? [this.#section('Widebody', this.#chips('Widebody', 'widebody', [[false, 'Stock'], ...(CAR.noWidebody ? [] : [[true, 'Fender flares']]), ['gtr', 'M3 GTR widebody'], ...(kit.includes('bm') ? [['bm', 'BM Sports widebody']] : [])], t.widebody || false), ...colour(!!t.widebody, 'flareColor'), this.#hint('To fill the wide arches, move the wheels out: Wheels, Size & fitment, offset.'))]
          : CAR.noWidebody
          ? []
          : [this.#section('Widebody', this.#chips('Widebody', 'widebody', [[false, 'Stock'], [true, 'Fender flares'], ...(kit.includes('fenders') ? [['custom', 'Over fenders']] : [])], t.widebody === 'custom' ? 'custom' : !!t.widebody), ...colour(!!t.widebody, 'flareColor'), this.#hint('Widebody flares sit 60 mm higher with the arches cut back, so you can drop the car 60 mm without the tyres hitting.'))]),
        this.#section(wingsFor(CAR.id).length > 1 ? 'Wing' : 'Downforce', ...(wingsFor(CAR.id).length > 1 ? [this.#chips('Wing', 'wing', wingsFor(CAR.id), t.wing || 'none'), ...colour(kitPiece(t.wing), 'wingColor')] : []), aero, ...(wingsFor(CAR.id).length > 1 ? [this.#hint(`Wings cost a little top speed in drag.${CAR.noWidebody ? ' Fitting a wing takes off the factory one.' : ''}`)] : [])),
        this.#section(
          'Details',
          this.#chips('Tow hook', 'towHook', TOW_HOOKS, t.towHook || 'none'),
          ...(t.towHook && t.towHook !== 'none' ? [this.#swatches('towColor', 'Tow hook colour')] : []),
          this.#chips('Bonnet pins', 'hoodPins', [[false, 'None'], [true, 'Fitted']], !!t.hoodPins),
        ),
      ];
    }
    if (this.tab === 'car') {
      // Your garage: pick the car you drive. Your tuning comes with you.
      const row = document.createElement('div');
      row.className = 'shop-cards';
      const has = (c) => !this.wallet || this.wallet.ownsCar(c.id);
      const add = (name, text, now) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'shop-card' + (now ? ' sel' : '');
        card.innerHTML = '<strong></strong><span></span><em class="owned"></em>';
        card.querySelector('strong').textContent = name;
        card.querySelector('span').textContent = text;
        row.append(card);
        return card;
      };
      const carCard = (c, name = c.name, text = c.blurb) => {
        const owned = has(c);
        const price = owned ? 0 : this.wallet.carPrice(c.id);
        const card = add(name, text, c.id === CAR.id);
        if (!owned) card.classList.add('locked');
        const em = card.querySelector('em');
        em.textContent = c.id === CAR.id ? 'DRIVING' : owned ? (c.family ? 'YOURS' : '') : `BUY ${money(price)}`;
        if (!owned && price > this.wallet.balance) em.classList.add('lock');
        card.addEventListener('click', () => {
          if (c.id === CAR.id) return;
          // (first, whether you want the parts you've put on this one)
          this.#leave(() => {
            // Buying it: you drive it straight away.
            if (!owned && !this.wallet.buyCar(c.id)) {
              this.flashMsg = `Not enough money: the ${c.name} costs ${money(price)}.`;
              this.render();
              return;
            }
            this.onCar?.(c.id);
          });
        });
      };
      // A car with trims: one card, which opens its trims.
      const trims = (family) => Object.values(CARS).filter((c) => c.family === family);
      if (this.family) {
        const back = document.createElement('button');
        back.type = 'button';
        back.className = 'shop-back';
        back.textContent = '◀ ALL CARS';
        back.addEventListener('click', () => {
          this.family = null;
          this.render();
        });
        row.classList.add('trims');
        for (const c of trims(this.family)) carCard(c, c.trim, c.trimNote);
        return [back, this.#section(`${this.family}: pick a trim`, row, this.#hint('Each trim is its own car, with its own parts, paint and builds.'))];
      }
      const shown = new Set();
      for (const c of Object.values(CARS)) {
        if (!c.family) {
          carCard(c);
          continue;
        }
        if (shown.has(c.family)) continue;
        shown.add(c.family);
        const all = trims(c.family);
        const card = add(c.family, all.map((t) => t.trim).join(', '), CAR.family === c.family);
        const left = all.filter((t) => !has(t));
        card.querySelector('em').textContent = CAR.family === c.family ? 'DRIVING ›' : left.length === all.length ? `FROM ${money(Math.min(...all.map((t) => this.wallet.carPrice(t.id))))} ›` : `${all.length} TRIMS ›`;
        card.addEventListener('click', () => {
          this.family = c.family;
          this.render();
        });
      }
      return [this.#section('Your cars', row, this.#hint('Tap a car you own to drive it, or buy one.' + ' Switching car reloads the game. Each car keeps its own parts, paint and builds.'))];
    }
    if (this.tab === 'wheels') {
      return [
        this.#section('Rims', this.#cards(wheelsFor(CAR.id), 'wheel'), ...this.#wheelColorChips()),
        this.#section(
          'Size & fitment',
          this.#chips('Rim size', 'rim', RIM_SIZES.map((r) => [r, `${r}"`])),
          this.#slider('offsetFront', 'Front offset', -20, 85, 5, offset),
          this.#slider('offsetRear', 'Rear offset', -20, 85, 5, offset),
        ),
        this.#section(
          'Tyres',
          this.#cards(TIRES, 'tire'),
          this.#slider('tireWidthFront', 'Front tyre width', -40, 60, 10, (v) => `${wheelSetup({ ...t, tireWidthFront: v }).widthFront} mm${v > 0 ? ' · more front grip' : v < 0 ? ' · less front grip' : ''}`),
          this.#slider('tireWidthRear', 'Rear tyre width', -40, 60, 10, (v) => `${wheelSetup({ ...t, tireWidthRear: v }).widthRear} mm${v > 0 ? ' · more rear grip' : v < 0 ? ' · less rear grip' : ''}`),
          this.#slider('profile', 'Sidewall', 30, 75, 5, (v) => `${v}% · ${v <= 40 ? 'Stretched thin' : v <= 50 ? 'Low profile' : v <= 60 ? 'Sporty' : 'Tall & soft'}`),
          ...(t.tire !== 'semi' && t.tire !== 'race'
            ? [this.#chips('Tyre fit', 'stretch', [[false, 'Normal'], [true, 'Stretched']])]
            : [this.#hint(`Stretched tyres are not made in ${t.tire === 'race' ? 'race slick' : 'semi-slick'}.`)]),
        ),
      ];
    }
    if (this.tab === 'builds') return [this.#builds()];
    if (this.tab === 'dyno') return [this.#dyno()];
    if (this.tab === 'engine') {
      if (this.swapView) return [this.#swapPanel()];
      return [
        this.#section('Engine swap', this.#engineNow(), this.#swapButton()),
        this.#section('Intake', this.#cards(intakesFor(), 'intake')),
        this.#section('Bore', this.#cards(boresFor(), 'bore')),
        this.#section('Cams', this.#cards(CAMS, 'cams')),
        this.#section('Internals', this.#cards(INTERNALS, 'internals')),
        this.#section('Turbo & supercharger', this.#turbos()),
        this.#section('Exhaust', this.#cards(EXHAUSTS, 'exhaust')),
        this.#section('Differential', this.#cards(CAR.drive === 'fwd' ? DIFFS_FWD : DIFFS, 'diff')),
        this.#section('Gearbox', this.#cards(GEARBOXES, 'gearbox')),
      ];
    }
    if (this.tab === 'ecu') {
      const base = CAR.engine.limiterRpm;
      const LIMITER_PACE = ['', 'Lazy bwap', 'Lazy bwap', 'Slow', 'Slow', 'Stock', 'Quick', 'Quick', 'Fast', 'Buzz', 'Race buzz'];
      const POP_PACE = ['', 'Slow burble', 'Slow burble', 'Lazy', 'Lazy', 'Steady', 'Steady', 'Quick', 'Quick', 'Rapid fire', 'Machine gun'];
      return [
        this.#section('ECU', this.#cards(ECUS, 'ecu')),
        ...(t.ecu === 'tuned'
          ? [
              this.#section(
                'Rev limiter',
                this.#slider('revLimit', 'Rev limit', 0, REV_LIMIT_MAX, 50, (v) => `${(base + v).toLocaleString('en-US')} rpm${v ? ` · +${v.toLocaleString('en-US')}` : ''}`),
                this.#slider('limiterSpeed', 'Limiter speed', 1, 10, 1, (v) => LIMITER_PACE[v]),
                this.#hint('Revving past where the engine makes its power holds a gear longer, but the power falls away up there. Limiter speed sets how fast it bounces off the redline.'),
              ),
              this.#section(
                'Pops & bangs',
                this.#slider('popAmount', 'Pops per lift-off', 0, 12, 1, (v) => (v === 0 ? 'None' : `${v}`)),
                this.#slider('popSpeed', 'Pop speed', 1, 10, 1, (v) => POP_PACE[v]),
                this.#chips('Flames', 'flames', [[false, 'Off'], [true, 'On']]),
              ),
            ]
          : [this.#hint('Fit a tuned ECU to raise the rev limit and set the pops and flames.')]),
      ];
    }
    if (this.tab === 'brakes') {
      return [
        this.#section('Brakes', this.#cards(BRAKES, 'brakes'), this.#slider('brakeBias', 'Brake bias', 0.5, 0.8, 0.01, (v) => `${Math.round(v * 100)}% front`)),
        this.#section('Handbrake', this.#cards(HANDBRAKES, 'handbrake')),
        this.#section('Steering angle', this.#cards(ANGLE_KITS, 'angleKit')),
      ];
    }
    // Suspension: only coilovers can be adjusted.
    return [
      this.#section(
        'Dampers',
        this.#chips('Suspension', 'coilovers', [[false, 'Stock'], [true, 'Coilovers']]),
        ...(t.coilovers
          ? [
              this.#slider('rideHeightFront', 'Front ride height', -200, 30, 5, (v) => (v === 0 ? 'Stock' : `${v > 0 ? '+' : ''}${v} mm`)),
              this.#slider('rideHeightRear', 'Rear ride height', -200, 30, 5, (v) => (v === 0 ? 'Stock' : `${v > 0 ? '+' : ''}${v} mm`)),
              this.#slider('springFront', 'Front stiffness', 18000, 90000, 1000, stiffness),
              this.#slider('springRear', 'Rear stiffness', 18000, 90000, 1000, stiffness),
            ]
          : [this.#hint('Stock struts and springs can’t be adjusted. Fit coilovers to set ride height and stiffness.')]),
      ),
      this.#section(
        'Alignment',
        this.#slider('camberFront', 'Front camber', 0, 6, 0.5, (v) => `${deg(v)}${v > 3.5 ? ' · too much' : v >= 2 ? ' · grippy' : ''}`),
        this.#slider('camberRear', 'Rear camber', 0, 6, 0.5, (v) => `${deg(v)}${v > 3.5 ? ' · too much' : v >= 2 ? ' · grippy' : ''}`),
      ),
      this.#section(
        'Sway bars',
        this.#chips('Front bar', 'antiRollFront', Object.entries(SWAY_FRONT).map(([k, v]) => [v, label[k]]), SWAY_FRONT[nearestKey(SWAY_FRONT, t.antiRollFront)]),
        this.#chips('Rear bar', 'antiRollRear', Object.entries(SWAY_REAR).map(([k, v]) => [v, label[k]]), SWAY_REAR[nearestKey(SWAY_REAR, t.antiRollRear)]),
      ),
      this.#section(
        'Strut tower braces',
        this.#chips('Front brace', 'strutFront', [[false, 'None'], [true, 'Fitted']]),
        this.#chips('Rear brace', 'strutRear', [[false, 'None'], [true, 'Fitted']]),
      ),
    ];
  }

  // ---------- Engine swaps ----------
  // What is under the bonnet now.
  #engineNow() {
    const sw = ENGINE_SWAPS[CAR.swap];
    const box = document.createElement('div');
    box.className = 'swap-now';
    box.innerHTML = '<span>Fitted</span><b></b><small></small>';
    box.querySelector('b').textContent = sw ? sw.name : `${CAR.engineName} (factory)`;
    box.querySelector('small').textContent = sw ? `from the ${sw.donor}` : `The ${BASE_CAR.name}'s own engine`;
    return box;
  }

  #swapButton() {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'big swap-open';
    b.textContent = 'ENGINE SWAPS';
    b.addEventListener('click', () => {
      this.swapView = true;
      this.render();
    });
    return b;
  }

  // Every engine you can swap in, with its specs and the car it comes from.
  #swapPanel() {
    const box = this.#section('Engine swaps');
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'swap-back';
    back.textContent = '\u2190 Back to engine parts';
    back.addEventListener('click', () => {
      this.swapView = false;
      this.render();
    });
    box.append(back);
    const fitted = CAR.swap || 'stock';
    const list = document.createElement('div');
    list.className = 'swap-list';
    const stockCard = {
      name: `${BASE_CAR.engineName} (factory)`,
      donor: BASE_CAR.name,
      blurb: BASE_CAR.blurb,
      ready: true,
      factory: true,
    };
    for (const [id, sw] of [['stock', stockCard], ...Object.entries(ENGINE_SWAPS).filter(([, w]) => w.code !== BASE_CAR.engineName)]) {
      const card = document.createElement('div');
      card.className = 'swap-card' + (id === fitted ? ' sel' : '') + (sw.ready ? '' : ' soon');
      const head = document.createElement('div');
      head.className = 'swap-head';
      head.innerHTML = '<strong></strong><em></em>';
      head.querySelector('strong').textContent = sw.name;
      const tag = head.querySelector('em');
      if (id === fitted) {
        tag.textContent = 'FITTED';
        tag.className = 'owned';
      } else if (!sw.ready) {
        tag.textContent = 'COMING SOON';
        tag.className = 'soon';
      } else this.#tag(tag, 'engine', id);
      const donor = document.createElement('div');
      donor.className = 'swap-donor';
      donor.textContent = sw.factory ? `Factory engine of the ${sw.donor}` : `From the ${sw.donor}`;
      card.append(head, donor);
      if (!sw.factory) {
        const specs = document.createElement('dl');
        specs.className = 'swap-specs';
        for (const [k, v] of [
          ['Layout', sw.layout],
          ['Size', sw.displacement],
          ['Air', sw.aspiration],
          ['Power', `${sw.hp} hp @ ${sw.hpRpm.toLocaleString('en-US')}`],
          ['Torque', `${sw.nm} Nm @ ${sw.nmRpm.toLocaleString('en-US')}`],
          ['Redline', `${sw.redline.toLocaleString('en-US')} rpm`],
          ['Weight', `${sw.kg} kg (${sw.kg - BASE_CAR.engineKg >= 0 ? '+' : ''}${sw.kg - BASE_CAR.engineKg} kg vs the ${BASE_CAR.engineName})`],
        ]) {
          const dt = document.createElement('dt');
          dt.textContent = k;
          const dd = document.createElement('dd');
          dd.textContent = v;
          specs.append(dt, dd);
        }
        card.append(specs);
      }
      const p = document.createElement('p');
      p.textContent = sw.blurb;
      card.append(p);
      if (sw.ready && id !== fitted) {
        const go = document.createElement('button');
        go.type = 'button';
        go.className = 'big';
        go.textContent = id === 'stock' ? 'PUT THE FACTORY ENGINE BACK' : 'SWAP IT IN';
        go.addEventListener('click', () => this.#swapTo(id));
        card.append(go);
      }
      list.append(card);
    }
    box.append(list, this.#hint('Swapping the engine reloads the game. Your other parts stay fitted; intake and turbo work on any engine.'));
    return box;
  }

  #swapTo(id) {
    const w = this.wallet;
    if (id !== 'stock' && w && !w.owns('engine', id) && !w.buy('engine', id)) {
      this.flashMsg = `Not enough money: ${money(w.price('engine', id))} needed`;
      this.render();
      return;
    }
    this.tune.engine = id;
    this.onChange();
    this.onEngine?.();
  }

  // A row of colour swatches for a livery colour.
  #swatches(key, label, matchBody = false) {
    const wrap = document.createElement('div');
    wrap.className = 'shop-chips';
    const name = document.createElement('span');
    name.textContent = label;
    const row = document.createElement('div');
    row.className = 'shop-paint shop-paint-mini';
    const cur = (this.tune[key] || (matchBody ? '' : '#111111')).toLowerCase();
    if (matchBody) {
      // First swatch: follow the body colour.
      const b = document.createElement('button');
      b.type = 'button';
      b.title = b.textContent = 'Body';
      b.setAttribute('aria-label', 'Same as body');
      b.className = 'swatch-body';
      b.style.background = this.tune.paint || '#efeee6';
      if (!cur) b.classList.add('sel');
      b.addEventListener('click', () => this.#change(key, '', true));
      row.append(b);
    }
    for (const [nm, hex] of [['Black', '#111111'], ['White', '#f2f2ee'], ...PAINTS.slice(0, 14)]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = nm;
      b.setAttribute('aria-label', nm);
      b.style.background = hex;
      if (cur === hex.toLowerCase()) b.classList.add('sel');
      b.addEventListener('click', () => this.#change(key, hex, true));
      row.append(b);
    }
    wrap.append(name, row);
    return wrap;
  }

  // Livery pieces you can mix: each button turns one on or off.
  #toggles(label, options) {
    const wrap = document.createElement('div');
    wrap.className = 'shop-chips';
    const name = document.createElement('span');
    name.textContent = label;
    const row = document.createElement('div');
    const cur = liveryOf(this.tune);
    for (const [id, text] of options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      if (cur.includes(id)) b.classList.add('sel');
      b.addEventListener('click', () => {
        const now = liveryOf(this.tune);
        this.#change('livery', now.includes(id) ? now.filter((k) => k !== id) : [...now, id], true);
      });
      row.append(b);
    }
    wrap.append(name, row);
    return wrap;
  }

  // A short line of text (upper case as you type).
  #textField(key, label, max, placeholder) {
    const wrap = document.createElement('div');
    wrap.className = 'shop-chips';
    const name = document.createElement('span');
    name.textContent = label;
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = max;
    input.placeholder = placeholder;
    input.className = 'shop-text';
    input.value = this.tune[key] || '';
    input.addEventListener('input', () => {
      input.value = input.value.toUpperCase();
      this.#change(key, input.value);
    });
    wrap.append(name, input);
    return wrap;
  }

  // The body shop: knock out the dents and polish out the scrapes.
  #repair() {
    const d = this.damage;
    const cost = d.repairCost;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'big';
    b.textContent = cost ? `REPAIR ${money(cost)}` : 'NO DAMAGE';
    b.disabled = !cost;
    b.addEventListener('click', () => {
      const w = this.wallet;
      if (w && !w.unlimited && w.money < cost) {
        this.flashMsg = `Not enough money: ${money(cost)} needed`;
        this.render();
        return;
      }
      if (w && !w.unlimited) {
        w.money -= cost;
        w.save();
      }
      d.repair();
      this.onRepair?.();
      this.shownDamage = -1;
      this.#applyCar();
      this.flashMsg = 'Good as new';
      this.render();
    });
    const what = d.dents.length ? `${d.dents.length} dent${d.dents.length > 1 ? 's' : ''} and scrapes` : d.strokes.length ? 'Scrapes in the paint' : 'Straight and clean';
    return this.#section('Body shop', this.#hint(what), b);
  }

  // Plate text: up to 7 letters and numbers, upper case as you type.

  // Paint: period colours plus a picker for anything else.
  #paint() {
    const wrap = document.createElement('div');
    wrap.className = 'shop-paint';
    for (const [name, hex] of PAINTS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = name;
      b.setAttribute('aria-label', name);
      b.style.background = hex;
      if ((this.tune.paint || '').toLowerCase() === hex) b.classList.add('sel');
      b.addEventListener('click', () => this.#change('paint', hex, true));
      wrap.append(b);
    }
    const box0 = document.createElement('div');
    box0.className = 'shop-wheel';
    box0.append(this.#colourWheel());
    const name = PAINTS.find(([, hex]) => hex === (this.tune.paint || '').toLowerCase());
    const p = this.#hint(name ? name[0] : `Custom ${this.tune.paint}`);
    const box = document.createElement('div');
    box.append(wrap, box0, p);
    return box;
  }

  // Colour wheel: tap or drag on the wheel for hue (around) and richness (out from the middle),
  // and the slider underneath for how light or dark the paint is.
  #colourWheel() {
    const [h0, s0, l0] = hexToHsl(this.tune.paint || '#efeee6');
    const state = { h: h0, s: s0, l: l0 };
    const wrap = document.createElement('div');
    wrap.className = 'colour-wheel';
    const c = document.createElement('canvas');
    const size = 150;
    c.width = c.height = size * 2;
    c.style.width = c.style.height = `${size}px`;
    const g = c.getContext('2d');
    const draw = () => {
      const R = size;
      const img = g.createImageData(R * 2, R * 2);
      for (let y = 0; y < R * 2; y++) {
        for (let x = 0; x < R * 2; x++) {
          const dx = x - R;
          const dy = y - R;
          const d = Math.hypot(dx, dy) / R;
          const k = (y * R * 2 + x) * 4;
          if (d > 1) continue;
          const [r, gg, b] = hslToRgb(((Math.atan2(dy, dx) / (2 * Math.PI)) + 1) % 1, d, state.l);
          img.data.set([r, gg, b, 255], k);
        }
      }
      g.putImageData(img, 0, 0);
      // Marker for the current colour.
      const a = state.h * 2 * Math.PI;
      g.lineWidth = 5;
      g.strokeStyle = state.l > 0.55 ? '#000' : '#fff';
      g.beginPath();
      g.arc(R + Math.cos(a) * state.s * R, R + Math.sin(a) * state.s * R, 12, 0, Math.PI * 2);
      g.stroke();
    };
    const apply = () => {
      draw();
      this.#change('paint', hslToHex(state.h, state.s, state.l));
      swatch.style.background = this.tune.paint;
    };
    const pick = (e) => {
      const r = c.getBoundingClientRect();
      const dx = e.clientX - r.left - r.width / 2;
      const dy = e.clientY - r.top - r.height / 2;
      state.h = ((Math.atan2(dy, dx) / (2 * Math.PI)) + 1) % 1;
      state.s = Math.min(1, Math.hypot(dx, dy) / (r.width / 2));
      apply();
    };
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      pick(e);
    });
    c.addEventListener('pointermove', (e) => {
      if (c.hasPointerCapture(e.pointerId)) pick(e);
    });
    const side = document.createElement('div');
    side.className = 'colour-side';
    const swatch = document.createElement('div');
    swatch.className = 'colour-swatch';
    swatch.style.background = this.tune.paint;
    const label = document.createElement('label');
    label.className = 'shop-slider';
    label.innerHTML = '<span>Dark ↔ light</span>';
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = 0.04;
    slider.max = 0.96;
    slider.step = 0.01;
    slider.value = state.l;
    slider.addEventListener('input', () => {
      state.l = Number(slider.value);
      apply();
    });
    label.append(slider);
    side.append(swatch, label);
    wrap.append(c, side);
    draw();
    return wrap;
  }

  // Dyno sheet: torque and power against rpm for this setup, with stock dashed behind it.
  #dyno() {
    const box = this.#section('Dyno');
    const now = dynoRun(this.tune);
    const stock = dynoRun({ ...TUNABLE_DEFAULTS, torque: this.tune.torque }, BASE_CAR.engine);
    const c = document.createElement('canvas');
    c.className = 'shop-dyno';
    box.append(c);
    const stats = document.createElement('div');
    stats.className = 'dyno-stats';
    const kgPerHp = now.mass / now.peakHp.hp;
    for (const [k, v] of [
      ['Power', `${Math.round(now.peakHp.hp)} hp @ ${now.peakHp.rpm}`],
      ['Torque', `${Math.round(now.peakNm.nm)} Nm @ ${now.peakNm.rpm}`],
      ['Weight', `${now.mass} kg`],
      ['kg / hp', kgPerHp.toFixed(1)],
      ['Downforce @ 100 mph', aeroOf(this.tune).lb ? `+${aeroOf(this.tune).lb} lb` : 'Stock'],
    ]) {
      const d = document.createElement('div');
      d.innerHTML = '<span></span><b></b>';
      d.querySelector('span').textContent = k;
      d.querySelector('b').textContent = v;
      stats.append(d);
    }
    // A pull on the rollers: the car runs up through the revs, flat out, and the graph draws as
    // it goes, over your last pull (dotted) so you can see what the last change did.
    const last = loadLastPull(CAR.id);
    const run = document.createElement('button');
    run.type = 'button';
    run.className = 'dyno-run';
    run.textContent = 'RUN DYNO';
    const result = document.createElement('div');
    result.className = 'dyno-result';
    if (last) result.textContent = `Last pull: ${Math.round(last.peakHp.hp)} hp, ${Math.round(last.peakNm.nm)} Nm`;
    run.addEventListener('click', () => {
      if (this.pull) return;
      this.onRev?.();
      const top = now.pts.at(-1).rpm;
      this.pull = { t: 0, dur: 2.2 + (top - 1500) / 2400, from: 1500, top, rpm: 1500, now, stock, last, canvas: c, result, button: run };
      run.disabled = true;
      result.textContent = 'Pulling...';
    });
    box.append(stats, run, result, this.#hint(`Dashed: stock (${Math.round(stock.peakHp.hp)} hp, ${Math.round(stock.peakNm.nm)} Nm). Dotted: your last pull. Turbo curves show full boost; on the road it takes a moment to build.`));
    requestAnimationFrame(() => this.#drawDyno(c, now, stock, last));
    return box;
  }

  // The dyno pull, each frame: revs climb, the drive wheels spin on the rollers, the graph draws.
  #stepPull(dt) {
    const P = this.pull;
    if (!P) return;
    P.t += dt;
    const k = Math.min(1, P.t / P.dur);
    P.rpm = P.from + (P.top - P.from) * k * (0.65 + 0.35 * k); // (quicker as it builds)
    const fwd = CAR.drive === 'fwd';
    for (const w of this.fake.wheels) if (w.front === fwd) w.angle -= ((P.rpm / 60) * 2 * Math.PI * dt) / 3.6;
    this.car.syncWheels(this.fake);
    if (P.canvas.isConnected) this.#drawDyno(P.canvas, P.now, P.stock, P.last, P.rpm);
    if (k >= 1) {
      const n = P.now;
      const d = P.last ? Math.round(n.peakHp.hp - P.last.peakHp.hp) : null;
      P.result.textContent =
        `${Math.round(n.peakHp.hp)} hp @ ${n.peakHp.rpm}, ${Math.round(n.peakNm.nm)} Nm @ ${n.peakNm.rpm}` +
        (d == null ? '' : d === 0 ? ' (same as last pull)' : ` (${d > 0 ? '+' : ''}${d} hp vs last pull)`);
      saveLastPull(CAR.id, n);
      P.button.disabled = false;
      this.pull = null;
    }
  }

  #drawDyno(c, now, stock, last = null, upTo = Infinity) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = c.clientWidth || 400;
    const H = c.clientHeight || 200;
    c.width = W * dpr;
    c.height = H * dpr;
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = 'rgba(6,6,8,0.85)';
    g.fillRect(0, 0, W, H);
    const pad = { l: 34, r: 34, t: 10, b: 22 };
    const maxNm = Math.max(200, ...now.pts.map((p) => p.nm)) * 1.1;
    const maxHp = Math.max(160, ...now.pts.map((p) => p.hp)) * 1.1;
    const maxRpm = Math.ceil(Math.max(now.pts.at(-1).rpm, stock.pts.at(-1).rpm) / 1000) * 1000;
    const X = (rpm) => pad.l + ((rpm - 1000) / (maxRpm - 1000)) * (W - pad.l - pad.r);
    const Yn = (nm) => H - pad.b - (nm / maxNm) * (H - pad.t - pad.b);
    const Yh = (hp) => H - pad.b - (hp / maxHp) * (H - pad.t - pad.b);
    g.strokeStyle = 'rgba(255,255,255,0.08)';
    g.lineWidth = 1;
    g.font = "14px 'VT323', monospace";
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.textAlign = 'center';
    for (let rpm = 1000; rpm <= maxRpm; rpm += 1000) {
      g.beginPath();
      g.moveTo(X(rpm), pad.t);
      g.lineTo(X(rpm), H - pad.b);
      g.stroke();
      g.fillText(String(rpm / 1000), X(rpm), H - 6);
    }
    const line = (pts, y, color, dash, blur) => {
      g.setLineDash(dash);
      g.strokeStyle = color;
      g.lineWidth = 2.2;
      g.shadowColor = color;
      g.shadowBlur = blur;
      g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(X(p.rpm), y(p)) : g.moveTo(X(p.rpm), y(p))));
      g.stroke();
      g.shadowBlur = 0;
      g.setLineDash([]);
    };
    line(stock.pts, (p) => Yn(p.nm), 'rgba(120,200,255,0.45)', [5, 4], 0);
    line(stock.pts, (p) => Yh(p.hp), 'rgba(255,170,90,0.45)', [5, 4], 0);
    if (last?.pts) {
      line(last.pts, (p) => Yn(p.nm), 'rgba(120,200,255,0.7)', [1.5, 3], 0);
      line(last.pts, (p) => Yh(p.hp), 'rgba(255,170,90,0.7)', [1.5, 3], 0);
    }
    const shown = now.pts.filter((p) => p.rpm <= upTo);
    if (shown.length > 1) {
      line(shown, (p) => Yn(p.nm), '#78c8ff', [], 6);
      line(shown, (p) => Yh(p.hp), '#ff8c1a', [], 8);
    }
    if (upTo < Infinity) {
      // The needle: where the pull is now.
      g.strokeStyle = 'rgba(255,255,255,0.6)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(X(upTo), pad.t);
      g.lineTo(X(upTo), H - pad.b);
      g.stroke();
    }
    g.textAlign = 'left';
    g.fillStyle = '#78c8ff';
    g.fillText('Nm', 4, pad.t + 10);
    g.textAlign = 'right';
    g.fillStyle = '#ff8c1a';
    g.fillText('HP', W - 4, pad.t + 10);
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.textAlign = 'center';
    g.fillText('RPM x1000', W / 2, pad.t + 10);
  }

  // Three named build slots: save the current setup into one, or load one back.
  #builds() {
    const slots = loadBuilds();
    const box = this.#section('Saved builds');
    box.append(this.#hint('Save up to three setups with your own names, and swap between them any time.'));
    slots.forEach((slot, i) => {
      const row = document.createElement('div');
      row.className = 'build-slot' + (slot ? '' : ' empty');
      const name = document.createElement('input');
      name.type = 'text';
      name.maxLength = 20;
      name.placeholder = `Build ${i + 1}`;
      name.value = slot?.name ?? '';
      name.setAttribute('aria-label', `Name for build ${i + 1}`);
      name.addEventListener('change', () => {
        const all = loadBuilds();
        if (all[i]) {
          all[i].name = name.value.trim() || `Build ${i + 1}`;
          saveBuilds(all);
        }
      });
      const info = document.createElement('span');
      info.className = 'build-info';
      if (slot) {
        const t = slot.tune || {};
        const ws = wheelSetup({ ...TUNABLE_DEFAULTS, ...t });
        info.textContent = `${wheelName(CAR.id, t.wheel)} ${ws.rim}" · ${(TIRES[t.tire] || TIRES.street).name} · ${((CAR.drive === 'fwd' ? DIFFS_FWD : DIFFS)[t.diff] || DIFFS.lsd).name} · ${(EXHAUSTS[t.exhaust] || EXHAUSTS.stock).name} exhaust`;
      } else info.textContent = 'Empty slot';
      const save = document.createElement('button');
      save.type = 'button';
      save.textContent = slot ? 'SAVE OVER' : 'SAVE';
      save.addEventListener('click', () => {
        const all = loadBuilds();
        const tune = {};
        for (const k of SHOP_KEYS) tune[k] = this.tune[k];
        all[i] = { name: name.value.trim() || `Build ${i + 1}`, tune };
        saveBuilds(all);
        this.flash = `Saved "${all[i].name}"`;
        this.render();
      });
      const load = document.createElement('button');
      load.type = 'button';
      load.textContent = 'LOAD';
      load.disabled = !slot;
      load.addEventListener('click', () => {
        const b = loadBuilds()[i];
        if (!b) return;
        for (const k of SHOP_KEYS) {
          const v = b.tune?.[k] ?? TUNABLE_DEFAULTS[k];
          this.tune[k] = v;
        }
        // A turbo needs forged internals: builds saved before internals existed get them.
        if (this.tune.turbo && this.tune.turbo !== 'none' && this.tune.turbo !== 'super' && this.tune.internals !== 'forged') {
          if (b.tune && !('internals' in b.tune)) this.tune.internals = 'forged';
          else this.tune.turbo = 'none';
        }
        this.cart.settle();
        const missing = this.cart.items.length; // (parts you don't own go on your list)
        this.#applyCar();
        this.onChange();
        this.flash = missing ? `Loaded "${b.name}": ${missing} part${missing > 1 ? 's' : ''} to buy` : `Loaded "${b.name}"`;
        this.render();
      });
      const btns = document.createElement('div');
      btns.className = 'build-btns';
      btns.append(save, load);
      row.append(name, info, btns);
      box.append(row);
    });
    if (this.flash) {
      box.append(this.#hint(this.flash));
      this.flash = '';
    }
    return box;
  }

  #hint(text) {
    const p = document.createElement('p');
    p.className = 'shop-hint';
    p.textContent = text;
    return p;
  }

  render() {
    const el = this.el;
    // Keep your place in the list when an option redraws it (only a new tab starts at the top).
    const keep = this.lastTab === this.tab ? [...el.querySelectorAll('.shop-body, .shop-panel')].map((n) => n.scrollTop) : null;
    this.lastTab = this.tab;
    el.innerHTML = '';

    // The workshop view: drag to walk round the car, pinch (or scroll) to step in and out.
    const stage = document.createElement('div');
    stage.className = 'shop-stage';
    const pts = new Map();
    let pinch = 0;
    stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.shop-rev')) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      stage.setPointerCapture(e.pointerId);
      this.dragging = true;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = Math.hypot(a[0] - b[0], a[1] - b[1]);
      }
    });
    stage.addEventListener('pointermove', (e) => {
      const last = pts.get(e.pointerId);
      if (!last) return;
      const now = [e.clientX, e.clientY];
      pts.set(e.pointerId, now);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch > 0) this.dist = Math.max(3, Math.min(9, this.dist * (pinch / d)));
        pinch = d;
        return;
      }
      this.yaw -= (now[0] - last[0]) * 0.008;
      this.pitch = Math.max(-0.12, Math.min(1.1, this.pitch + (now[1] - last[1]) * 0.006));
    });
    const up = (e) => {
      pts.delete(e.pointerId);
      pinch = 0;
      this.dragging = pts.size > 0;
    };
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    stage.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.dist = Math.max(3, Math.min(9, this.dist * (1 + Math.sign(e.deltaY) * 0.08)));
      },
      { passive: false },
    );
    // Hold to rev the engine.
    const rev = document.createElement('button');
    rev.type = 'button';
    rev.className = 'shop-rev';
    rev.setAttribute('aria-label', 'Hold to rev the engine');
    rev.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 22a11 11 0 1 1 22 0" /><path d="M16 22l6-8" /><circle cx="16" cy="22" r="2" /></svg><span>REV</span>';
    const revOn = (e) => {
      e.preventDefault();
      rev.setPointerCapture?.(e.pointerId);
      this.revHeld = true;
      rev.classList.add('on');
      this.onRev?.();
    };
    const revOff = () => {
      this.revHeld = false;
      rev.classList.remove('on');
    };
    rev.addEventListener('pointerdown', revOn);
    rev.addEventListener('pointerup', revOff);
    rev.addEventListener('pointercancel', revOff);
    rev.addEventListener('lostpointercapture', revOff);
    rev.addEventListener('contextmenu', (e) => e.preventDefault());
    stage.append(rev);
    const title = document.createElement('div');
    title.className = 'shop-car';
    title.innerHTML = '<span>TUNING</span><b></b>';
    title.querySelector('b').textContent = CAR.name;
    this.readoutEl = document.createElement('div');
    this.readoutEl.className = 'shop-readout';
    // Left: a column of category icons, and Exit at the bottom.
    const rail = document.createElement('div');
    rail.className = 'shop-rail';
    for (const [id, name] of TABS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = name;
      b.setAttribute('aria-label', name);
      // Line icons (redrawn from the hand-drawn set: same weight, round ends).
      b.innerHTML = PIXEL_ICONS[id] ? `<svg class="pixel" viewBox="0 0 32 32" shape-rendering="crispEdges"><path d="${PIXEL_ICONS[id]}"/></svg>` : `<svg viewBox="0 0 24 24">${ICONS[id] || ''}</svg>`;
      if (this.tab === id) b.classList.add('sel');
      b.addEventListener('click', () => {
        this.tab = id;
        this.swapView = false;
        this.page = null;
        this.family = null;
        this.render();
      });
      rail.append(b);
    }
    const exit = document.createElement('button');
    exit.type = 'button';
    exit.className = 'shop-exit';
    exit.textContent = 'EXIT';
    exit.addEventListener('click', () => this.#leave(() => this.close()));
    rail.append(exit);
    stage.append(title, rail, this.readoutEl);
    this.#readout();

    // Right: the parts and settings of the chosen category.
    const panel = document.createElement('div');
    panel.className = 'shop-panel';
    const head = document.createElement('div');
    head.className = 'shop-head';
    head.innerHTML = '<h2></h2><span class="shop-money"></span>';
    head.querySelector('h2').textContent = (TABS.find(([id]) => id === this.tab) || TABS[0])[1] + (this.page?.tab === this.tab ? ` › ${this.page.title}` : '');
    if (this.wallet) head.querySelector('.shop-money').textContent = money(this.wallet.balance);
    const body = document.createElement('div');
    body.className = 'shop-body';
    if (this.flashMsg) {
      const note = document.createElement('p');
      note.className = 'shop-flash' + (this.flashMsg.startsWith('Not') ? ' bad' : '');
      note.textContent = this.flashMsg;
      body.append(note);
      this.flashMsg = '';
    }
    body.append(...this.#partsPages(this.#tabContent()));
    panel.append(head, body);
    // The parts you've put on and not paid for: buy them all at once.
    const items = this.cart.items;
    if (items.length) {
      const buy = document.createElement('button');
      buy.type = 'button';
      buy.className = 'shop-buy' + (this.cart.short > 0 ? ' short' : '');
      buy.innerHTML = '<span></span><b></b>';
      buy.querySelector('span').textContent = `BUY ${items.length} PART${items.length > 1 ? 'S' : ''}`;
      buy.querySelector('b').textContent = money(this.cart.total);
      buy.addEventListener('click', () => {
        this.checkout = {};
        this.render();
      });
      panel.append(buy);
    }
    el.append(stage, panel);
    if (this.checkout) el.append(this.#checkout());
    if (keep) [...el.querySelectorAll('.shop-body, .shop-panel')].forEach((n, k) => (n.scrollTop = keep[k] ?? 0));
  }
}
