// Money and owned parts. Prices are rough real-world averages for E30 parts, in US dollars (parts
// plus fitting). Cosmetic tweaks (paint, plate, number boards, alignment, offset and coilover
// settings) are free; buying the hardware is what costs.
import { TUNABLE_DEFAULTS } from '../config.js';

const KEY = 'touge.wallet.v2';
export const START_MONEY = 0;
// What each car costs. You pick one to start with for free; the rest you buy. (Cars you build
// in the Car Builder are yours already.)
export const CAR_PRICES = { civic: 2500, e30: 3500, e30it: 15000, s13: 6000, e36: 7000, e36it: 7500, rx7: 8000, e36m3: 20000, e30m3: 65000, nsx: 80000, f355: 100000 };
// The cars you can pick from to start.
export const STARTERS = ['e30', 'civic', 's13'];

// key -> option value -> price. Anything not listed is free; the stock option is always owned.
export const PRICES = {
  engine: { stock: 0 },
  tire: { drift: 360, stock: 0, street: 640, semi: 1100, race: 2400 },
  frontLip: { none: 0, street: 220, custom: 520, splitter: 650, track: 950, touring: 1300, gtr: 1600, bm: 1400, late: 450, euro: 400, dtm: 1100 },
  sideSkirts: { false: 0, street: 160, custom: 380, true: 320, track: 480, gtr: 700, bm: 600 , sport: 550 },
  diffuser: { false: 0, custom: 480, true: 480, track: 850, gtr: 1200, bm: 1000, euro: 400 },
  roofWing: { none: 0, custom: 260 },
  popups: { stock: 0, sleepy: 150 },
  wing: { none: 0, ducktail: 260, sport: 300, mtech2: 650, custom: 750, gt: 900, huge: 1400, track: 950, touring: 1100, gtr: 1300, dtm: 950 },
  hood: { stock: 0, custom: 450 },
  mirrors: { stock: 0, custom: 180, racing: 140 },
  towHook: { none: 0, front: 40, both: 70 },
  chinLip: { false: 0, true: 250 },
  roofRack: { false: 0, true: 320 },
  lowSpoiler: { false: 0, true: 240 },
  hoodPins: { false: 0, true: 60 },
  widebody: { false: 0, true: 1800, custom: 1500, gtr: 3500, bm: 2800 },
  diff: { open: 150, lsd: 0, welded: 250 },
  wheel: { bbs: 0, teardrop: 0, mdouble: 1200, mds2: 1400, mstar: 1800, mcontour: 900, touring: 3000, bottlecap: 400, watanabe: 1600, te37: 2200, rpf1: 1500, e88: 3200 },
  rim: { 14: 0, 15: 350, 16: 600, 17: 850, 18: 1100, 19: 1400, 20: 1800 },
  stretch: { false: 0, true: 120 },
  exhaust: { stock: 0, street: 650, race: 1100 },
  intake: { stock: 0, pod: 120, itb: 2800 },
  internals: { stock: 0, forged: 2500 },
  ecu: { stock: 0, tuned: 1800 },
  turbo: { none: 0, small: 3500, big: 5500, super: 4800 },
  bore: { stock: 0, big: 4500 },
  cams: { stock: 0, street: 900, track: 1900 },
  bov: { flutter: 0, bov: 220 },
  clutch: { stock: 0, sport: 450, race: 900 },
  gearbox: { stock: 0, close: 1600, sequential: 5400 },
  finalDrive: { 3.46: 500, 3.64: 500, 3.73: 0, 3.91: 500, 4.1: 500, 4.27: 500, 4.45: 500 },
  coilovers: { false: 0, true: 1200 },
  antiRollFront: { 7000: 120, 14000: 0, 22000: 180, 32000: 260 },
  antiRollRear: { 0: 60, 7000: 0, 14000: 160, 22000: 230 },
  strutFront: { false: 0, true: 150 },
  strutRear: { false: 0, true: 130 },
  brakes: { stock: 0, bbk: 2400 },
  handbrake: { stock: 0, hydro: 280 },
  angleKit: { stock: 0, kit: 650, full: 1300 },
  weight: { stock: 0, light: 200, stripped: 1500 },
  seats: { stock: 0, bucket: 900 },
  numbers: { false: 0, true: 40 },
};

export const money = (n) => (n === Infinity ? '$∞' : '$' + Math.round(n).toLocaleString('en-US'));

export class Wallet {
  constructor(tune, carId = 'e30', carDefaults = {}) {
    this.carId = carId;
    this.carDefaults = carDefaults; // (a car's own stock parts are free too)
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(KEY));
    } catch {
      saved = null;
    }
    if (saved && typeof saved.money === 'number') {
      this.money = saved.money;
      this.owned = new Set(saved.owned || []);
      this.cars = new Set(saved.cars || []);
      // The Honda RC30 motorcycle was taken out of the game: its $45,000 comes back.
      if (this.cars.delete('rc30')) {
        this.money += 45000;
        this.save();
      }
    } else {
      // A fresh start: no money, no parts and no car yet (you pick one).
      this.money = START_MONEY;
      this.owned = new Set();
      this.cars = new Set();
      this.save();
    }
    void tune;
    this.onChange = () => {};
  }

  // Unlimited money: everything is affordable and buying costs nothing (your real balance is kept).
  setUnlimited(on) {
    this.unlimited = !!on;
    this.onChange?.();
  }

  get balance() {
    return this.unlimited ? Infinity : this.money;
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ money: this.money, owned: [...this.owned], cars: [...this.cars] }));
    } catch {
      // Private browsing: progress lasts for this visit only.
    }
    this.onChange?.();
  }

  price(key, value) {
    return PRICES[key]?.[String(value)] ?? 0;
  }

  owns(key, value) {
    if (!PRICES[key]) return true;
    if (String({ ...TUNABLE_DEFAULTS, ...this.carDefaults }[key]) === String(value)) return true;
    return this.price(key, value) === 0 || this.owned.has(this.#part(key, value));
  }

  // Parts belong to the car they were bought for.
  #part(key, value) {
    return `${this.carId}|${key}:${value}`;
  }

  // ---- Cars ----
  get picked() {
    return this.cars.size > 0;
  }
  ownsCar(id) {
    return this.cars.has(id) || !(id in CAR_PRICES);
  }
  carPrice(id) {
    return CAR_PRICES[id] ?? 0;
  }
  // The free first car.
  pickStarter(id) {
    this.cars.add(id);
    this.save();
  }
  buyCar(id) {
    if (this.ownsCar(id)) return true;
    const p = this.carPrice(id);
    if (!this.unlimited) {
      if (this.money < p) return false;
      this.money -= p;
    }
    this.cars.add(id);
    this.save();
    return true;
  }

  // Buy a part. Returns true if it is now owned.
  buy(key, value) {
    if (this.owns(key, value)) return true;
    const p = this.price(key, value);
    if (this.unlimited) {
      this.owned.add(this.#part(key, value));
      this.save();
      return true;
    }
    if (this.money < p) return false;
    this.money -= p;
    this.owned.add(this.#part(key, value));
    this.save();
    return true;
  }

  earn(amount) {
    this.money += Math.max(0, Math.round(amount));
    this.save();
  }
}
