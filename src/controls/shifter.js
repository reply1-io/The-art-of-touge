// On-screen sequential shifter: two tap buttons, up and down, one gear at a time:
//
//   R  <-  N  <-  1  ->  2  ->  ...  ->  top gear
//
// Or, with the drag style, a knob: push it up a full throw for the next gear up, pull it down for
// the next gear down; it springs back to the middle. A short shifter makes each throw 40% shorter.
//
// Each tap asks the gearbox for the next gear (so a manual still needs the clutch, and reverse only
// goes in near standstill). If it won't go in, the button flashes red for a moment.

export class Shifter {
  // onGear(gear) -> boolean: ask the gearbox for a gear (0 = neutral, -1 = reverse); false means it
  // grinds. topGear() -> the highest gear.
  constructor(root, onGear, topGear = () => 5) {
    this.root = root;
    this.onGear = onGear;
    this.topGear = topGear;
    this.gear = 0;
    this.mode = 'tap';
    this.up = root.querySelector('#shift-up');
    this.down = root.querySelector('#shift-down');
    this.readout = root.querySelector('#shift-gear');
    this.throwScale = () => 1; // 0.6 with a short shifter
    this.#buildKnob();
    for (const [btn, dir] of [
      [this.up, 1],
      [this.down, -1],
    ]) {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btn.classList.add('on');
        this.shift(dir, btn);
      });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(ev, () => btn.classList.remove('on'));
    }
    this.#show();
  }

  // One gear up (+1) or down (-1).
  shift(dir, btn = dir > 0 ? this.up : this.down) {
    const top = this.topGear();
    const next = Math.max(-1, Math.min(top, this.gear + dir));
    if (next === this.gear) return false;
    if (this.onGear(next)) {
      this.setGear(next);
      return true;
    }
    // Grind: the button flashes.
    btn.classList.add('grind');
    setTimeout(() => btn.classList.remove('grind'), 220);
    return false;
  }

  // Show a gear (after a reset or a keyboard shift).
  setGear(gear) {
    this.gear = gear;
    this.#show();
  }

  // 'tap' (up / down buttons) or 'drag' (the knob).
  setMode(mode) {
    this.mode = mode === 'drag' ? 'drag' : 'tap';
    this.root.dataset.style = this.mode;
  }

  // A full throw in screen pixels.
  get throwPx() {
    return Math.max(40, Math.min(110, window.innerHeight * 0.17)) * this.throwScale();
  }

  #buildKnob() {
    const gate = document.createElement('div');
    gate.className = 'shift-gate';
    gate.innerHTML = '<span class="shift-mark up">+</span><div class="shift-knob"></div><span class="shift-mark down">−</span>';
    this.root.append(gate);
    this.gate = gate;
    this.knob = gate.querySelector('.shift-knob');
    let id = null;
    let y0 = 0;
    let done = false;
    const place = (dy) => {
      this.knob.style.transform = `translateY(${-dy}px)`;
    };
    gate.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      id = e.pointerId;
      y0 = e.clientY;
      done = false;
      gate.setPointerCapture?.(id);
      gate.classList.add('held');
      this.knob.style.transition = 'none';
    });
    gate.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const T = this.throwPx;
      const dy = Math.max(-T, Math.min(T, y0 - e.clientY)); // up is positive
      place(done ? Math.sign(dy) * T : dy);
      // A full throw changes gear once; bring the knob back to the middle for the next one.
      if (!done && Math.abs(dy) >= T) {
        done = true;
        const ok = this.shift(dy > 0 ? 1 : -1, gate);
        if (!ok) place(0);
      }
      if (done && Math.abs(y0 - e.clientY) < T * 0.25) done = false;
    });
    const release = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      gate.classList.remove('held');
      this.knob.style.transition = 'transform 0.12s ease-out';
      place(0);
    };
    for (const ev of ['pointerup', 'pointercancel']) gate.addEventListener(ev, release);
  }

  #show() {
    if (this.readout) this.readout.textContent = this.gear === -1 ? 'R' : this.gear === 0 ? 'N' : String(this.gear);
  }
}
