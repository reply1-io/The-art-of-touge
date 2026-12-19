// Touch controls (primary) and keyboard (desktop testing), merged into one input state.
//
// Touch: steer with the left / right buttons (or drag the slider, relative to where your thumb
// lands); GAS, BRAKE and HANDBRAKE are simple on/off buttons; hold CLUTCH for clutch in.
// Keyboard: arrows or WASD, Space handbrake, Shift clutch, 1-5 gears, R reverse, N neutral,
// E start engine, C camera, Esc pause, Backspace reset, ` tuning panel.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export class Input {
  constructor(root) {
    this.root = root;
    this.held = new Map(); // pointerId -> button id
    this.keys = new Set();
    this.steerTarget = 0;
    this.steerValue = 0;
    this.steerPointer = null;
    this.steerStart = 0;
    this.events = []; // one-shot actions: { type: 'gear', gear } | { type: 'start' } | ...

    this.steerEl = root.querySelector('#steer');
    this.knobEl = root.querySelector('#steer-knob');
    this.steerEl.addEventListener('pointerdown', (e) => this.#steerDown(e));
    this.steerEl.addEventListener('pointermove', (e) => this.#steerMove(e));
    this.steerEl.addEventListener('pointerup', (e) => this.#steerUp(e));
    this.steerEl.addEventListener('pointercancel', (e) => this.#steerUp(e));

    // The motorcycle's stick: a circle; x leans the bike, y moves the rider's weight.
    this.stick = { x: 0, y: 0, pointer: null };
    this.riderY = 0;
    this.stickEl = root.querySelector('#stick');
    this.stickKnob = root.querySelector('#stick-knob');
    if (this.stickEl) {
      const move = (e) => {
        const ring = root.querySelector('#stick-ring').getBoundingClientRect();
        const r = ring.width / 2;
        let x = (e.clientX - (ring.left + r)) / r;
        let y = -(e.clientY - (ring.top + r)) / r;
        const m = Math.hypot(x, y);
        if (m > 1) {
          x /= m;
          y /= m;
        }
        this.stick.x = x;
        this.stick.y = y;
      };
      this.stickEl.addEventListener('pointerdown', (e) => {
        if (this.stick.pointer !== null) return;
        e.preventDefault();
        this.stick.pointer = e.pointerId;
        try {
          this.stickEl.setPointerCapture(e.pointerId);
        } catch {
          // Synthetic pointers cannot be captured.
        }
        move(e);
      });
      this.stickEl.addEventListener('pointermove', (e) => {
        if (e.pointerId === this.stick.pointer) move(e);
      });
      const up = (e) => {
        if (e.pointerId !== this.stick.pointer) return;
        this.stick.pointer = null;
        this.stick.x = this.stick.y = 0;
      };
      this.stickEl.addEventListener('pointerup', up);
      this.stickEl.addEventListener('pointercancel', up);
    }

    for (const id of ['gas', 'brake', 'handbrake', 'clutch', 'left', 'right']) {
      const el = root.querySelector(`#${id}`);
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          // Synthetic pointers cannot be captured.
        }
        this.held.set(e.pointerId, id);
        el.classList.add('on');
      });
      const up = (e) => {
        if (this.held.get(e.pointerId) !== id) return;
        this.held.delete(e.pointerId);
        if (![...this.held.values()].includes(id)) el.classList.remove('on');
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    root.querySelector('#start').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.events.push({ type: 'start' });
    });
    for (const b of root.querySelectorAll('#dr [data-drive]')) {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.events.push({ type: 'drive', drive: b.dataset.drive });
      });
    }

    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.target instanceof HTMLInputElement) return;
      this.keys.add(e.code);
      const gearKeys = { Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Digit5: 5, KeyR: -1, KeyN: 0, Digit0: 0 };
      if (e.code in gearKeys) this.events.push({ type: 'gear', gear: gearKeys[e.code] });
      if (e.code === 'KeyE') this.events.push({ type: 'start' });
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.releaseAll());
  }

  releaseAll() {
    this.keys.clear();
    this.held.clear();
    this.steerPointer = null;
    this.steerTarget = 0;
    if (this.stick) {
      this.stick.pointer = null;
      this.stick.x = this.stick.y = 0;
    }
    for (const el of this.root.querySelectorAll('.btn.on')) el.classList.remove('on');
  }

  #steerDown(e) {
    if (this.steerPointer !== null) return;
    e.preventDefault();
    this.steerPointer = e.pointerId;
    this.steerStart = e.clientX;
    try {
      this.steerEl.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointers cannot be captured.
    }
  }

  #steerMove(e) {
    if (e.pointerId !== this.steerPointer) return;
    // Full lock at about 17% of the screen width from where the thumb landed.
    const range = Math.max(70, window.innerWidth * 0.17);
    this.steerTarget = clamp((e.clientX - this.steerStart) / range, -1, 1);
  }

  #steerUp(e) {
    if (e.pointerId !== this.steerPointer) return;
    this.steerPointer = null;
    this.steerTarget = 0;
  }

  #isHeld(id) {
    for (const v of this.held.values()) if (v === id) return true;
    return false;
  }

  // Controllers (Xbox / PlayStation layout through the standard mapping, or a wheel): the left
  // stick or wheel steers, triggers are throttle and brake, A / Cross handbrake, B / Circle
  // clutch, bumpers shift down and up, Start pauses, Y / Triangle starts the engine, View /
  // Select changes the camera.
  #pad() {
    const pads = navigator.getGamepads?.() || [];
    let pad = null;
    for (const p of pads) if (p && p.connected) pad = pad || p;
    if (!pad) return null;
    const btn = (i) => pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.5);
    const val = (i) => (pad.buttons[i] ? pad.buttons[i].value : 0);
    const prev = this.padPrev || [];
    const now = pad.buttons.map((b, i) => btn(i));
    const tapped = (i) => now[i] && !prev[i];
    this.padPrev = now;
    if (!this.padSeen) {
      this.padSeen = true;
      this.onPad?.(pad.id);
    }
    // Steering: a small dead zone, then a gentle curve for fine control near the centre.
    const raw = pad.axes[0] || 0;
    const dz = 0.08;
    const mag = Math.max(0, (Math.abs(raw) - dz) / (1 - dz));
    const steer = Math.sign(raw) * mag ** 1.5;
    // Triggers (buttons 6 and 7 on a standard pad); some wheels put pedals on axes instead.
    let throttle = val(7);
    let brake = val(6);
    if (pad.mapping !== 'standard' && pad.axes.length > 2) {
      throttle = Math.max(throttle, clamp((1 - (pad.axes[2] ?? 1)) / 2, 0, 1));
      brake = Math.max(brake, clamp((1 - (pad.axes[3] ?? 1)) / 2, 0, 1));
    }
    if (tapped(5)) this.events.push({ type: 'shift', dir: 1 });
    if (tapped(4)) this.events.push({ type: 'shift', dir: -1 });
    if (tapped(3)) this.events.push({ type: 'start' });
    if (tapped(9)) this.events.push({ type: 'pause' });
    if (tapped(8)) this.events.push({ type: 'camera' });
    // The right stick: the rider's weight on a motorcycle (forward / back).
    const ry = pad.mapping === 'standard' ? -(pad.axes[3] || 0) : 0;
    const rider = Math.abs(ry) > dz ? Math.sign(ry) * (Math.abs(ry) - dz) / (1 - dz) : 0;
    return { steer, rider, throttle, brake, handbrake: btn(0) ? 1 : 0, clutch: btn(1), active: Math.abs(raw) > dz || throttle > 0.05 || brake > 0.05 };
  }

  // Returns this frame's driver inputs. steer: -1 full left .. +1 full right.
  poll(dt) {
    const pad = this.#pad();
    const k = this.keys;
    // Steering buttons behave like keys: the wheel eases in while held and returns when let go.
    const keyLeft = k.has('ArrowLeft') || k.has('KeyA') || this.#isHeld('left');
    const keyRight = k.has('ArrowRight') || k.has('KeyD') || this.#isHeld('right');
    let target = this.bike ? this.stick.x : this.steerTarget;
    if (keyLeft || keyRight) target = (keyRight ? 1 : 0) - (keyLeft ? 1 : 0);
    // Smoothing: thumb steering follows quickly, keys ramp in; both return to centre when let go.
    const keyboard = keyLeft || keyRight;
    const rate = (this.bike && this.stick.pointer !== null ? 14 : this.steerPointer !== null ? 9 : keyboard ? 3.2 : 6) * (this.steerFeel ?? 1) * dt;
    this.steerValue += clamp(target - this.steerValue, -rate, rate);
    if (this.knobEl) {
      const half = this.steerEl.clientWidth / 2 - 26;
      this.knobEl.style.transform = `translateX(${this.steerValue * half}px)`;
    }
    // The rider's weight: the stick's up / down (or I / K, or a controller's right stick).
    let wy = this.stick ? this.stick.y : 0;
    if (k.has('KeyI') || k.has('KeyK')) wy = (k.has('KeyI') ? 1 : 0) - (k.has('KeyK') ? 1 : 0);
    if (pad && Math.abs(pad.rider) > 0.001) wy = pad.rider;
    this.riderY += clamp(wy - this.riderY, -10 * dt, 10 * dt);
    if (this.stickKnob && this.bike) {
      const r = this.stickEl.querySelector('#stick-ring').clientWidth / 2;
      this.stickKnob.style.transform = `translate(${this.steerValue * r}px, ${-this.riderY * r}px)`;
    }
    const events = this.events;
    this.events = [];
    // A controller's stick steers directly (it's already smooth); otherwise touch / keys.
    const padSteer = pad && Math.abs(pad.steer) > 0.001 && !keyboard && this.steerPointer === null;
    return {
      throttle: Math.max(this.#isHeld('gas') || k.has('ArrowUp') || k.has('KeyW') ? 1 : 0, pad?.throttle ?? 0),
      brake: Math.max(this.#isHeld('brake') || k.has('ArrowDown') || k.has('KeyS') ? 1 : 0, pad?.brake ?? 0),
      handbrake: Math.max(this.#isHeld('handbrake') || k.has('Space') ? 1 : 0, pad?.handbrake ?? 0),
      clutch: this.#isHeld('clutch') || k.has('ShiftLeft') || k.has('ShiftRight') || !!pad?.clutch,
      steer: padSteer ? pad.steer : this.steerValue,
      rider: { x: padSteer ? pad.steer : this.steerValue, y: this.riderY },
      pad: !!pad,
      events,
    };
  }
}
