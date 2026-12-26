// Keeps the game smooth: watches how long frames take, and when the phone can't keep up it draws a
// little less (fewer lines of video, simple trees sooner, reflections less often), one step at a
// time. It remembers the step that suits this phone. No DOM or three here, so it can be tested.
export const STEPS = [
  { lines: 640, trees: 1, range: 1, mirror: 3 },
  { lines: 540, trees: 0.7, range: 0.88, mirror: 6 },
  { lines: 450, trees: 0.5, range: 0.72, mirror: 12 },
  { lines: 380, trees: 0.3, range: 0.58, mirror: 24 },
];
const WINDOW = 80; // frames judged at a time

export class Smoother {
  constructor(step, apply) {
    this.step = Math.max(0, Math.min(STEPS.length - 1, step | 0));
    this.apply = apply;
    this.times = [];
    this.good = 0; // windows in a row at full speed
    this.floor = 0; // steps better than this have been tried and were too slow
    this.first = null; // the typical frame at the step it started judging from
    this.settled = false;
    apply(STEPS[this.step], this.step);
  }

  #go(step) {
    this.step = step;
    this.times.length = 0;
    this.good = 0;
    this.skip = 20; // (let the change itself settle)
    this.apply(STEPS[step], step);
  }

  // ms: since the last frame, while driving.
  frame(ms) {
    if (this.settled || !(ms > 0) || ms > 600) return;
    if (this.skip > 0) {
      this.skip--;
      return;
    }
    this.times.push(ms);
    if (this.times.length < WINDOW) return;
    const t = this.times.sort((a, b) => a - b);
    const mid = t[WINDOW >> 1];
    const slow = t[Math.floor(WINDOW * 0.8)]; // four frames in five are at least this quick
    this.times = [];
    if (mid > 19.5 || slow > 25) {
      this.good = 0;
      this.first ??= mid;
      if (this.step < STEPS.length - 1) {
        this.floor = this.step + 1;
        this.#go(this.step + 1);
      } else if (mid > 30 && mid > this.first * 0.93) {
        // Nothing helped: the phone itself is holding it at 30 (low power mode), so keep the picture.
        this.settled = true;
        this.#go(1);
      }
      return;
    }
    // Running well for a good while: see if it can manage the next step up, once.
    if (++this.good >= 15 && this.step > this.floor) this.#go(this.step - 1);
  }
}
