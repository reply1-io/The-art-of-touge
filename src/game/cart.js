// The parts you've put on in the tuning shop but not paid for yet. Any part can be tried on the car
// for free; what isn't yours goes on this list, to buy all at once or slide off again. Until it's
// bought it is never saved, so leaving the game leaves the car on the parts you own.
import { PRICES } from './wallet.js';

const needsForged = (turbo) => turbo === 'small' || turbo === 'big';

export class Cart {
  constructor(tune, wallet) {
    this.tune = tune;
    this.wallet = wallet;
    this.start();
  }

  // What's on the car now is where unpaid parts go back to.
  start() {
    this.paid = { ...this.tune };
  }

  #unpaid(key) {
    const v = this.tune[key];
    return key in PRICES && String(v) !== String(this.paid[key]) && !!this.wallet && !this.wallet.owns(key, v);
  }

  // [{ key, value, price }], in the order the shop sells them.
  get items() {
    return Object.keys(PRICES)
      .filter((k) => this.#unpaid(k))
      .map((key) => ({ key, value: this.tune[key], price: this.wallet.price(key, this.tune[key]) }));
  }
  has(key) {
    return this.#unpaid(key);
  }
  get total() {
    return this.items.reduce((n, i) => n + i.price, 0);
  }
  get short() {
    return Math.max(0, this.total - (this.wallet?.balance ?? Infinity));
  }

  // After any change: what's yours (or free) is settled; parts that need another part follow it.
  // Returns true if a turbo had to come off.
  settle() {
    let off = false;
    if (needsForged(this.tune.turbo) && this.tune.internals !== 'forged') {
      this.tune.turbo = 'none'; // stock internals can't hold boost
      off = true;
    }
    if (!needsForged(this.tune.turbo) && this.#unpaid('bov')) this.tune.bov = this.paid.bov;
    for (const k of Object.keys(this.tune)) if (!this.#unpaid(k)) this.paid[k] = this.tune[k];
    return off;
  }

  remove(key) {
    if (this.#unpaid(key)) this.tune[key] = this.paid[key];
    return this.settle();
  }
  clear() {
    for (const { key } of this.items) this.tune[key] = this.paid[key];
    return this.settle();
  }

  // Pay for everything on the list, or nothing. Returns what was bought, or null.
  buy() {
    const items = this.items;
    if (this.short > 0) return null;
    for (const { key, value } of items) this.wallet.buy(key, value);
    this.settle();
    return items;
  }

  // The setup to save: only parts that are paid for.
  toSave() {
    const out = { ...this.tune };
    for (const { key } of this.items) out[key] = this.paid[key];
    if (needsForged(out.turbo) && out.internals !== 'forged') out.turbo = 'none';
    return out;
  }
}
