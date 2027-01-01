// DSP core that synthesizes engines from first principles: the BMW M20 2.5 straight-six
// (E30 325i) and the swap engines. Each engine is a profile in ENGINES.
// Runs inside an AudioWorklet when the browser allows it, otherwise on the main thread
// (see M20EngineSound.js). It has no imports so it can be shipped into a worklet as text.
//
// Signal path, per sample:
//   crank angle -> one exhaust pressure pulse per cylinder per cycle, in firing order
//   -> two manifolds / banks (header delay with partial reflection)
//   -> collector into one pipe, or true dual pipes (one per bank) on a V engine
//   -> exhaust pipe (delay line with inverted reflection = pipe resonances)
//   -> muffler (lowpass + body resonance) + turbulent "rasp" noise riding on each pulse
//   + intake roar (throttle) + valve-train tick + starter motor when cranking
//   -> soft clip.
//
// Per-cylinder strength differences and cycle-to-cycle jitter put energy at the
// half orders (cam rate), which is what makes it sound like an engine, not a buzzer.
// Motronic cuts fuel on overrun, so off-throttle above idle the pulses are just
// pumped air: weaker and duller. A proper lift-off from high revs can give a
// couple of pops (more with a louder exhaust); limiter and shift cuts never do.
//
// Turbo (set({ turbo: 1, turboSize: 'small' | 'big' })): a 48 mm turbo ('small') or a
// T3-size one ('big', deeper and slower) with its own boost model (or the game's boost via
// set({ boost })), a clean compressor whistle that follows the shaft speed (and keeps singing
// as the shaft spins down after a lift), an air rush, and compressor flutter on lift-off
// (no blow-off valve). Flutter and whistle tuned against a recording of a turbo car.
//
// Exhausts are their own sound presets (EXHAUSTS): stock, street and race change the
// muffler, rasp, rumble, resonances and drive, and the aftermarket ones add a heavy
// cammed, choppy idle: some cylinders burn weak every cycle, alternate cycles hit
// harder, now and then one stumbles. Tuned against a recording of a cammed LS V8 idle.

export const TAU = Math.PI * 2;
export const CRANK_SECONDS = 2.6;

// Engine profiles. angles: crank degrees (0..cycleDeg, 720 for a four-stroke) at which each
// cylinder's exhaust valve opens, in firing order; bank: which manifold/pipe that cylinder
// feeds. Optional: cycleDeg, pulseSharp (0 smooth .. 1 abrupt port opening), tick (valvetrain),
// intakeLag, baseLope (built-in idle chop), popMul (overrun crackle).
export const ENGINES = {
  m20: {
    label: 'BMW M20B25 2.5 straight-six',
    firing: [1, 5, 3, 6, 2, 4],
    angles: [0, 120, 240, 360, 480, 600],
    bank: [0, 1, 0, 1, 0, 1],                 // cyl 1-3 front manifold, 4-6 rear
    cylGain: [1.0, 0.9, 1.07, 0.95, 1.04, 0.88],
    cylTiming: [0, 1.5, -1, 2, -0.5, 1],
    idleRpm: 900, redline: 6500, crankFlare: 1450, starterRatio: 11, // the game's E30 idles at 900
    dual: false,                               // both manifolds into one pipe
    header: [0.0016, 0.0023], pipe: [3.1, 3.1], pipeRefl: 0.5,
    width: [26, 7], pump: 0.11, jitter: 0.07, idleJitter: 0.08, lope: [0.007, 0.004], // sharp pulses: the top end is engine, not air
    // cammed idle over two engine cycles (12 firings): mostly full hits, a short stumble of
    // one or two weak firings, then one hard "bwop"
    chop: [1.1, 1, 0.85, 0.3, 0.45, 1.5, 1.05, 1, 1.1, 1, 1, 1.05],
    sizzle: 0.4, idleNoise: 0.3,
    muff: [420, 700, 0.09, 1500, 1200], body: [115, 4], drone: [240, 1],
    rasp: [1200, 0.15, 0.3], rumble: [260, 0.06, 0.25], intake: [420, 0.08, 0.10],
    // not airy: very little rush of air through the pipes and intake, hiss or outdoor-room wash
    flowRoar: 0.15, intakeRoar: 0.1, room: 0.5, diffuse: 0.4,
    level: 1.0,
    // ITBs heard on their own, trimmed off the throttle to a mic over a real M20's trumpets (on the
    // throttle it is left as it was): per band [below 70, 70-400, 400-1000, 1000-2500, above 2500 Hz]
    // in dB; offPost: the sub cut again after the output stage; body: breathy noise through 70-400 Hz
    itb: { soloTrim: { off: [-5, 4.5, -6.5, 0, 0], offPost: -5, body: 0.358 } },
  },
  jz2: {
    // Toyota 2JZ-GTE run N/A: 3.0 L square (86 x 86 mm) straight-six, same 1-5-3-6-2-4 order
    // as the M20 but bigger, smoother and higher revving, with the clean metallic howl the
    // 2JZ is known for (a resonance near 640 Hz plus a zing on the firing harmonics).
    label: 'Toyota 2JZ-GTE 3.0 straight-six (N/A)',
    firing: [1, 5, 3, 6, 2, 4],
    angles: [0, 120, 240, 360, 480, 600],
    bank: [0, 1, 0, 1, 0, 1],                 // GTE manifold split 1-3 / 4-6
    cylGain: [1.0, 0.96, 1.03, 0.98, 1.02, 0.95], // a smooth, well-balanced six
    cylTiming: [0, 0.8, -0.6, 1, -0.4, 0.5],
    idleRpm: 700, redline: 6800, crankFlare: 1300, starterRatio: 11,
    dual: false,
    header: [0.0019, 0.0021], pipe: [3.4, 3.4], pipeRefl: 0.48, // more even runners: smoother
    width: [32, 9], pump: 0.1, jitter: 0.05, idleJitter: 0.05, lope: [0.004, 0.002],
    chop: [1.1, 1, 0.85, 0.3, 0.45, 1.5, 1.05, 1, 1.1, 1, 1, 1.05],
    sizzle: 1.0, idleNoise: 0.8,
    muff: [480, 800, 0.11, 1800, 1400], body: [105, 5], drone: [260, 1.5],
    mid: [640, 3],                             // the metallic ring of a revving 2JZ
    zing: { harmonics: [[3, 1], [4, 0.6], [6, 0.35]], level: 0.16, from: 2500, to: 6800 },
    rasp: [1500, 0.16, 0.8], rumble: [240, 0.06, 0.9], intake: [450, 0.09, 0.12],
    level: 0.8,
  },
  jz1: {
    // Toyota 1JZ-GTE: 2.5 L oversquare (86 x 71.5 mm) straight-six, firing 1-5-3-6-2-4, 7,000 rpm.
    // Tuned against a recording of a 1JZ car revving to its limiter (used only for
    // measurements): a smooth, deep, very tonal six whose ring is the 4.5th order (1.5x the
    // firing frequency), strongest at 120-500 Hz and falling away steeply above 1 kHz, with
    // little rasp or hiss. Factory turbo always on (set({ turbo: 1 }) upgrades it).
    label: 'Toyota 1JZ-GTE 2.5 straight-six',
    firing: [1, 5, 3, 6, 2, 4],
    angles: [0, 120, 240, 360, 480, 600],
    bank: [0, 1, 0, 1, 0, 1],                 // manifold split 1-3 / 4-6
    cylGain: [1.0, 0.95, 1.04, 0.97, 1.02, 0.94],
    cylTiming: [0, 1, -0.8, 1.2, -0.5, 0.6],
    idleRpm: 700, redline: 7000, crankFlare: 1400, starterRatio: 11,
    dual: false,
    header: [0.0017, 0.0019], pipe: [3.2, 3.2], pipeRefl: 0.48,
    width: [40, 10], pump: 0.1, jitter: 0.04, idleJitter: 0.05, lope: [0.005, 0.003],
    chop: [1.1, 1, 0.85, 0.3, 0.45, 1.5, 1.05, 1, 1.1, 1, 1, 1.05],
    sizzle: 0.3, idleNoise: 0.6,
    muff: [380, 650, 0.07, 1300, 900], muffRpm: 0.8, muffRpm2: 0.05, // a dark, smooth exhaust
    body: [165, 7.5], drone: [330, 3], subMin: 22,
    mid: [460, 2.5],
    // the ring: 4.5th order (1.5x firing) and its double, from about 2,500 rpm
    zing: { harmonics: [[1.5, 1], [3, 0.35]], level: 0.11, from: 2500, to: 7000 },
    rasp: [1400, 0.1, 0.55], rumble: [220, 0.05, 0.6], intake: [420, 0.07, 0.08],
    roar: 0.3, intakeRoar: 0.25,              // much less flow noise than the other engines
    level: 0.68,
    factoryTurbo: 'factory',                   // the stock turbo is always there; set({ turbo: 1 }) upgrades it
  },
  // Honda K24A2 2.4 inline-four (TSX / Accord): fires every 180 deg (pitch = rpm / 30), a 4-2-1
  // header pairing 1+4 and 2+3, short sharp pulses for the raspy Honda bark, a strong intake,
  // and i-VTEC: above ~5,800 rpm under load the high-lift cam comes in and it goes hard
  k24: {
    label: 'Honda K24A2 2.4 inline-four (i-VTEC)',
    firing: [1, 3, 4, 2],
    angles: [0, 180, 360, 540],
    bank: [0, 1, 0, 1],                        // 1+4 and 3+2 share a header pair
    cylGain: [1.06, 0.9, 1.04, 0.92],          // pairs 1+4 and 3+2 differ: the once-a-turn beat
    cylTiming: [0, 1.5, -1, 1],
    idleRpm: 765, redline: 7100, crankFlare: 1600, starterRatio: 12, // a real K24 idles ~765 (firing 25.5 Hz = rpm / 30)
    dual: false,
    header: [0.0014, 0.0017], pipe: [3.0, 3.0], pipeRefl: 0.45,
    width: [26, 6], pump: 0.12, jitter: 0.045, idleJitter: 0.06, lope: [0.006, 0.003], // sharp, clean, even pulses
    chop: [1.1, 0.9, 1.2, 0.5, 1.05, 1, 1.15, 0.8],
    sizzle: 1.0, idleNoise: 3, tick: 0.08, raspFloor: 1, subMin: 40, raspLp: 2200, // rasp, not hiss; little tick // a textured idle, like the real car // a buzzy, tappy idle; the 25 Hz fundamental is felt more than heard
    muff: [380, 500, 0.07, 1000, 400], muffRpm: 0.15, muffRpm2: 0,
    body: [64, 5], drone: [440, 8], mid: [460, 3], // a low boom, and the pipe's main ring at 400-500 Hz
    eq: [[105, 0.8, 4], [720, 1.1, -6], [1700, 0.7, -6], [3800, 0.7, -5], [250, 0.9, -3], // more 70-150 Hz body; darker above; 150-400 down 3 dB
      [1750, 1.4, -6.5], [3900, 1.3, -10.3], [105, 1.3, 4.2], [45, 0.9, -3.5]], // and less below 70 Hz                            // and darker still up top, more low body
    // ITBs on the K24 layer on top of its own sound: the exhaust and its 400-600 Hz bark stay (no
    // ducking, no mid cut), a lighter trumpet note, and intake rasp and hiss on top
    itb: { level: 0.04, roar: 0.18, duck: 0, octave: 0, lowCut: 25, drone: [[520, 1.4, 0], [850, 1.4, 0]], hiss: 0.07, hissFloor: 0.3 },
    // tuned to a recording of a real K24: an idle voice and a revving voice, blended by throttle and
    // revs ([Hz, Q, dB] peaking filters; revDb: revs this much louder relative to idle)
    stateEq: {
      // solved against band shares measured on the owner's real K24 (idle, and on the gas at 5,000-6,800)
      idle: [[40, 1.0, -6.7], [102, 3.0, 12.5], [76, 4.0, -6], [250, 1.0, 8.1], [650, 0.9, 0.5], [1500, 0.9, 2.4], [3800, 0.9, -1.2], [9000, 0.6, -2.7]],
      rev: [[40, 0.9, 10], [100, 1.4, -4], [330, 1.0, 3.3], [650, 1.1, 0.9], [1500, 0.9, 11], [3800, 0.9, 12], [9000, 0.6, -13]], // more rasp, higher growl
      revDb: 2.5, idleDb: -2.6, // revs ~4 dB louder relative to idle than before (idle down a little, revs up a little)
    },
    overrunFire: true,                         // off the throttle it falls back to an idle-like level, never a gap
    fastCut: true,
    room: 0.3, diffuse: 0.6,                   // fewer early reflections, a little less tail (clarity): their fixed comb rang in the background ('digital')                             // a quick Honda limiter: each cut stops combustion at once
    idleHitScale: 0.35,                        // a loud exhaust hardens its idle less (its idle is already full)
    // filters that follow the revs: [multiple of the firing note, dB, Q]. Its exhaust carries the
    // odd multiples (1x, 3x) and little of 2x
    // 2x cut through the mid revs (at idle 2x is left alone; near redline part of it comes back
    // as the bark)
    orderEq: [[2, -3, 2.2, 1500, 3000, 0, 0, 'load'], [2, -7, 2.2, 1500, 3000, 4500, 6000, 'load'],
      // off the throttle (coasting down) 2x leads all the way: firing note held down, 2x up, so the
      // pitch follows one line from the redline bark straight onto the ~70 Hz idle note and never
      // drops under it; both ease off at idle itself (last field: only off the throttle)
      // (the real K24's idle peak is 4x the firing note, ~102 Hz, so 4x is the one that leads the coast
      // and glides onto it; the firing note and 2x are held down)
      // above ~2,000 rpm 2x leads (the muffler, nearly shut off the throttle, smothers 4x up there)...
      [1, -15, 1.4, 1800, 2300, 0, 0, 'coast'], [2, 11, 1.8, 1800, 2300, 0, 0, 'coast'],
      // ...below it 4x leads, the firing note, 2x and 3x held down, down onto the ~102 Hz idle note
      // ([.., 'coast', r4, r5]: also eased off right at idle, which keeps its own voice)
      [1, -20, 1.2, 0, 0, 1900, 2400, 'coast', 900, 765], [2, -15, 1.8, 0, 0, 1900, 2400, 'coast', 900, 765],
      [3, -12, 2.0, 0, 0, 1900, 2400, 'coast', 900, 765], [4, 15, 2.2, 0, 0, 1900, 2400, 'coast', 900, 765],
      [3, 6, 1.8, 1500, 3000, 0, 0, 'load'], [1, -5, 1.4, 1500, 3000, 0, 0, 'load']], // 3x up, the firing note down on the gas: higher // (and eased off again at idle itself, which is as it was)
    coastEven: 0.25,                           // coasting, the two pairs pulse alike (no half-pitch lurch)
    // the high-rpm bark: 400-600 Hz up, faded in with the revs ([Hz, Q, dB, from rpm, full rpm])
    rpmEq: [[580, 1.1, 2, 3500, 6000], [230, 1.0, -5, 3500, 6000]],
    rasp: [1300, 0.05, 15], rumble: [300, 0.06, 0.5], intake: [800, 0.1, 0.9], intakeRoar: 0.8, // rasp centred 1-2.5 kHz
    level: 1.1,
    // i-VTEC crossover: on above `on` rpm with the throttle past minThr, off below `off` or on a
    // lift (so it doesn't flicker); glides in over `glide` s. Then: intake noise and roar, rasp
    // and level up, and sharper pulses (width, crank degrees)
    vtec: { on: 5000, off: 4700, minThr: 0.6, glide: 0.03, intake: 4, roar: 3, rasp: 3.2, width: 8, level: 1.4, kick: 0.15 },
    // the high cam's own voice: an intake howl on the upper firing harmonics, only on VTEC (with a
    // short surge as the cam switches over), so the crossover changes the sound, not just its volume
    zing: { harmonics: [[3, 1], [4, 0.75], [6, 0.5], [8, 0.3]], level: 0.3, from: 2500, to: 5500, vtec: true, base: 0.55 }, // zing whenever it revs; VTEC adds the rest
  },

};

// ---- five K24 versions to compare (all share the K24's idle speed, coast-down, quick limiter,
// VTEC-only-in-gear and room fix; they differ in voice). 'k24' itself is the shared base.
const K24_COAST = [
    [1, -15, 1.4, 1800, 2300, 0, 0, 'coast'], [2, 11, 1.8, 1800, 2300, 0, 0, 'coast'],
    [1, -20, 1.2, 0, 0, 1900, 2400, 'coast', 900, 765], [2, -15, 1.8, 0, 0, 1900, 2400, 'coast', 900, 765],
    [3, -12, 2.0, 0, 0, 1900, 2400, 'coast', 900, 765], [4, 15, 2.2, 0, 0, 1900, 2400, 'coast', 900, 765]];
const K24_VERSIONS = {
  // A: solved to the owner's real-car band shares (idle and on the gas)
  k24a: { label: 'K24 A: your car (matched to your recording)',
    width: [34, 4], jitter: 0.08, rasp: [1100, 0.05, 10], rumble: [300, 0.06, 0.7], intakeRoar: 1, diffuse: 1,
    stateEq: { ...ENGINES.k24.stateEq, rev: [[40, 0.9, 10], [100, 1.4, -2.1], [250, 1.0, 3.3], [650, 1.1, 0.9], [1500, 0.9, 8.1], [3800, 0.9, 10.3], [9000, 0.6, -15.0]] },
    orderEq: [[2, -3, 2.2, 1500, 3000, 0, 0, 'load'], [2, -7, 2.2, 1500, 3000, 4500, 6000, 'load'], ...K24_COAST, [3, 5, 1.8, 1500, 3000, 0, 0, 'load']],
    zing: { harmonics: [[3, 1], [4, 0.7], [6, 0.45]], level: 0.3, from: 4800, to: 5200, vtec: true } },
  // B: A with an edge: some of the extra rasp, zing, sharpness and pitch (about halfway to D)
  k24b: { label: 'K24 B: your car with more edge',
    width: [30, 5], jitter: 0.06, rasp: [1200, 0.05, 12.5], rumble: [300, 0.06, 0.6], intakeRoar: 0.9, diffuse: 0.8,
    // its idle voice's fixed peaks moved with the pitch (1.5x): the real K24's 4x (102 Hz) and 3x (76 Hz)
    // are now at 153 and 115 Hz, so the coast-down lands on the note the idle holds
    stateEq: { ...ENGINES.k24.stateEq,
      idle: ENGINES.k24.stateEq.idle.map(([hz, q, db]) => [hz === 102 ? 153 : hz === 76 ? 115 : hz, q, db]),
      rev: [[40, 0.9, 10], [100, 1.4, -3], [290, 1.0, 3.3], [650, 1.1, 0.9], [1500, 0.9, 9.5], [3800, 0.9, 11.2], [9000, 0.6, -14]],
      // coasting down (away from idle) ~7.5 dB up: with the headroom below, on the gas is no longer
      // squashed, so without it a lift dropped ~20 dB into a thin, hollow fall (it dropped ~13 before)
      coastDb: 5 },
    // coasting down: one line from the top onto the idle note. 2x leads all the way (at 1.5x pitch the
    // idle itself rests on 2x), the firing note held down (the fixed 105 Hz body would grab it on the
    // way past) and 3x and 4x kept under it, so the note never jumps an octave
    orderEq: [[2, -3, 2.2, 1500, 3000, 0, 0, 'load'], [2, -7, 2.2, 1500, 3000, 4500, 6000, 'load'],
      [1, -18, 1.2, 0, 0, 0, 0, 'coast', 900, 765],
      [2, 8, 1.8, 0, 0, 0, 0, 'coast', 900, 765],
      [3, -6, 2.0, 0, 0, 0, 0, 'coast', 900, 765],
      [4, -4, 2.2, 0, 0, 0, 0, 'coast', 900, 765],
      [3, 5.5, 1.8, 1500, 3000, 0, 0, 'load'], [1, -2.5, 1.4, 1500, 3000, 0, 0, 'load']],
    zing: { harmonics: [[3, 1], [4, 0.72], [6, 0.48], [8, 0.2]], level: 0.3, from: 3000, to: 5500, vtec: true, base: 0.3 },
    // the muffler and pipe moved up with the pitch (1.5x), as if the whole car were pitched: at true
    // pitch the muffler, nearly shut off the throttle, smothered the raised harmonics on a coast-down
    // and left only the low once-a-turn rumble (a hollow, thin fall)
    muff: [570, 750, 0.07, 1500, 600], muffRpm: 0.225, body: [96, 5], drone: [660, 8], mid: [690, 3],
    // ITBs: the M20's ITB sound, as it is (the full trumpet voice, octave-down note, exhaust ducked
    // under the trumpets, drone cut; the other K24s keep only a trace of it)
    itb: ENGINES.m20.itb, itbOnLimiter: true, // the trumpets keep going on the rev limiter
    pitch: 1.5, // half as high again as true-to-rpm (a fifth up): the whole note, the revs stay the same
    exhaustLoud: true, // a louder exhaust only turns it up and opens the muffler: no extra rasp, lope or bite
    post: 0.44 }, // output trim: headroom, so the race pipe's +3.5 dB stays clear of the limiter (squashing = bite)
  // C: stock RSX Type-S exhaust (matched to the RSX free-rev clip): deep, boomy, dark; 1x and 3x
  // carry it, little 2x, little above 1 kHz; VTEC on top
  k24c: { label: 'K24 C: stock RSX exhaust (matched to the RSX clip)',
    width: [28, 4], jitter: 0.05, idleNoise: 1.8, tick: 1.5, raspFloor: 0.6,
    muff: [380, 500, 0.07, 1000, 400], muffRpm: 0.6, muffRpm2: 0.03,
    body: [64, 5], drone: [480, 8], mid: [520, 3], eq: null, stateEq: null, rpmEq: null,
    // its idle note is the firing note itself, so the coast-down glides on that (2x held down)
    orderEq: [[2, -10, 2.2, 1500, 3000, 0, 0, 'load'], [2, -7, 2.0, 2500, 1500, 900, 765, 'coast']],
    rasp: [1600, 0.2, 0.6], rumble: [300, 0.06, 0.7], intake: [500, 0.1, 0.07], intakeRoar: 0.8, diffuse: 1,
    zing: { harmonics: [[3, 1], [4, 0.7], [6, 0.45]], level: 0.3, from: 4800, to: 5200, vtec: true } },
  // D: header and straight pipe: open, loud, raspy and metallic; sharp pulses, zing whenever it revs
  k24d: { label: 'K24 D: header + straight pipe',
    width: [26, 6], jitter: 0.04, muff: [600, 900, 0.12, 2200, 1500], muffRpm: 0.6, muffRpm2: 0.05,
    rasp: [1400, 0.06, 18], rumble: [300, 0.06, 0.6], intakeRoar: 0.8, diffuse: 0.6,
    stateEq: { ...ENGINES.k24.stateEq, rev: [[40, 0.9, 8], [100, 1.4, -5], [360, 1.0, 3], [650, 1.1, 0], [1500, 0.9, 12], [3800, 0.9, 13], [9000, 0.6, -9]], revDb: 1 },
    zing: { harmonics: [[3, 1], [4, 0.8], [6, 0.6], [8, 0.4]], level: 0.38, from: 2500, to: 5500, vtec: true, base: 0.7 } },
  // E: from the driver's seat: the exhaust muffled behind you, the intake honk and VTEC howl in front
  k24e: { label: "K24 E: driver's seat (intake forward)",
    width: [30, 5], jitter: 0.06, muff: [300, 400, 0.05, 800, 300], muffRpm: 0.3, muffRpm2: 0,
    intake: [700, 0.15, 2.5], intakeRoar: 3, rasp: [1100, 0.05, 6], rumble: [300, 0.06, 0.6], diffuse: 1,
    stateEq: { ...ENGINES.k24.stateEq, rev: [[40, 0.9, 6], [100, 1.4, -2], [300, 1.0, 4], [1200, 1.0, 8], [2600, 1.2, 6], [5000, 0.8, -8], [9000, 0.6, -18]] },
    zing: { harmonics: [[4, 1], [6, 0.7], [8, 0.4]], level: 0.45, from: 2500, to: 5500, vtec: true, base: 0.7 } },
};
for (const [k, v] of Object.entries(K24_VERSIONS)) ENGINES[k] = { ...ENGINES.k24, ...v };

// K20 v1 (the D16 and B16 are built on it, and keep it): the K24's voice, smaller and higher strung,
// pitched 2.52x above true-to-rpm.
const K20_V1 = { ...ENGINES.k24, label: 'Honda K20A 2.0 inline-four (Type R i-VTEC)', idleRpm: 800, redline: 8400, crankFlare: 1800,
  // matched to a recording of the owner's own Honda (revs held at 2,000-6,600 and a flyby under
  // load): a strong, clean firing note (rpm / 30) carries the sound, its harmonics well below it
  // and little rasp, so the pitch is clear and climbs with the revs. Smooth pulses, a light rasp,
  // a quiet howl, and an idle voice and a revving voice fitted to the recording's band shares
  width: [22, 5], eq: null, muff: [520, 800, 0.1, 1800, 1000], muffRpm: 0.4, muffRpm2: 0.03, // sharper pulses, a more open muffler: crisp, not muffled
  rpmEq: [[2500, 0.4, -4, 6000, 4000], [8000, 0.6, -10, 6000, 4000]], // a touch darker below ~5,000 rpm, opening up above
  // loudness climbs with the revs as recorded (+3 dB at 2,000, +10 at 4,100, +16 at 6,600)
  rpmDb: [[800, 0], [2000, 1.5], [3000, -0.5], [4100, 6.5], [5000, 8], [6000, 8.7], [6600, 13.7], [8400, 15.5]],
  vtec: { ...ENGINES.k24.vtec, on: 5800, off: 5500, level: 1.1, rasp: 1.1, roar: 1.1, intake: 1.3 }, // a clean step up, not a rush of air
  zing: { ...ENGINES.k24.zing, from: 3200, to: 6800, base: 0.45, level: 0.12 },
  stateEq: { ...ENGINES.k24.stateEq,
    idle: [[40, 0.9, -30], [105, 0.9, 2.4], [245, 0.9, 17], [630, 0.9, -19.3], [1580, 0.9, -7.7], [3870, 0.9, 8.1], [9200, 0.9, 21.6]],
    rev: [[40, 0.9, -30], [105, 0.9, -4.4], [245, 0.9, 10.6], [630, 0.9, -30], [1580, 0.9, 9], [3870, 0.9, 2], [9200, 0.9, -14]], revDb: -2, idleDb: 0, coastDb: 0 }, // (the climb with the revs is rpmDb, below)
  rasp: [1700, 0.05, 7], raspLp: 3200, raspFloor: 0.4, subMin: 65, level: ENGINES.k24.level * 0.33,
  pitch: 2.52 }; // an octave and four semitones above true-to-rpm: a high, screaming four

// Honda K20A 2.0 (Integra / Civic Type R), v2: built from the K24 C voice and matched to real
// high-revving 16-valve four-cylinder recordings on Soundza (a 190E-16V: a blip from a cold idle to
// ~3,600 and a steady hold at ~6,300; Soundza has no K20 itself). Its pitch is true to the revs
// (v1 was 2.52x higher). An open, bright sound: the energy sits at 1.2-2.5 kHz and stays strong to
// 10 kHz, roughly half tone and half air and rasp; a busy, ticking idle; the 3rd order (1.5x the
// firing note) and the 4th carry the blip. It idles at 800, VTEC at 5,800, revs to 8,400.
ENGINES.k20 = { ...ENGINES.k24c, label: 'Honda K20A 2.0 inline-four (Type R i-VTEC)', idleRpm: 800, redline: 8400, crankFlare: 1800,
  vtec: { ...ENGINES.k24.vtec, on: 5800, off: 5500, level: 1.1, rasp: 1.1, roar: 1.1, intake: 1.3 },
  width: [20, 5],                                        // sharp pulses: strong high harmonics
  muff: [900, 3500, 0.5, 3500, 6000], muffRpm: 0.6,      // an open muffler: bright to 10 kHz
  rasp: [1800, 0.2, 12], raspFloor: 0.6, sizzle: 1.2, flowRoar: 0.8, // about half air and rasp
  tick: 8, idleNoise: 6,                                 // a busy, ticking idle (valve train and injectors)
  // [multiple of the firing note, dB, Q, in from, full at, out from, gone at, load | coast]
  orderEq: [[1.5, 8, 3, 1500, 3000, 0, 0, 'load'], [2, -7, 2.0, 2500, 1500, 900, 765, 'coast']],
  stateEq: { // idle voice and revving voice [Hz, Q, dB], fitted to the recordings' band shares
    idle: [[40, 1, -6], [105, 0.9, -10], [250, 0.9, -3], [650, 0.9, 3], [1500, 0.9, 10], [3800, 0.9, 14], [9000, 0.6, 22], [76, 4, 0]],
    rev: [[40, 0.9, 0], [100, 1.4, -2], [330, 1, -2], [650, 1.1, 0], [1500, 0.9, 5], [3800, 0.9, 9], [9000, 0.6, 16]],
    revDb: 0, idleDb: 4 },
  pitch: 1, level: 0.38,
  itb: ENGINES.m20.itb, itbOnLimiter: true }; // ITBs: the M20's ITB sound (the K24 it's built on keeps only a trace of it), kept on the limiter

// Nissan SR20DET 2.0 turbo (S13 Silvia): an even-firing four like the Hondas, but a deeper,
// rougher, more mechanical note with no VTEC, and the factory turbo on top: a light spool and the
// soft 'poof' of the factory blow-off.
ENGINES.sr20 = { ...ENGINES.k24, label: 'Nissan SR20DET 2.0 inline-four turbo', idleRpm: 800, redline: 7000, crankFlare: 1500,
  rpmEq: [[460, 1.1, 2.5, 3000, 6000], [1500, 1.0, -3, 3000, 6000]],
  vtec: null, zing: null, factoryTurbo: 'factory', level: 1.05 };

// Honda D16A6 1.6 SOHC 16-valve (EF Civic Si): the same voice (fitted to the same recording), no
// VTEC, a shorter rev range and a lazier idle at 750.
ENGINES.d16 = { ...K20_V1, label: 'Honda D16A6 1.6 inline-four (SOHC, no VTEC)', idleRpm: 750, redline: 6800, crankFlare: 1500,
  vtec: null, zing: { ...K20_V1.zing, vtec: false, from: 3500, to: 7000, base: 0.5 }, level: K20_V1.level * 1.45,
  // ITBs: the M20's ITB sound (the K24 it's built on keeps only a trace of it), at half its trumpet
  // level and following the D16's climb with the revs: it is quiet low down and loud at the top
  itb: { ...ENGINES.m20.itb, level: 0.2, roar: 0.6 }, itbFollowRpm: true, itbOnLimiter: true }; // (kept on the limiter)


// BMW S50B32 3.2 straight-six (E36 M3 Evo): the M20's voice, made a race six. Short-stroke, double
// VANOS, a throttle body per cylinder and a 6-into-2-into-1 header: evenly matched cylinders, a steady
// 850 rpm idle, and up top a hard, clean, metallic howl on the firing note and its 2nd harmonic, with
// little of the M20's lumpy in-between growl. Revs to 7,600. Matched to a clip of a real E36 M3 pulling
// at 3,500-7,500 rpm (used only for measurements).
ENGINES.s50 = { ...ENGINES.m20, label: 'BMW S50 straight-six (E36 M3)',
  cylGain: [1.04, 0.92, 1.06, 0.95, 1.02, 0.9], cylTiming: [0, 1.3, -0.8, 1.7, -0.5, 0.9], // a little uneven: the growl under the howl
  idleRpm: 850, redline: 7600, crankFlare: 1500,
  header: [0.0013, 0.0018], pipe: [2.9, 2.9], pipeRefl: 0.45,
  width: [30, 8], jitter: 0.06, idleJitter: 0.05, lope: [0.004, 0.002],
  chop: [1.04, 1, 0.96, 1, 0.98, 1.05, 1, 1, 1.02, 0.97, 1, 1],
  sizzle: 0.4, idleNoise: 0.5, muff: [460, 900, 0.12, 1700, 1800], muffRpm: 0.9,
  body: [120, 4], drone: [260, 1.5], mid: [700, 2],
  // the howl: the firing note and its 2nd harmonic ring out from 4,000
  zing: { harmonics: [[1, 0.5], [2, 0.8], [3, 0.25]], level: 0.16, from: 4000, to: 7400, coast: 0.05 },
  // on the gas, against the clip: the in-between orders (the M20's lumpy growl) well down, the 2nd
  // harmonic of the firing note up [multiple of the firing note, dB, Q, in from, full at]
  orderEq: [[0.167, 6, 4, 1500, 3000, 0, 0, 'load'], [0.333, 8, 4, 1500, 3000, 0, 0, 'load'], // the crank's own once-a-turn throb under it
    [0.833, 4, 5, 1500, 3000, 0, 0, 'load'], [1.167, -3, 5, 1500, 3000, 0, 0, 'load'],
    [1.5, -10, 5, 1500, 3000, 0, 0, 'load'], [1.667, 6, 6, 1500, 3000, 0, 0, 'load'],
    [2, 8, 4, 4000, 6000, 0, 0, 'load'], [2.333, 5, 6, 1500, 3000, 0, 0, 'load'], [2.5, -9, 5, 1500, 3000, 0, 0, 'load'],
    [3, 3, 5, 2500, 4500, 0, 0, 'load'], [4, -3, 3, 2500, 4500, 0, 0, 'load']],
  rpmEq: [[2800, 0.8, -3, 2500, 6000]], // less fizz on top than the M20: a clean howl
  rasp: [1400, 0.12, 0.35], intake: [480, 0.09, 0.12],
  // not airy: the clip is mostly engine note, so very little rush of air through the pipes and intake
  flowRoar: 0.2, intakeRoar: 0.1, rumble: [260, 0.06, 0.25], room: 0.5, diffuse: 0.4,
  level: 1.25 };

// BMW M52B28 2.8 straight-six (E36 328i): the S50's clean, low-air voice made a street six. Single
// VANOS, one throttle and a quieter muffler: a steady 700 rpm idle, a deeper body, smoother cylinders
// and a softer howl, revving to 6,500.
ENGINES.m52 = { ...ENGINES.s50, label: 'BMW M52B28 2.8 straight-six (E36 328i)',
  cylGain: [1.02, 0.95, 1.04, 0.97, 1.01, 0.94], cylTiming: [0, 1, -0.6, 1.2, -0.4, 0.6],
  idleRpm: 700, redline: 6500, crankFlare: 1350,
  chop: [1.03, 1, 0.97, 1, 0.98, 1.04, 1, 1, 1.02, 0.98, 1, 1],
  muff: [420, 800, 0.1, 1500, 1500], body: [105, 4.5], drone: [220, 1.5], itb: null,
  zing: { harmonics: [[1, 0.5], [2, 0.6], [3, 0.2]], level: 0.11, from: 3500, to: 6500, coast: 0.05 },
  orderEq: ENGINES.s50.orderEq.map((o) => (o[0] === 2 ? [2, 5, 4, 3500, 5500, 0, 0, 'load'] : o)), // a softer 2nd harmonic, in sooner
  rpmDb: [[700, -3.5], [2000, -1], [4000, 0]], // a quiet street idle
  rasp: [1300, 0.12, 0.25] };

// BMW S54B32 3.2 straight-six (E46 M3): the S50's clean voice taken further. A throttle body per
// cylinder, double VANOS, a free-flowing 6-into-2 header and a quicker, lighter crank that revs to
// 8,000: sharper pulses, so the top end is a hard, metallic rasp on the firing harmonics (engine, not
// air), and a scream that builds past 5,000 on the 2nd and 3rd harmonics.
ENGINES.s54 = { ...ENGINES.s50, label: 'BMW S54B32 3.2 straight-six (E46 M3)',
  cylGain: [1.03, 0.94, 1.04, 0.96, 1.02, 0.93], cylTiming: [0, 1.1, -0.7, 1.4, -0.4, 0.8],
  idleRpm: 850, redline: 8000, crankFlare: 1700,
  header: [0.0012, 0.0016], pipe: [2.8, 2.8],
  width: [26, 8],                            // sharper than the S50: the metallic rasp
  muff: [480, 1100, 0.14, 1800, 2200], muffRpm: 1.0, // freer-flowing: it opens up more with the revs
  zing: { harmonics: [[1, 0.45], [2, 1], [3, 0.55], [4, 0.25]], level: 0.22, from: 4500, to: 8000, coast: 0.05 },
  orderEq: [...ENGINES.s50.orderEq.map((o) => (o[0] === 2 ? [2, 9, 4, 4500, 6500, 0, 0, 'load'] : o)),
    [3, 4, 5, 5000, 7500, 0, 0, 'load']], // the scream: 2nd and 3rd harmonics of the firing note
  rpmEq: [[1800, 1.0, 3, 4500, 8000]],      // the rasp comes forward up top
  // tin-can rasp: a thin, metallic ring at fixed frequencies (the same at all revs, so the note and
  // pitch stay where they were) and a stronger rasp riding on every firing
  eq: [[1750, 6, 3], [2300, 6, 7], [3400, 7, 7], [4700, 7, 5.5]],
  rasp: [2100, 0.15, 1.4],
  pitch: 0.95, // a touch under true-to-rpm: just under a semitone lower
  level: 1.3 };

// BMW S14B23 2.3 inline-four (E30 M3): the M20's voice (its muffler, manifold ring and lumpy,
// uneven cylinders) made a four. It fires 1-3-4-2, every 180 deg (pitch = rpm / 30, a third lower
// than the six at the same revs), through a 4-2-1 header pairing 1+4 and 2+3, so the two pairs pulse
// a little differently: the hard-edged, once-a-turn bark of a big four. A short-stroke race engine,
// it idles at 900 and revs to 7,250.
ENGINES.s14 = { ...ENGINES.m20, label: 'BMW S14B23 2.3 inline-four (E30 M3)',
  firing: [1, 3, 4, 2],
  angles: [0, 180, 360, 540],
  bank: [0, 1, 0, 1],                        // 1+4 and 3+2 share a header pair
  cylGain: [1.05, 0.9, 1.06, 0.93],          // the pairs differ: the once-a-turn beat
  cylTiming: [0, 1.5, -1, 1],
  idleRpm: 900, redline: 7250, crankFlare: 1600, starterRatio: 12,
  header: [0.0013, 0.0016],                  // short, equal-ish primaries
  width: [24, 6],                            // sharper than the six's pulses: a harder bark, and the top end is engine, not air
  chop: [1.1, 0.9, 1.2, 0.5, 1.05, 1, 1.15, 0.8], // its cammed idle over two cycles (8 firings)
  itb: null,                                 // the six's solo ITB trim doesn't fit a four: standard ITB voice
  rpmDb: [[900, -4.5], [3000, -1], [5000, 0.5], [6000, 1.5], [7250, 3]], // as loud as the six low down, then it climbs hard to the top
  // up top it comes alive: a metallic howl on the firing harmonics swells in from 4,500 rpm, and the
  // bark (600-800 Hz) and the rasp (1.5-3 kHz) open up with the revs
  zing: { harmonics: [[2, 1], [3, 0.75], [4, 0.5], [6, 0.25]], level: 0.22, from: 4500, to: 7000 },
  rpmEq: [[700, 1.1, 3.5, 4500, 7000], [2200, 0.8, 5, 4500, 7000]],
  level: 0.9 };

// Honda B16A 1.6 DOHC VTEC (EF9 Civic SiR): the K20's voice, a little smaller and raspier. The
// high cam comes in at 5,500 and it howls on to 8,200.
// B16 v2: the K24 B's sound (its voice, race exhaust, coast-down and M20 ITBs kept on the limiter),
// pitched a further 25% up (1.875x true-to-rpm), on the B16's own rev range and VTEC point. Its
// muffler, pipe and idle peaks move up with the pitch, as the K24 B's do. (v1 was built on K20 v1.)
ENGINES.b16 = { ...ENGINES.k24b, label: 'Honda B16A 1.6 inline-four (DOHC VTEC)', idleRpm: 750, redline: 8000, crankFlare: 1650,
  vtec: { ...ENGINES.k24b.vtec, on: 5500, off: 5200 },
  muff: ENGINES.k24b.muff.map((v, k) => (k === 2 ? v : v * 1.25)), muffRpm: ENGINES.k24b.muffRpm * 1.25,
  body: [ENGINES.k24b.body[0] * 1.25, ENGINES.k24b.body[1]], drone: [ENGINES.k24b.drone[0] * 1.25, ENGINES.k24b.drone[1]], mid: [ENGINES.k24b.mid[0] * 1.25, ENGINES.k24b.mid[1]],
  stateEq: { ...ENGINES.k24b.stateEq, idle: ENGINES.k24.stateEq.idle.map(([hz, q, db]) => [hz === 102 ? 191 : hz === 76 ? 143 : hz, q, db]) },
  pitch: ENGINES.k24b.pitch * 1.25 };

// Mazda 13B two-rotor Wankel (FC RX-7): the brap.
ENGINES.rotary13b = {
    label: 'Mazda 13B two-rotor Wankel',
    // Each rotor has three faces and each face fires once every three turns of the eccentric
    // shaft, so the rotors fire twice per shaft turn (pitch = rpm / 30, like a four-cylinder),
    // but the full pattern only repeats every 1,080 deg: 6 "faces" here, rotors alternating.
    cycleDeg: 1080,
    firing: ['1A', '2A', '1B', '2B', '1C', '2C'],
    angles: [0, 180, 360, 540, 720, 900],
    bank: [0, 1, 0, 1, 0, 1],                 // front rotor, rear rotor
    cylGain: [1.0, 0.93, 1.05, 0.96, 0.94, 1.04], // faces and apex seals never seal quite alike
    cylTiming: [0, 1.5, -1, 2, -1.5, 0.5],
    idleRpm: 750, redline: 7500, crankFlare: 1500, starterRatio: 11, // the game's RX-7 idles at 750
    dual: false,                               // short manifold into one pipe
    header: [0.0009, 0.0012], pipe: [3.0, 3.0], pipeRefl: 0.45,
    // Tuned against a recording of an FD RX-7 idling (used only for measurements): a very
    // regular brap once every three shaft turns, energy at 60-500 Hz, little sub.
    width: [14, 4], tail: 160, pulseSharp: 0.15, // the port opens fast (14 deg), the gas flows on
    raspFloor: 0.3,                            // a little rasp even at idle
    // zing: the clean, high rotary note, locked to the rotors. Harmonics of the firing
    // frequency (rpm / 30), quiet at idle and strongest from about 6,500 rpm
    zing: { harmonics: [[3, 1], [4, 0.8], [5, 0.45], [6, 0.3]], level: 0.55, from: 1500, to: 6500 },
    pump: 0.14, jitter: 0.03, idleJitter: 0.03, lope: [0.004, 0.002], scatter: 1,
    baseLope: 0.45,                            // even a stock 13B idles choppy
    // one strong brap per 1,080 deg (repeats every cycle, both halves the same)
    chop: [1.35, 1.2, 0.72, 0.8, 0.85, 0.75, 1.35, 1.2, 0.72, 0.8, 0.85, 0.75],
    sizzle: 0.6, idleNoise: 2.0, tick: 0, intakeLag: 360, popMul: 1.0, hitTail: 70,
    subMin: 60,                                // 27 Hz firing at idle: the brap lives above it
    idleHitScale: 1.5,                         // pipes make a bigger difference at idle
    muff: [1100, 900, 0.1, 3200, 1600], body: [112, 5], drone: [170, 3.5],
    stumble: 0,                                // a rotary's brap is metronome-regular
    mid: [290, 6],                             // third pipe resonance heard on the reference
    rasp: [1300, 0.2, 0.8], rumble: [300, 0.06, 1.0], intake: [600, 0.12, 0.25],
    itb: { level: 1.6, width: 0.6, roarBand: [250, 1800] }, // shorter gulps: its note is low and pure
    level: 1.3, post: 0.62,                    // driven harder, then turned down: rounder thumps
  };

// Ferrari Tipo F129 3.5 V8 (F355): a flat-plane crank, so the firings alternate banks (1-5-3-7-4-8-2-6,
// cylinders 1-4 one bank, 5-8 the other) and each bank fires evenly every 180 deg, like an inline-four:
// no cross-plane burble, a clean, hard-edged wail at rpm / 15 (250 Hz at 2,000, 560 Hz at the limiter).
// Each bank has its own 4-2-1 header and pipe, short and free-flowing, so the pulses arrive sharp and
// the sound is bright: little low end, a strong ring through 500 Hz-2 kHz that sings on the firing
// harmonics as it climbs, and a metallic rasp on top. Idles at 1,000 and screams to 8,500.
ENGINES.f129 = { ...ENGINES.m20, label: 'Ferrari F129 3.5 V8 (F355, flat-plane)',
  firing: [1, 5, 3, 7, 4, 8, 2, 6],
  angles: [0, 90, 180, 270, 360, 450, 540, 630],
  bank: [0, 1, 0, 1, 0, 1, 0, 1],            // banks take turns: each one fires every 180 deg
  // the growl: within each bank, cylinders 180 deg apart pulse differently (unequal header runners), a
  // pattern that repeats every crank turn (the in-between orders 5, 7, 9 the real car has), and the
  // two banks differ a little
  cylGain: [1.18, 1.06, 0.84, 0.92, 1.16, 1.04, 0.86, 0.94],
  cylTiming: [2, 1, -2, -1, 2.2, 0.8, -1.8, -1.2],
  idleRpm: 1000, redline: 8500, crankFlare: 1900, starterRatio: 11,
  dual: true, listen: [1, 0.65],             // nearer one tailpipe: the two banks' beat comes through             // a pipe per bank, heard from behind
  header: [0.0011, 0.0012], pipe: [2.6, 2.7], pipeRefl: 0.42,
  width: [30, 8], pump: 0.08, jitter: 0.2, idleJitter: 0.07, scatter: 3, // rough firing to firing: a gritty edge on every note, not a pure whistle
  lope: [0.004, 0.002], // rounded pulses: a wail, not a buzz
  chop: [1.05, 1, 1.1, 0.9, 1, 1.05, 0.95, 1, 1.05, 1, 1, 0.95, 1.1, 1, 0.9, 1],
  sizzle: 0.15, idleNoise: 0.15, subMin: 55,   // little low end: the energy sits high; little crackle or hiss
  muff: [450, 1950, 0.15, 1800, 3700], muffRpm: 0.6, muffRpm2: 0.05, // free-flowing on the gas, closing off it
  body: [230, 6], drone: [560, 4], mid: [1150, 2.5], // a low-mid growl, and the ring: 500 Hz-1.2 kHz
  // the wail: the firing note and its 2nd and 3rd harmonics sing out as it climbs past 3,500
  zing: { harmonics: [[1, 0.6], [1.5, 0.35], [2, 0.4]], level: 0.15, from: 3000, to: 8000, coast: 0.08 }, // gone on a lift
  // on the gas, the real car's orders around the firing note (matched to clips of a real F355 at
  // 6,400-7,300 rpm, used only for measurements): [multiple of the firing note, dB, Q, in from, full at]
  orderEq: [[1.25, 4, 7, 1500, 3500, 0, 0, 'load'], [1.75, 7, 8, 1500, 3500, 0, 0, 'load'],
    [2, 3, 8, 1500, 3500, 0, 0, 'load'], [2.25, 4, 9, 1500, 3500, 0, 0, 'load'], [2.75, 2, 10, 1500, 3500, 0, 0, 'load'],
    [3, 3, 6, 1500, 3500, 0, 0, 'load'], [3.25, 4, 6, 1500, 3500, 0, 0, 'load'], [3.5, 4, 6, 1500, 3500, 0, 0, 'load'],
    [4, 2, 5, 1500, 3500, 0, 0, 'load'], [4.5, 6, 5, 1500, 3500, 0, 0, 'load'], // broad, gentle lifts up top: no whistling lines
    // the V8 growl underneath: the bank note (half the firing note) and 3/4 of it, through the whole rev range
    // (faded out above ~4,500: up there the bank note is already strong on its own)
    [0.5, 8, 2.5, 1300, 2300, 4500, 6500], [0.75, 10, 3, 1300, 2300, 4500, 6500]],
  rpmEq: [[1500, 0.8, 7, 4500, 8000], [120, 0.9, -3, 3000, 7000]], // the top opens, the deepest lows thin
  rasp: [1900, 0.12, 0.12], rumble: [320, 0.05, 0.25], intake: [700, 0.1, 0.03],
  flowRoar: 0.25, intakeRoar: 0.1,          // clean: very little rush of air through the pipes or intake
  itb: { mix: 0.6 },                         // with ITBs fitted, 30% of the full trumpet sound (0.6 x ITB_LEVEL 0.5) on its own sound
  room: 0.3, diffuse: 0.5,                   // less of the outdoor room: its fixed comb rang like a whistle behind the engine
  level: 0.6 };

// ---- ITBs heard on their own (set({ intake: 'itb', solo: 'itb' })): the six is the M20 with the
// standard ITB voice; the four is a high-revving inline-four on open trumpets. It fires every 180
// degrees, so each trumpet's gulp ends as the next begins: short, separate gulps with hard edges,
// a raspier honk (its note is lower than the six's at the same revs, but richer in overtones), more rush of air, and pairs 1+4 and 2+3
// breathing a little differently (a once-a-turn beat, not the six's growl)
ENGINES.itb4 = { ...ENGINES.k24, label: 'Inline-four on ITBs', idleRpm: 950, redline: 8200, vtec: null, zing: null,
  itb: { width: 0.8, skew: 2.6, uneven: 0.8, spread: 6, jitter: 0.07, octave: 0.25, level: 0.5,
    roar: 1.8, roarBand: [500, 3200], duck: 3.6, box: 0.0024, boxRing: 0.25, boxDamp: 2600, boom: [130, 1.0, 5],
    lowCut: 70, drone: [[520, 1.4, -3], [850, 1.4, -3]], rasp: [[1800, 1.0, 5], [3600, 0.8, 4]],
    hiss: 0, bark: [900, 0.03, 3.5], barkGain: 6, idleFloor: 0.3, soloAir: 1.6 } };

export const IDLE_RPM = ENGINES.m20.idleRpm;

// Exhaust presets, applied on top of the engine profile. open: muffler cutoff multiplier;
// bodyDb/droneDb: extra resonance; droneHz: resonance shift; refl: less pipe reflection
// (straighter pipe); rumble/rasp/crack: turbulence and afterfire crack; pops: most pops per
// lift-off; level: drive into the output stage; lope: choppy cammed idle (0 none .. 1 heavy);
// idleHit: how hard idle firings hit (louder idle); sub: low cut in Hz (less mud, more punch);
// sizzle: crackly top end riding on the pulses.
export const EXHAUSTS = {
  stock:  { open: 1.0, bodyDb: 0,   droneDb: 0,   droneHz: 1.0,  refl: 0,    rumble: 0.8, rasp: 0.7, crack: 0.35, pops: 1.6, level: 1.0,  lope: 0,    idleHit: 1.0, sub: 28, sizzle: 0 },
  street: { open: 2.0, bodyDb: 4,   droneDb: 2,   droneHz: 1.15, refl: 0.1,  rumble: 1.4, rasp: 1.8, crack: 0.8,  pops: 3.0, level: 1.25, lope: 0.8,  idleHit: 1.8, sub: 38, sizzle: 0.5 },
  race:   { open: 2.8, bodyDb: 5.5, droneDb: 3,   droneHz: 1.22, refl: 0.16, rumble: 2.0, rasp: 3.2, crack: 1.0,  pops: 4.1, level: 1.5,  lope: 1.0,  idleHit: 2.5, sub: 44, sizzle: 1.0 },
};

// Cams (set({ cams: 'street' | 'track' })). Long-duration cams let exhaust back in at low revs, so an
// idle burns unevenly: a couple of weak firings, then a few hard ones, over and over. lope: how far
// the firings are pushed towards CAM_CHOP; surge: how much the crank speeds up and slows with it;
// range: rpm above idle where it has smoothed out; hit, db: a little louder at idle, and everywhere.
export const CAMS = {
  stock: { lope: 0, surge: 0, range: 400, hit: 0, db: 0 },
  street: { lope: 0.75, surge: 0.018, range: 700, hit: 0.25, db: 0.8 },
  track: { lope: 1.25, surge: 0.04, range: 1300, hit: 0.5, db: 1.6 },
};
// One lope (two engine cycles) of firing strengths, spread over however many firings the engine has.
export const CAM_CHOP = [1.45, 1.3, 1.1, 0.95, 0.7, 0.4, 0.25, 0.3, 0.55, 1.0, 1.25, 1.4];

/** 'stock' | 'street' | 'race', or a number 0 (stock) .. 1 (race) for older callers. */
// Turbo sizes: whistle range (Hz at a still and a full-speed shaft), how fast the shaft spins
// up and down (s), the boost model (rpm where boost starts, rpm to full, lag s), flutter rate
// (the synth's own flutter: used only until the recorded one, clip, has been sent over).
export const TURBOS = {
  small: { fw: [2400, 7200], shaftUp: 0.3, shaftDown: 0.85, spool: 2200, range: 1200, lag: 0.3, flutter: [15, 8], whistle: 1, clip: 'small' },
  big:   { fw: [1800, 5800], shaftUp: 0.55, shaftDown: 1.3, spool: 3900, range: 1600, lag: 0.85, flutter: [11, 7], whistle: 0.85, clip: 'big' },
  // a factory turbo (engines with factoryTurbo): a light spool and a soft 'poof' from the
  // stock recirculating bypass valve on a lift, no flutter
  // with a blow-off valve fitted the air vents out of it, not back through the turbo: no flutter,
  // a sharp 'pssh' (bov: the hiss's peak at the opening and as it dies away, Hz)
  smallBov: { fw: [2400, 7200], shaftUp: 0.3, shaftDown: 0.85, spool: 2200, range: 1200, lag: 0.3, flutter: [0, 0], whistle: 1, lift: 'bov', bov: [5600, 2600] },
  bigBov: { fw: [1800, 5800], shaftUp: 0.55, shaftDown: 1.3, spool: 3900, range: 1600, lag: 0.85, flutter: [0, 0], whistle: 0.85, lift: 'bov', bov: [4600, 2000] },
  factory: { fw: [2200, 5600], shaftUp: 0.35, shaftDown: 0.75, spool: 2400, range: 1600, lag: 0.35, flutter: [0, 0], whistle: 0.06, rush: 0.2, lift: 'poof' },
};

export function exhaustName(x) {
  if (typeof x === 'string') return EXHAUSTS[x] ? x : 'stock';
  return x < 0.3 ? 'stock' : x < 0.8 ? 'street' : 'race';
}

/** rpm during the start-up: starter turning it over, catch, flare, settle. t = seconds since key turned. */
export function crankRpm(t, idle = IDLE_RPM, flare = 1450) {
  if (t < 0.15) return 260 * (t / 0.15);
  if (t < 1.0) return 250;
  if (t < 1.25) return 250 + (flare - 250) * ((t - 1.0) / 0.25);
  return idle + (flare - idle) * Math.exp(-(t - 1.25) / 0.45);
}

export class Biquad {
  constructor() { this.b0 = 1; this.b1 = this.b2 = this.a1 = this.a2 = 0; this.z1 = this.z2 = 0; }
  set(type, f, q, gainDb, fs) {
    f = Math.min(Math.max(f, 10), fs * 0.45);
    const w = TAU * f / fs, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q);
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else { // peaking
      const A = Math.pow(10, gainDb / 40);
      b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A;
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }
  run(x) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}

export class Delay {
  constructor(n) { this.buf = new Float32Array(n); this.i = 0; }
  write(x) { this.buf[this.i] = x; this.i = (this.i + 1) % this.buf.length; }
  read(d) { // d samples ago, fractional
    const n = this.buf.length, p = this.i - 1 - d, i0 = Math.floor(p), fr = p - i0;
    const a = this.buf[((i0 % n) + n) % n], b = this.buf[(((i0 + 1) % n) + n) % n];
    return a + (b - a) * fr;
  }
}

export function randn() { // cheap gaussian-ish
  return (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;
}

// ITBs (individual throttle bodies, set({ intake: 'itb' })): every cylinder breathes through
// its own trumpet, so the intake is heard directly. Each intake stroke pulls one smooth gulp
// of air through its trumpet; what comes out of the open mouth is the change in that flow.
// Six smooth gulps a cycle make a deep, clean note on the firing frequency (no sharp edges,
// so nothing ticks), and because no two trumpets breathe quite alike, a lumpy growl at the
// engine-cycle rate around it. With the throttles shut they add nothing. An engine can
// override any of these with its own `itb: {...}`.
// How much of the ITB overlay goes on top of an engine's own sound, on every engine (an engine's
// itb.mix scales it further); the trumpets on their own (solo) are always at full strength.
export const ITB_LEVEL = 0.5;

export const ITB = {
  width: 1.0,     // one gulp lasts this many firing intervals
  skew: 1.8,      // >1: the gulp builds fast and tails off (sets the overtones); it always
                  // starts and ends with zero slope, so it never clicks
  uneven: 2.0,    // how differently the trumpets breathe: the growl
  spread: 10,     // and how far apart in timing (crank degrees)
  jitter: 0.08,   // stroke-to-stroke variation
  octave: 0.55,   // every other trumpet breathes harder: a strong note an octave below the
                  // firing note, so the whole thing sounds an octave deeper
  level: 0.4,     // the note
  roar: 1.2,      // rush of air through the trumpets
  roarBand: [300, 2200],
  duck: 3.6,      // how much of the exhaust the trumpets cover up on the throttle
  tick: 0,        // valve-train tick left on the throttle
  // carbon airbox around the trumpets: a stiff, barely damped box. Sound bounces between its
  // walls (a hollow ring at the box's modes) and the air in it bounces on its snout (a deep boom)
  box: 0.0045,    // wall-to-wall round trip, seconds (a big box: rings deep, near 220, 440, 660 Hz)
  boxRing: 0.5,  // how long it rings (carbon: stiff, little damping)
  boxDamp: 1600, // the box's walls soak up the highest part of each bounce (Hz)
  boom: [80, 1.0, 9], // the snout's Helmholtz boom: Hz, Q, dB
  // the whole car with ITBs fitted (exhaust and all):
  lowCut: 70,             // no deep rumble below this
  drone: [[520, 1.4, -7], [850, 1.4, -7]], // 400-1000 Hz drone taken down: Hz, Q, dB
  rasp: [[1700, 1.0, 4.5], [3900, 0.8, 3.5]], // upper-mid rasp: +2 dB 1-2.5 kHz, +4 dB 2.5-6 kHz
  // air sucking through the trumpets: noise above ~5 kHz, gently rolled off above 14 kHz,
  // a steady floor plus a swell with the throttle (not the revs)
  hiss: 0, hissBand: [5000, 14000],
  hissFloor: 0.45, // share of it that stays at idle and between blips; the throttle swells it on top
  // the intake bark: a resonance around 700-900 Hz (higher with the revs) that barks on each
  // blip and lets go: it follows the throttle opening, 30 ms attack, 60 ms release
  bark: [700, 0.03, 3.5], barkGain: 6, barkAttack: 0.03, barkRelease: 0.06,
  // heard on their own (solo), as a mic over the trumpets hears them (matched to a recording of a
  // real M20 on ITBs): on the throttle a little less 70-150 Hz and a lot of air on top; off it the
  // trumpets go breathy, a broadband hiss of air through the barely open plates, not a low hum
  solo: {
    onLowDb: -7,                  // 70-150 Hz on the throttle (-5 measured; the peak's skirts share it)
    offLowDb: -13, split: 180,     // below 150 Hz off the throttle (split a little above, so 70-150 drops fully)
    breath: 0.182, breathBand: [380, 1600], breathRpm: 1.25, breathCap: 1.4, breathLow: [650, 1.2, 0.358], // and a hollow 400-1000 Hz core: Hz, Q, gain; // louder the faster it spins: more air drawn past the plates // the breathy hiss off the throttle (400 Hz-6 kHz)
    airOn: 0.2, airOff: 0.065, airBand: [6000, 14000], // air on top, on and off the throttle
  },
};
// how each trumpet differs from the average (firing order), scaled by `uneven`
export const ITB_UNEVEN = [0.26, 0.05, -0.23, -0.22, 0.25, -0.1, 0.15, -0.16];

export class M20Dsp {
  constructor(fs) {
    this.mode = 'off';         // off | crank | run | stopping | direct
    this.clock = 0; this.modeT0 = 0; this.stopFrom = 0;
    this.target = { rpm: IDLE_RPM, throttle: 0, exhaust: 'stock', ignition: 1, starter: 0, idleRpm: IDLE_RPM };
    this.c = { rpm: 0, throttle: 0, ignition: 0, starter: 0, idleRpm: IDLE_RPM };
    this.X = { ...EXHAUSTS.stock };   // current exhaust voicing, glides to the chosen preset
    this.cycleN = 0;                  // engine cycles, for the every-other-cycle chop
    this.zingAmp = 0;
    // naturalness: a slow random drift of the engine speed (a real idle control hunts at
    // random, not on a regular wave), and a small outdoor 'room': ground and nearby reflections
    this.wander = 0; this.wanderT = 0;
    this.refl = new Delay(4096); this.reflLp = new Biquad().set('lp', 3500, 0.7, 0, fs);
    this.ap = [113, 337, 541, 773].map((n) => ({ d: new Delay(n + 1), n }));
    this.roomLp = new Biquad().set('lp', 2800, 0.7, 0, fs); this.roomHp = new Biquad().set('hp', 120, 0.7, 0, fs);
    this.envF = 0;
    this.vtecOn = false; this.vtecS = 0; this.vtecWas = false; this.vtecKick = 0; // i-VTEC high cam (engines that have it)
    this.roarLp = new Biquad().set('lp', 3400, 0.6, 0, fs);   // exhaust flow roar (before the muffler)
    this.intakeRoar = new Biquad(); this.zj = 0;
    this.itbOn = 0; this.itbSet = ''; this.itbPrev = 0; this.itbLim = 0; this.itbLimHold = 0;
    this.itbRoarHp = new Biquad(); this.itbRoarLp = new Biquad(); this.itbDc = new Biquad();
    this.itbEq = [new Biquad(), new Biquad(), new Biquad(), new Biquad(), new Biquad(), new Biquad()]; // low cut x2, drone, rasp x2, drone
    this.itbHiss = [new Biquad(), new Biquad(), new Biquad()]; this.itbPost = [new Biquad(), new Biquad()]; this.itbBark = new Biquad();
    this.itbThrSlow = 0; this.itbEqW = 0; this.itbBarkEnv = 0; this.itbBarkSrc = 0;
    this.itbBox = new Delay(2048); this.itbBoxLp = 0; this.itbBoxA = 0; this.itbBoom = new Biquad();
    // turbo state: boost and shaft speed 0..1, lift-off envelopes and oscillator phases
    this.T = { on: 0, boost: 0, shaft: 0, armed: false, flut: 0, flutRate: 0, flutPh: 0,
               flutA: 1, whPh: 0, whPh2: 0, whAmp: 0, poof: 0, poofAtk: 1, bov: 0, bovT: 0, bovAtk: 1 };
    this.tBovHp = new Biquad(); this.tBovHp2 = new Biquad(); this.tBov = new Biquad(); this.tBovLp = new Biquad();
    this.tBovThump = new Biquad().set('bp', 260, 1.2, 0, fs); // the valve snapping open
    this.tWhoosh = new Biquad();
    this.tWhNoise = new Biquad(); this.tWhNoise2 = new Biquad(); // airy part of the whistle
    this.cabin = new Biquad().set('lp', 20000, 0.7, 0, fs); this.cabinHz = 20000; // in-car muffling
    this.tFlut = new Biquad().set('bp', 900, 0.6, 0, fs);   // a broad, breathy chatter
    this.tFlutLo = new Biquad().set('lp', 450, 0.7, 0, fs);
    this.tPoof = new Biquad().set('bp', 800, 0.6, 0, fs);   // a soft, breathy puff
    this.tPoofLo = new Biquad().set('lp', 1800, 0.7, 0, fs);
    this.subHz = 28;
    this.camS = { lope: 0, surge: 0, range: 400, hit: 0, db: 0 }; this.pitchS = 1; // cams and bore, gliding to what's fitted
    this.scOn = 0; this.scAmp = 0; this.scPh = 0; this.scAir = new Biquad(); // supercharger
    this.onCycle = null;
    this.fs = fs;
    this.phase = 0;            // engine cycle, 0..1 = cycleDeg crank degrees
    this.t = 0;
    this.hdrA = new Delay(512); this.hdrB = new Delay(512);
    this.pipe = new Delay(4096); this.pipe2 = new Delay(4096);
    this.pipeLp = 0; this.pipeLp2 = 0;
    this.useEngine('m20');
    this.thrS = 0; this.rpmS = 800;
    this.muffLp = new Biquad(); this.muffLp2 = new Biquad();
    this.body = new Biquad(); this.drone = new Biquad(); this.mid = new Biquad();
    this.orderEq = Array.from({ length: 12 }, () => new Biquad());
    this.eq = Array.from({ length: 10 }, () => new Biquad()); this.eqFor = '';
    this.rpmEq = [new Biquad(), new Biquad()];
    this.stIdle = Array.from({ length: 10 }, () => new Biquad()); this.stRev = Array.from({ length: 10 }, () => new Biquad()); this.revW = 0; this.revL = 0; this.stNear = 1; this.cutS = 0; this.limS = 0; this.limPh = 0;
    this.dcHp = new Biquad().set('hp', 28, 0.7, 0, fs);
    this.raspBp = new Biquad(); this.raspLp1 = new Biquad(); this.raspLp2 = new Biquad(); this.raspHp = new Biquad().set('hp', 900, 0.7, 0, fs);
    this.rumbleBp = new Biquad(); this.rumbleLp = new Biquad().set('lp', 1200, 0.5, 0, fs);
    this.intakeBp = new Biquad();
    this.tickHp = new Biquad().set('hp', 3500, 0.7, 0, fs);
    this.sizzleBp = new Biquad().set('bp', 2000, 0.9, 0, fs); // a band, not full-range hiss
    this.starterBp = new Biquad().set('bp', 1100, 0.9, 0, fs);
    this.starterPh = 0;
    this.tickEnv = 0;
    this.popEnv = 0;           // pressure kick from an afterfire, goes through the exhaust
    this.popLp = 0;
    this.offT = 0;             // seconds since the throttle closed
    this.popArmed = false;     // was there real load at high rpm before the lift?
    this.popBudget = 0;        // pops left for this lift-off
    this.coef = 0;
    // scope: one engine cycle of output, posted ~12x/s
    this.cyc = new Float32Array(Math.ceil(fs * 0.4)); this.cycN = 0; this.sincePost = 0;
  }

  /** Switch engine profile (a key of ENGINES). Keeps running at the current rpm. */
  useEngine(name) {
    const E = ENGINES[name];
    if (!E) return;
    this.engine = name;
    this.E = E;
    const n = E.firing.length;
    // per-cylinder character (in firing order): a real engine is never perfectly even
    this.jit = new Float32Array(n).fill(1);
    this.tjit = new Float32Array(n);   // per-cycle timing scatter, crank degrees
    this.pop = new Float32Array(n);
    this.lastX = new Float32Array(n).fill(1);
    this.itbJ = new Float32Array(n).fill(1);
    this.itbSet = ''; this.eqFor = '';  // per-engine filter caches (a new custom profile keeps the name)
    this.coef = 0;                      // refresh filters on the next block
  }

  /** Values from the game: { rpm, throttle (0..1), exhaust ('stock' | 'street' | 'race'), idleRpm, engine },
   *  and in 'direct' mode also { ignition (0/1), starter (0/1) }. */
  set(v) {
    // a whole engine profile built elsewhere (the engine builder): installed as 'custom'
    if (v.profile) { ENGINES.custom = v.profile; this.useEngine('custom'); const { profile, ...rest } = v; v = rest; }
    else if (v.engine && v.engine !== this.engine) this.useEngine(v.engine);
    Object.assign(this.target, v);
  }

  /** 'crank' (key start), 'start' (straight to idle), 'stop' (key off),
   *  'direct' (the game's engine model drives rpm, ignition and starter itself). */
  command(cmd) {
    this.modeT0 = this.clock;
    const idle = this.target.idleRpm;
    if (cmd === 'crank') { this.mode = 'crank'; this.target.rpm = idle; this.target.throttle = 0; }
    else if (cmd === 'start') { this.mode = 'run'; this.target.rpm = idle; this.rpmS = idle; }
    else if (cmd === 'stop') { this.mode = 'stopping'; this.stopFrom = this.rpmS; }
    else if (cmd === 'direct') { this.mode = 'direct'; this.rpmS = this.target.rpm; }
  }

  // 58 mm turbo: boost builds from about 2,600 rpm to full around 4,300 rpm under load, with
  // about half a second of lag; the shaft keeps spinning down for a while after a lift
  _turbo(n, t, c) {
    const T = this.T, dt = n / this.fs;
    // set({ turbo: 1 }) fits the aftermarket turbo; engines with a factoryTurbo always have
    // their stock one otherwise
    const fitted = t.turbo ? 1 : this.E.factoryTurbo ? 1 : 0;
    T.on += (fitted - T.on) * Math.min(1, dt / 0.15);
    if (T.on < 0.001 && !fitted) { T.boost = T.shaft = T.flut = T.poof = T.bov = 0; return; }
    const r = this.rpmS, Z = t.turbo ? TURBOS[t.turboSize] || TURBOS.small : TURBOS[this.E.factoryTurbo] || TURBOS.small;
    // a lift only counts once the throttle stays shut a moment: rev-limiter cuts (about
    // 0.07 s) keep the boost, a real lift or a gear change (0.2 s or more) lets it go
    // closed, or on its way there (a pedal easing shut, below 85% and falling): the lift starts
    // as the foot comes off, not once the throttle has finished closing
    const falling = c.throttle < 0.85 && c.throttle < (T.prevThr ?? 0) - 1e-4;
    T.prevThr = c.throttle;
    T.closedT = c.throttle < 0.15 || (falling && T.closedT > 0) || (falling && T.armed) ? (T.closedT || 0) + dt : 0;
    if (c.throttle >= 0.15) T.lastThr = c.throttle;
    const th = T.closedT > 0 && T.closedT < 0.09 ? (T.lastThr || 0) : c.throttle;
    if (typeof t.boost === 'number') {
      T.boost = Math.min(1, Math.max(0, t.boost)); // the game's own boost
    } else {
      // 48 mm (GT2860-class): boost from about 2,200 rpm, full by about 3,400, short lag
      const tgt = th * Math.min(1, Math.max(0, (r - Z.spool) / Z.range));
      const tau = tgt > T.boost ? Z.lag : th < 0.15 ? 0.12 : 0.25;
      T.boost += (tgt - T.boost) * Math.min(1, dt / tau);
    }
    const shaftT = Math.max(T.boost, (0.1 + 0.25 * th) * Math.min(1, r / 7000));
    T.shaft += (shaftT - T.shaft) * Math.min(1, dt / (shaftT > T.shaft ? Z.shaftUp : Z.shaftDown));
    T.Z = Z;
    // lift-off with boost: compressor flutter, or a factory bypass valve's soft poof
    if (th > 0.5) T.armed = true;
    // a lift counts after 20 ms off the gas, or 90 ms while the rev limiter is cutting (its cuts
    // are shorter than that, so they never set it off)
    if (T.armed && T.closedT >= (t.cut ? 0.09 : 0.02)) {
      T.armed = false;
      if (T.boost > 0.15 && fitted && Z.lift === 'bov') {
        // a blow-off valve: the boost vents to the air, harder the more there was
        T.bov = Math.min(1, 0.25 + 0.75 * T.boost); T.bovT = 0; T.bovAtk = 0;
      } else if (T.boost > 0.15 && fitted && Z.lift === 'poof') {
        const rf = Math.min(1, Math.max(0, (r - 2200) / 4300));
        T.poof = Math.min(1, T.boost * (0.35 + 0.65 * rf)); T.poofAtk = 0;
      } else if (T.boost > 0.15 && fitted && Z.lift !== 'quiet') {
        // the higher the revs you lift at, the more air surges back: soft from low rpm,
        // full strength near the top, and still scaled by the boost you had
        const rf = Math.min(1, Math.max(0, (r - 2200) / 4300));
        T.flut = Math.min(1, T.boost * (0.05 + 0.95 * Math.pow(rf, 1.5)));
        T.flutRate = Z.flutter[0] + Z.flutter[1] * T.boost + 5 * rf; T.flutPh = 0;
        // the recorded flutter (set({ flutterClips: { small, big } }), Float32Arrays at this rate)
        const clip = Z.clip && t.flutterClips?.[Z.clip];
        if (clip) { T.clip = clip; T.clipPos = 0; T.clipGain = Math.pow(T.flut, 0.6); T.clipFade = 1; T.flut = 0; }
      }
    }
  }

  _control(n) {
    const c = this.c, t = this.target, dt = this.clock - this.modeT0;
    // lift-off tracking for afterfire pops
    if (c.throttle < 0.06) {
      if (this.offT === 0 && this.popArmed && this.rpmS > 3500) {
        this.popBudget = this.target.popCount != null
          ? this.target.popCount // tuned ECU: exactly this many
          : Math.floor(Math.random() * this.X.pops * (this.E.popMul || 1)); // stock 0-1, street 0-2, race 0-4 (more on a rotary)
      }
      this.popArmed = false;
      this.offT += n / this.fs;
    } else {
      this.offT = 0;
      if (c.throttle > 0.6 && this.rpmS > 3500) this.popArmed = true;
    }
    const P = EXHAUSTS[exhaustName(t.exhaust)], loudOnly = this.E.exhaustLoud;
    // (an engine with exhaustLoud keeps the stock voicing and takes only the louder pipe's level and
    // its more open muffler)
    for (const k in P) this.X[k] += ((loudOnly && k !== 'level' && k !== 'open' ? EXHAUSTS.stock[k] : P[k]) - this.X[k]) * 0.03; // ~0.1 s glide when you swap pipes
    c.idleRpm = t.idleRpm;
    if (this.mode === 'crank') {
      c.rpm = crankRpm(dt, t.idleRpm, this.E.crankFlare); c.throttle = 0;
      c.starter = dt < 1.05 ? 1 : 0; c.ignition = dt >= 0.95 ? 1 : 0;
      if (dt >= CRANK_SECONDS) { this.mode = 'run'; t.rpm = c.rpm; }
    } else if (this.mode === 'run') {
      c.rpm = t.rpm; c.throttle = t.throttle; c.ignition = 1; c.starter = 0;
    } else if (this.mode === 'direct') {
      c.rpm = t.rpm; c.throttle = t.throttle; c.ignition = t.ignition; c.starter = t.starter;
    } else if (this.mode === 'stopping') {
      c.rpm = Math.max(0, this.stopFrom * (1 - dt / 0.9)); c.throttle = 0; c.ignition = 0; c.starter = 0;
      if (dt > 0.9) this.mode = 'off';
    } else {
      c.rpm = 0; c.throttle = 0; c.ignition = 0; c.starter = 0;
    }
    this._turbo(n, t, c);
    this.clock += n / this.fs;
  }

  pulse(xDeg, width, sharp = 0, tail = 0) {
    // engines with a long blowdown tail (the rotary): sharp start, then the gas keeps flowing
    // and decays over `tail` degrees, so there is no silence between firings
    if (tail > 0) {
      if (xDeg <= 0 || xDeg > width + tail * 6) return 0;
      if (xDeg < width) { const u = xDeg / width; return sharp * u + (1 - sharp) * u * u * (3 - 2 * u); }
      return Math.exp(-(xDeg - width) / tail);
    }
    // exhaust blowdown: smooth rise and decay (a sharp edge here = buzz). A rotary's port
    // opens all at once, so it blends towards a sharper start.
    if (xDeg <= 0 || xDeg > width * 7) return 0;
    const u = xDeg / width;
    const smooth = u * u * Math.exp(2 * (1 - u));
    return sharp > 0 ? smooth * (1 - sharp) + u * Math.exp(1 - u) * sharp : smooth;
  }

  /** Fill `out` (Float32Array) with the next block of sound. */
  process(out) {
    const fs = this.fs, N = out.length;
    this._control(N);
    const C = this.c;

    // block-rate coefficient updates
    const thr0 = C.throttle, rpm0 = C.rpm, X = this.X;
    // filters are recalculated every block (128 samples): stepping them less often leaves a faint
    // 'digital' buzz at the update rate behind the engine as the revs and the tracking filters move
    if (this.coef++ % (this.E.stateEq || this.E.orderEq ? 1 : 4) === 0) {
      const E = this.E, m = E.muff, open = X.open * (1 - 0.22 * this.T.on); // the turbine muffles a bit
      // the muffler lets more through as the revs rise: a higher-pitched note up top, idle as before
      this.muffLp.set('lp', (m[0] + m[1] * thr0 + rpm0 * m[2] * (E.muffRpm ?? 1.5)) * open, 0.6, 0, fs);
      this.tWhoosh.set('bp', 1100 + 3200 * this.T.shaft, 1.3, 0, fs);
      if (this.T.on > 0.001) { // the whistle's airy band follows the shaft
        const Zw = this.T.Z || TURBOS.small, fwB = Zw.fw[0] + (Zw.fw[1] - Zw.fw[0]) * this.T.shaft;
        this.tWhNoise.set('bp', fwB, 30, 0, fs); this.tWhNoise2.set('bp', fwB, 30, 0, fs);
        if (this.T.bov > 0.0005 && Zw.bov) { // the hiss falls in pitch as the pressure drops
          const u = Math.min(1, this.T.bovT / 0.35), f = Zw.bov[0] * Math.pow(Zw.bov[1] / Zw.bov[0], u);
          this.tBov.set('bp', f, 1.4, 0, fs); this.tBovHp.set('hp', 1100, 0.7, 0, fs); this.tBovHp2.set('hp', 1100, 0.7, 0, fs);
          this.tBovLp.set('lp', Math.min(14000, f * 2.4), 0.7, 0, fs);
        }
      }
      this.muffLp2.set('lp', (m[3] + m[4] * thr0 + rpm0 * (E.muffRpm2 ?? 0.18)) * open, 0.5, 0, fs);
      this.body.set('pk', E.body[0], 1.1, E.body[1] + X.bodyDb, fs);
      this.drone.set('pk', E.drone[0] * X.droneHz, 1.6, E.drone[1] + X.droneDb, fs);
      if (E.mid) this.mid.set('pk', E.mid[0], 1.4, E.mid[1], fs);
      if (E.eq && this.eqFor !== this.engine) { this.eqFor = this.engine; E.eq.forEach(([hz, q, db], k) => this.eq[k].set('pk', hz, q, db, fs)); }
      if (E.stateEq) { // idle voice vs revving voice: weight from throttle and revs
        const idl = this.c.idleRpm || 800;
        // mostly the throttle; the revs alone (coasting) bring in only a little of the revving voice
        const wt = Math.min(1, Math.max(0, Math.max(this.thrS * 1.5, 0.35 * (this.rpmS - idl * 1.25) / 2000)));
        this.revW = wt; this.revL = Math.min(1, this.thrS * 1.5); // level follows the throttle only
        // the idle voice only near idle (its fixed peaks would otherwise grab whatever harmonic passes them
        // on a coast-down)
        const near = Math.min(1, Math.max(0, 1 - (this.rpmS - idl * 1.1) / 500));
        // off the throttle away from idle (a coast-down) the level can have its own setting (coastDb)
        this.stNear = Math.min(1, Math.max(0, 1 - (this.rpmS - idl * 1.25) / 1500));
        E.stateEq.idle.forEach(([hz, q, db], k) => this.stIdle[k].set('pk', hz, q, db * (1 - wt) * near, fs));
        E.stateEq.rev.forEach(([hz, q, db], k) => this.stRev[k].set('pk', hz, q, db * wt, fs));
      }
      if (E.rpmEq) E.rpmEq.forEach(([hz, q, db, r0, r1], k) => {
        this.rpmEq[k].set('pk', hz, q, db * Math.min(1, Math.max(0, (this.rpmS - r0) / (r1 - r0))), fs);
      });
      if (E.orderEq) { // follow the firing note (crank rpm / 60 x firings per turn)
        const ff = Math.max(10, this.rpmS) / 60 * E.firing.length * 360 / (E.cycleDeg || 720) * (E.pitch || 1) * this.pitchS;
        const coast = 1 - Math.min(1, this.thrS * 3); // 1 off the throttle, 0 from a third of the pedal
        E.orderEq.forEach(([h, db, q, r0, r1, r2, r3, only, r4, r5], k) => {
          const rs = this.rpmS, ramp = (a, b) => Math.min(1, Math.max(0, (rs - a) / (b - a)));
          const fade = (r1 ? ramp(r0, r1) : 1) * (r3 ? 1 - ramp(r2, r3) : 1) * (only === 'coast' ? coast : only === 'load' ? 1 - coast : 1) * (r5 ? 1 - ramp(r4, r5) : 1); // in over r0-r1, out over r2-r3 (and r4-r5)
          this.orderEq[k].set('pk', Math.min(fs * 0.45, h * ff), q, db * fade, fs);
        });
      }
      this.raspBp.set('bp', E.rasp[0] + rpm0 * E.rasp[1], 0.6, 0, fs);
      if (E.raspLp) { this.raspLp1.set('lp', E.raspLp, 0.7, 0, fs); this.raspLp2.set('lp', E.raspLp, 0.7, 0, fs); }
      this.rumbleBp.set('bp', E.rumble[0] + rpm0 * E.rumble[1], 0.45, 0, fs);
      this.intakeBp.set('bp', E.intake[0] + rpm0 * E.intake[1], 1.4, 0, fs);
      this.intakeRoar.set('bp', 500 + rpm0 * 0.12, 0.7, 0, fs);
      const I = this.E.itb ? { ...ITB, ...this.E.itb } : ITB;
      if (this.itbSet !== this.engine) { // ITB voicing only changes with the engine
        this.itbSet = this.engine; this.I = I;
        this.itbRoarHp.set('hp', I.roarBand[0], 0.6, 0, fs); this.itbRoarLp.set('lp', I.roarBand[1], 0.6, 0, fs);
        this.itbDc.set('hp', 45, 0.7, 0, fs);
        this.itbBoom.set('pk', I.boom[0], I.boom[1], I.boom[2], fs);
        this.itbBoxA = 1 - Math.exp(-2 * Math.PI * I.boxDamp / fs);
        // a partial mix scales the whole-car EQ itself (each boost and cut, and the low cut moved down),
        // rather than blending in a little of the filtered sound, whose phase shifts would cancel the lows
        const mx = (I.mix ?? 1) * ITB_LEVEL, lc = mx < 1 ? Math.max(10, I.lowCut * mx) : I.lowCut;
        this.itbEq[0].set('hp', lc, 0.6, 0, fs); this.itbEq[1].set('hp', lc, 0.9, 0, fs);
        this.itbPost[0].set('hp', lc, 0.6, 0, fs); this.itbPost[1].set('hp', lc, 0.9, 0, fs);
        this.itbEq[2].set('pk', I.drone[0][0], I.drone[0][1], I.drone[0][2] * mx, fs);
        this.itbEq[5].set('pk', I.drone[1][0], I.drone[1][1], I.drone[1][2] * mx, fs);
        this.itbEq[3].set('pk', I.rasp[0][0], I.rasp[0][1], I.rasp[0][2] * mx, fs);
        this.itbEq[4].set('pk', I.rasp[1][0], I.rasp[1][1], I.rasp[1][2] * mx, fs);
        this.itbHiss[0].set('hp', I.hissBand[0], 0.7, 0, fs); this.itbHiss[1].set('hp', I.hissBand[0], 0.7, 0, fs);
        this.itbHiss[2].set('lp', I.hissBand[1], 0.5, 0, fs);
        this.itbBarkAtk = 1 - Math.exp(-1 / (I.barkAttack * fs)); this.itbBarkRel = 1 - Math.exp(-1 / (I.barkRelease * fs));
        const S = I.solo, B = () => new Biquad();
        this.soloF = { // Linkwitz-Riley split at 150 Hz (the two halves sum back flat), the low bump, the hiss and the air
          hp: [B().set('hp', S.split, 0.7071, 0, fs), B().set('hp', S.split, 0.7071, 0, fs)], lp: [B().set('lp', S.split, 0.7071, 0, fs), B().set('lp', S.split, 0.7071, 0, fs)],
          pk: B().set('pk', 105, 0.8, S.onLowDb, fs),
          br: [B().set('hp', S.breathBand[0], 0.7, 0, fs), B().set('lp', S.breathBand[1], 0.5, 0, fs)], brLo: B().set('bp', S.breathLow[0], S.breathLow[1], 0, fs),
          air: [B().set('hp', S.airBand[0], 0.7, 0, fs), B().set('hp', S.airBand[0], 0.7, 0, fs), B().set('lp', S.airBand[1], 0.7, 0, fs)],
        };
        // per-engine band trims: Linkwitz-Riley splits at 85 (a little above 70, so the whole of
        // 20-70 Hz takes the cut), 400, 1000 and 2500 Hz
        const lr = (t, f) => [B().set(t, f, 0.7071, 0, fs), B().set(t, f, 0.7071, 0, fs)];
        this.soloBands = [85, 400, 1000, 2500].map((f) => ({ lp: lr('lp', f), hp: lr('hp', f) }));
        this.soloBody = B().set('bp', 230, 1.1, 0, fs);
        this.soloBandOut = new Float64Array(5);
        this.soloPost = { lp: lr('lp', 85), hp: lr('hp', 85) }; // the sub cut again after the output stage
      }
    }
    if (this.I && this.itbOn > 0.001) this.itbBark.set('bp', this.I.bark[0] + rpm0 * this.I.bark[1], this.I.bark[2], 0, fs);
    // ITBs, or a tenth of their sound from an open filter
    const itbT = this.target.intake === 'itb' ? 1 : this.target.intake === 'pod' ? 0.1 : 0;
    const K = this.camS, KT = CAMS[this.target.cams] || CAMS.stock;
    for (const k in KT) K[k] += (KT[k] - K[k]) * 0.03;
    this.pitchS += ((this.target.pitch || 1) - this.pitchS) * 0.03;
    const camGain = Math.pow(10, K.db / 20), scT = this.target.supercharger ? 1 : 0;
    this.scAir.set('bp', 700 + this.rpmS * 0.35, 0.9, 0, fs);

    const E = this.E, ncyl = E.firing.length;
    const cyc = E.cycleDeg || 720, revs = cyc / 360, sharp = E.pulseSharp || 0, tail = E.tail || 0;
    const tickAmt = E.tick ?? 1, inLag = E.intakeLag ?? 360;
    for (let i = 0; i < N; i++) {
      const rpmIn = C.rpm, thrIn = C.throttle, ign = C.ignition;
      const st = C.starter, idle = C.idleRpm;
      this.thrS += (thrIn - this.thrS) * 0.0015;
      this.rpmS += (rpmIn - this.rpmS) * 0.004;
      const thr = this.thrS;
      let rpm = this.rpmS;
      // On the rev limiter: the bounce is made here at its real pace (the game only reports the
      // revs once a frame, far too coarse for a 10-35 Hz limiter): the revs fall through the cut and
      // climb back as it fires again, limHz times a second, limGap rpm deep.
      const LT = this.target;
      this.limS += ((LT.limOn ? 1 : 0) - this.limS) * 0.002;
      let limCut = 0;
      if (this.limS > 0.001) {
        this.limPh = (this.limPh + (LT.limHz || 8) / fs) % 1;
        const ph = this.limPh, d = 0.45;
        limCut = LT.limOn && ph < d ? 1 : 0;
        const saw = ph < d ? ph / d : 1 - (ph - d) / (1 - d);
        rpm += ((LT.limRpm || rpm) - (LT.limGap || 250) * saw - rpm) * this.limS;
      }

      // idle lope + compression drag while cranking
      // full idle character within 100 rpm of the idle target (an idle control rarely sits
      // exactly on it), fading out over the next 400 rpm
      const nearIdle = Math.max(0, 1 - Math.max(0, Math.abs(rpm - idle) - 100) / 400) * (1 - thr);
      // cams lope further up the revs than an exhaust's chop, smoothing out as the air speeds up
      const camNear = K.lope > 0.001 ? Math.max(0, 1 - Math.max(0, Math.abs(rpm - idle) - 100) / K.range) * (1 - thr) : 0;
      const camL = K.lope * camNear;
      // cammed idle (louder exhausts): the chop is per firing (below), so the stock engine's
      // slow idle wobble fades out; it would only add a vague drift under the rhythm
      const lope = Math.max(Math.max(X.lope, E.baseLope || 0) * nearIdle, Math.min(1, camL));
      if (camL > 0.001) rpm *= 1 + K.surge * camNear * Math.cos(TAU * ((this.cycleN & 1) + this.phase) / 2);
      rpm *= 1 + nearIdle * (1 - X.lope) * (E.lope[0] * Math.sin(TAU * 1.13 * this.t) + E.lope[1] * Math.sin(TAU * 0.41 * this.t));
      // random drift (slowly varying noise), larger at idle, small under load
      this.wanderT += (randn() - this.wanderT) * 0.0006;
      this.wander += (this.wanderT - this.wander) * 0.0004;
      rpm *= 1 + this.wander * (0.25 + 0.75 * nearIdle); // about +-1% at idle, less under load
      if (st > 0) rpm *= 1 - 0.35 * st * Math.max(0, Math.cos(TAU * this.phase * ncyl));
      rpm = Math.max(0, rpm);
      // pitch: an engine can sound higher or lower than its rpm (E.pitch, 1 = true to rpm)
      this.phase += rpm / 60 / revs / fs * (E.pitch || 1) * this.pitchS;    // 2 revolutions per cycle (3 for the rotary)
      if (this.phase >= 1) this.phase -= 1;
      this.t += 1 / fs;

      // combustion strength
      const overrun = thr < 0.06 && rpm > idle * 1.35; // fuel cut
      // engines with overrunFire keep firing at idle strength off the throttle (no fuel-cut silence)
      // a limiter cut (set({ cut: 1 })) on engines with fastCut stops combustion at once (a quick limiter
      // can't wait for the throttle smoothing, and overrunFire would otherwise keep it firing)
      this.cutS += (((this.target.cut && E.fastCut && !LT.limOn) || limCut ? 1 : 0) - this.cutS) * 0.05;
      const fuel = (overrun && !E.overrunFire ? 0 : 1) * (1 - this.cutS);
      // idle firings hit harder with a free-flowing exhaust (louder, punchier idle)
      const load = ign * fuel * (0.32 * (1 + ((X.idleHit - 1) * (E.idleHitScale || 1) + K.hit) * (1 - thr)) + 0.68 * thr);
      const pump = E.pump;                     // air being pushed out with no combustion
      // i-VTEC: the high-lift cam comes in above the crossover under load, out on a lift
      const V = E.vtec;
      if (V) {
        // only under load: free-revving in neutral (set({ inGear: false })) stays on the low cam
        if (!this.vtecOn && rpm > V.on && thr > V.minThr && ign > 0.5 && this.target.inGear !== false) this.vtecOn = true;
        else if (this.vtecOn && (rpm < V.off || thr < 0.2 || ign < 0.5 || this.target.inGear === false)) this.vtecOn = false;
        if (this.vtecOn && !this.vtecWas) this.vtecKick = 1;   // the switch-over surge
        this.vtecWas = this.vtecOn;
        this.vtecKick *= 1 - 1 / ((V.kick || 0.15) * fs);
        this.vtecS += ((this.vtecOn ? 1 : 0) - this.vtecS) / (V.glide * fs);
      } else this.vtecS = 0;
      const vt = this.vtecS;
      const width = E.width[0] - E.width[1] * thr - (V ? V.width * vt : 0); // crank degrees; harder hit under load

      let a = 0, b = 0, env = 0, inEnv = 0, hit = 0, itbB = 0;
      this.itbOn += (itbT - this.itbOn) * 0.0005;
      // real ITBs also change the exhaust and the whole car's tone; an open filter's tenth only adds
      const itbFull0 = Math.max(0, (this.itbOn - 0.1) / 0.9);
      // on the rev limiter the ITBs stay out of it: the redline sounds just as it does without them
      // (only when it is really on the limiter, cutting: not on the way up to it; in at once as it
      // cuts, held for 0.35 s after each cut so a bouncing limiter stays clean, back over 0.2 s)
      // (itbOnLimiter: an engine whose ITBs keep going on the limiter, bouncing with it)
      const atLim = !this.E.itbOnLimiter && this.target.solo !== 'itb' && (this.target.limOn || this.target.cut);
      this.itbLimHold = atLim ? 0.35 * fs : Math.max(0, this.itbLimHold - 1);
      const limT = this.itbLimHold > 0 ? 1 : 0;
      this.itbLim += (limT - this.itbLim) * (limT ? 1 / (0.01 * fs) : 1 / (0.2 * fs));
      const itbOnE = this.itbOn * (1 - this.itbLim), itbFull = itbFull0 * (1 - this.itbLim);
      const itbAct = itbOnE > 0.001, I = this.I, sp = cyc / ncyl, solo = this.target.solo === 'itb' && itbAct, soloOut = solo;
      // mix: how much of the whole ITB effect an engine gets (note, rush, ducking, EQ, bark and hiss), 1 = all
      // (the exhaust is ducked by mix squared: as much as the trumpets' power covers it)
      const itbMix = solo ? 1 : (I.mix ?? 1) * ITB_LEVEL * (1 - this.itbLim);
      // with a louder exhaust the trumpets get angrier too: 0 stock, 0.5 street, 1 race
      const aggro = E.exhaustLoud ? 0 : Math.min(1, Math.max(0, (X.level - 1) / 0.5));
      for (let k = 0; k < ncyl; k++) {
        // new cycle for this cylinder is detected from crank position alone; the random
        // timing scatter only moves where its pulse lands (otherwise one cycle can trigger twice)
        let xc = this.phase * cyc - E.angles[k] - E.cylTiming[k];
        xc = ((xc % cyc) + cyc) % cyc;
        if (xc < this.lastX[k]) { // this cylinder's exhaust valve just opened: new cycle for it
          // no two combustions are the same; this scatter is what turns buzz into rumble
          // a cammed idle is choppy but regular: less random scatter, more pattern
          const j = E.jitter + 0.04 + E.idleJitter * nearIdle * (1 - 0.6 * lope) + 0.03 * (1 - ign); // +0.04: no two firings alike
          this.jit[k] = Math.max(0.3, 1 + j * randn());
          this.tjit[k] = (3.5 + 1.5 * lope) * (E.scatter ?? 1) * randn();
          // choppy idle: a pattern over two engine cycles (a stumble, then a hard hit),
          // and now and then an extra weak firing so it never sounds like a loop
          if (lope > 0.001) {
            if (k === 0) this.cycleN++;
            const step = (this.cycleN & 1) * ncyl + k;
            const chop = camL > 0.001 ? CAM_CHOP[Math.floor((step * CAM_CHOP.length) / (2 * ncyl))] : E.chop[step];
            this.jit[k] *= Math.max(camL > 0.001 ? 0.06 : 0.15, 1 + (camL > 0.001 ? camL : lope) * (chop - 1));
            if (Math.random() < 0.04 * lope * (E.stumble ?? 1)) this.jit[k] *= 0.4;
          }
          // afterfire: only well into a real lift-off (not limiter or shift cuts), a few at most
          this.pop[k] = 0;
          // (a tuned ECU sets the pace: popRate 1 slow .. 10 machine-gun, and keeps going longer)
          const ecu = this.target.popCount != null;
          if (this.popBudget > 0 && overrun && ign > 0.5 && rpm > (ecu ? 1800 : 2400) &&
              this.offT > (ecu ? 0.2 : 0.35) && this.offT < (ecu ? 4 : 1.8) &&
              Math.random() < (ecu ? 0.012 * (this.target.popRate || 5) : 0.035)) {
            this.pop[k] = 0.5 + 0.7 * Math.random();
            this.popEnv = this.pop[k];
            this.popBudget--;
          }
          this.tickEnv = 1;
          // every stack breathes a little differently (fixed), and no two strokes are alike
          if (this.I) this.itbJ[k] = Math.max(0.15, (1 + this.I.uneven * (1 + 0.5 * (E.exhaustLoud ? 0 : Math.min(1, Math.max(0, (X.level - 1) / 0.5)))) * ITB_UNEVEN[k % 8] + this.I.octave * (k % 2 ? -1 : 1)) * (1 + this.I.jitter * randn()));
        }
        this.lastX[k] = xc;
        let x = xc - this.tjit[k];
        if (x < 0) x += cyc;
        const p = this.pulse(x, width, sharp, tail);
        const cg = overrun && E.coastEven != null ? 1 + (E.cylGain[k] - 1) * E.coastEven : E.cylGain[k];
        const amp = cg * this.jit[k] * (load + pump + this.pop[k] * 0.9);
        const v = p * amp;
        if (E.bank[k] === 0) a += v; else b += v;
        env += v;
        // what the turbulence noise rides on: the sharp start of each firing only (on the
        // rotary's long blowdown tail, riding on env would turn it into a steady hiss)
        const ht = E.hitTail || 25;
        hit += tail > 0 ? (x > 0 && x < width + ht * 5 ? amp * (x < width ? p : Math.exp(-(x - width) / ht)) : 0) : v;
        // intake valve opens ~360 deg later on the same cylinder
        const xi = x - inLag;
        if (xi > 0 && xi < 180) inEnv += Math.sin(Math.PI * xi / 180);
        if (itbAct) { // this cylinder's gulp of air through its own trumpet
          let xs = xi - I.spread * ITB_UNEVEN[(k + 3) % 8];
          if (xs < 0) xs += cyc;
          const u = xs / (I.width * sp);
          if (u < 1) { const g = Math.sin(Math.PI * (1 - Math.pow(1 - u, I.skew + 0.8 * aggro))); itbB += g * g * this.itbJ[k]; }
        }
      }

      // manifolds: slightly different runner lengths, partial reflection at the collector
      const dA = fs * E.header[0], dB = fs * E.header[1];
      const hA = this.hdrA.read(dA), hB = this.hdrB.read(dB);
      const hfb = E.hdrFb ?? 0.32; // reflection inside the header runners
      this.hdrA.write(a - hfb * hA);
      this.hdrB.write(b - hfb * hB);
      // afterfire kick: a short low-passed burst entering the pipe, so the
      // muffler shapes it into a thud-crack rather than a digital click
      this.popEnv *= 0.9965;
      this.popLp += ((this.popEnv > 0.005 ? randn() * this.popEnv : 0) - this.popLp) * 0.25;
      // flow roar: at high revs and load, turbulent gas noise rushing down the exhaust grows
      // steeply (about with flow squared); fed in before the muffler so it gets each engine's
      // tone. Partly pulsed with the firings. Quiet below about 4,000 rpm.
      const hr = Math.min(1.1, Math.max(0, rpm / (E.redline || 6500) - 0.3) / 0.7);
      const roar = Math.pow(hr, 1.2) * (0.04 + 0.96 * thr) // closed throttle: little flow, little roar * (E.roar ?? 1) * (0.8 + 0.2 * X.open);
      // (E.roar above sits inside the comment, so it has never applied; engines tuned since rely on that.
      // flowRoar is the working control: how much of this rush of air an engine has, 1 = as before)
      const roarK = E.flowRoar ?? 1;
      const rn = roar * roarK > 0.0005 ? this.roarLp.run(randn()) * roar * roarK * (0.55 + 0.45 * Math.min(2, env)) * 3.2 : 0;
      const refl = E.pipeRefl - X.refl;
      let pipeOut;
      if (!E.dual) {
        // one collector into one pipe (~3 m): inverted, lossy reflection from the open end
        const coll = hA + hB + this.popLp * 1.4 + rn;
        const back = this.pipe.read(fs * (E.pipe[0] / 343) * 2);
        this.pipeLp += (back - this.pipeLp) * 0.35;
        pipeOut = coll - refl * this.pipeLp;
        this.pipe.write(pipeOut);
      } else {
        // true duals: each bank down its own pipe, so its uneven 90/180/270 beat survives
        const inA = hA + this.popLp * 0.7 + rn * 0.5, inB = hB + this.popLp * 0.7 + rn * 0.5;
        const backA = this.pipe.read(fs * (E.pipe[0] / 343) * 2);
        const backB = this.pipe2.read(fs * (E.pipe[1] / 343) * 2);
        this.pipeLp += (backA - this.pipeLp) * 0.35;
        this.pipeLp2 += (backB - this.pipeLp2) * 0.35;
        const oA = inA - refl * this.pipeLp, oB = inB - refl * this.pipeLp2;
        this.pipe.write(oA); this.pipe2.write(oB);
        // the listener is nearer one tailpipe, so the two banks don't cancel into an even eight
        pipeOut = oA * E.listen[0] + oB * E.listen[1];
      }

      let y = this.muffLp2.run(this.muffLp.run(pipeOut));
      y = this.drone.run(this.body.run(y));
      if (E.mid) y = this.mid.run(y);
      if (E.orderEq) for (let k = 0; k < E.orderEq.length; k++) y = this.orderEq[k].run(y);

      // rumble: gas turbulence in the pipe, fills the gaps between the harmonics
      y += this.rumbleLp.run(this.rumbleBp.run(randn() * hit)) * (0.45 * (1 - 0.75 * lope) * E.idleNoise + 1.5 * thr) * X.rumble * E.rumble[2];

      // rasp: turbulence that rides on each pulse, grows with rpm and load
      // at idle the loud pipes' rasp stays low (it reads as hiss); it opens up with load
      const raspAmt = (0.05 * (1 - 0.7 * lope) * E.idleNoise + 0.22 * thr) * Math.min(1.3, Math.max(E.raspFloor || 0, rpm / 4500)) * X.rasp * E.rasp[2] * (1 - 0.4 * this.T.on) * (V ? 1 + (V.rasp - 1) * vt + 1.5 * this.vtecKick : 1);
      // the crack on top of an afterfire: short (popEnv^3 decays fast), band-limited by the
      // rasp filter, and quieter through the stock muffler
      const crack = this.popEnv > 0.02 ? randn() * this.popEnv ** 3 * X.crack : 0;
      const rsp = this.raspHp.run(this.raspBp.run(randn() * hit * raspAmt + crack * 0.9));
      // engines with raspLp keep the rasp a rasp (1-3 kHz) rather than a hiss running up to 12 kHz
      y += E.raspLp ? this.raspLp2.run(this.raspLp1.run(rsp)) : rsp;

      // intake roar (heard more than you'd think with the throttle open)
      y += this.intakeBp.run(randn() * inEnv) * E.intake[2] * thr * (0.3 + rpm / 6500) * (V ? 1 + (V.intake - 1) * vt : 1);
      // intake roar: a broad rush that opens up at high revs and full throttle
      y += this.intakeRoar.run(randn()) * 0.28 * thr * thr * hr * hr * (E.intakeRoar ?? 1) * (V ? 1 + (V.roar - 1) * vt : 1);

      // valve-train tick
      // sizzle: a little crackle on the loudest pulses of a loud exhaust (kept low and
      // band-limited: any more and the idle sounds like static)
      if (X.sizzle > 0.01) y += this.sizzleBp.run(randn() * hit * hit * hit) * 0.035 * X.sizzle * E.sizzle * (1 + 2 * thr);

      this.tickEnv *= 0.9;
      y += this.tickHp.run(randn() * this.tickEnv) * 0.012 * tickAmt * Math.min(1, rpm / 3000) * (1 - itbOnE * thr * (1 - (this.I?.tick ?? 1))); // ITBs drown it on the throttle // none on a rotary


      // starter motor whine (pinion ~ 11x crank speed) with gear grind
      if (st > 0.001) {
        this.starterPh += (rpm / 60) * E.starterRatio / fs;
        this.starterPh -= Math.floor(this.starterPh);
        const saw = 2 * this.starterPh - 1;
        y += this.starterBp.run(saw + 0.4 * randn()) * 0.35 * st;
      }

      // ITBs: heard straight from the trumpets (under the bonnet, so still clear from the cabin).
      // The sound out of a trumpet mouth is the change in its flow: louder the faster it turns.
      if (itbAct) {
        const dB = itbB - this.itbPrev; this.itbPrev = itbB;
        // ~1 at 6,000 rpm; grows gently with the revs (it would double with them otherwise)
        const note = dB * (I.width * sp) / (36000 / fs) * Math.pow(6000 / Math.max(600, rpm), 0.75);
        // they take over early in the pedal travel. Heard on their own (set({ solo: 'itb' })), the
        // nearly shut plates at idle still pass a soft chuff from every trumpet
        // (shut plates at high revs pass less: on a lift-off the note fades as well as dropping in pitch)
        const thrI = solo ? Math.max(Math.sqrt(thr), (I.idleFloor ?? 0.3) * Math.min(1, Math.pow(1.5 * (this.c.idleRpm || 900) / Math.max(1, rpm), I.liftFade ?? 0.6))) : Math.sqrt(thr);
        const roar = this.itbRoarLp.run(this.itbRoarHp.run(randn() * itbB)) * I.roar * (1 + 0.8 * aggro) * Math.min(1.2, 0.4 + rpm / 7500);
        // through the airbox: its wall-to-wall ring (a feedback comb, a little damped each bounce)
        // and the snout's boom
        const dry = note * I.level + roar;
        this.itbBarkSrc = dry * itbOnE * ign;
        const back = this.itbBox.read(I.box * fs);
        this.itbBoxLp += (back - this.itbBoxLp) * this.itbBoxA;
        const inBox = dry + I.boxRing * this.itbBoxLp;
        this.itbBox.write(inBox);
        const it = this.itbBoom.run(inBox * (1 - 0.2 * I.boxRing)) * itbOnE * ign * thrI;
        // the same on every engine and exhaust (the output stage scales by their levels)
        // the same on every engine (the output stage scales by its level); a louder exhaust's
        // output stage drives the trumpets harder too: louder, and into the limiter's bite
        this.itbOut = this.itbDc.run(it) * (1 - 0.35 * Math.min(1, this.target.cabin || 0)) / E.level;
      } else { this.itbOut = 0; this.itbPrev = 0; this.itbBarkSrc = 0; }

      // low cut follows the exhaust: louder pipes trade sub mud for punch
      const subT = Math.max(X.sub, E.subMin || 0);
      if (Math.abs(subT - this.subHz) > 0.5) { this.subHz = subT; this.dcHp.set('hp', subT, 0.7, 0, fs); }
      // in the car (set({ cabin: 1 })): the exhaust is heard through the bulkhead; the turbo
      // (added below) is under the bonnet in front of you, so it stays clear
      const cabT = 20000 - (20000 - 1100) * Math.min(1, Math.max(0, this.target.cabin || 0));
      if (Math.abs(cabT - this.cabinHz) > 1) { this.cabinHz += (cabT - this.cabinHz) * 0.01; this.cabin.set('lp', this.cabinHz, 0.7, 0, fs); }
      if (this.cabinHz < 19000) y = this.cabin.run(y);

      // turbo: a clean compressor whistle that follows the shaft (loud on throttle, still
      // singing as the shaft spins down after a lift), an air rush, and flutter on a lift
      const T = this.T;
      if (T.on > 0.001) {
        const Z = T.Z || TURBOS.small;
        const sh = T.shaft;
        // a real compressor whistle wavers a little; a perfectly steady sine sounds electronic
        const wob = 1 + 0.004 * Math.sin(TAU * 5.3 * this.t) + 0.003 * Math.sin(TAU * 2.1 * this.t + 1) + 0.002 * randn();
        const fw = (Z.fw[0] + (Z.fw[1] - Z.fw[0]) * sh) * wob; // small: up to about 7.2 kHz
        T.whPh += fw / fs; T.whPh -= Math.floor(T.whPh);
        T.whPh2 += fw * 2.01 / fs; T.whPh2 -= Math.floor(T.whPh2);
        // a factory turbo only whistles on real boost; an aftermarket one with shaft speed
        const wt = Z.lift === 'poof' ? T.boost * T.boost : Math.pow(sh, 1.5);
        T.whAmp += (wt * (0.55 + 0.45 * thr) - T.whAmp) * 0.0008;
        const tone = (Math.sin(TAU * T.whPh) + 0.15 * Math.sin(TAU * T.whPh2)) * 0.6;
        const air = this.tWhNoise2.run(this.tWhNoise.run(randn())) * 9; // narrow band of rushing air
        let ty = (tone + air) * 0.55 * Z.whistle * T.whAmp;
        // a factory turbo's air rush follows the boost (it dies with it); an aftermarket one the shaft
        const rs = Z.lift === 'poof' ? T.boost : sh;
        ty += this.tWhoosh.run(randn()) * 0.4 * (Z.rush ?? 1) * rs * rs * (0.2 + 0.8 * thr);
        let lift = 0; // the recorded flutter and the blow-off valve (they skip the engine's EQ and room)
        if (T.poof > 0.0005) {
          T.poofAtk = Math.min(1, (T.poofAtk || 0) + 1 / (0.012 * fs)); // soft 12 ms onset
          ty += this.tPoofLo.run(this.tPoof.run(randn())) * T.poof * T.poofAtk * 1.0;
          T.poof *= 1 - 1 / (0.1 * fs);
        }
        if (T.bov > 0.0005) {
          // pssh: a sharp hiss (a fast 4 ms opening), loud for ~0.1 s, then dying away over ~0.4 s
          T.bovAtk = Math.min(1, T.bovAtk + 1 / (0.004 * fs));
          T.bovT += 1 / fs;
          const n = randn(), hold = T.bovT < 0.09 ? 1 : Math.exp(-(T.bovT - 0.09) / 0.13);
          const hiss = this.tBovLp.run(this.tBov.run(this.tBovHp2.run(this.tBovHp.run(n)))) * 3.2;
          const thump = this.tBovThump.run(n) * Math.exp(-T.bovT / 0.02) * 2.5;
          lift += (hiss * hold + thump) * T.bov * T.bovAtk * 1.3;
          if (T.bovT > 0.9) T.bov = 0;
        }
        if (T.clip) {
          // back on the gas: the boost is going into the engine again, so the flutter stops (80 ms)
          if (thr > 0.5) T.clipFade -= 1 / (0.08 * fs);
          lift += T.clip[T.clipPos++] * T.clipGain * Math.max(0, T.clipFade) * 4.2;
          if (T.clipPos >= T.clip.length || T.clipFade <= 0) T.clip = null;
        }
        if (T.flut > 0.0005) {
          T.flutRate *= 1 - 0.45 / fs;                // the chatter slows as the boost dies
          T.flutPh += T.flutRate / fs;
          if (T.flutPh >= 1) { T.flutPh -= 1; T.flutA = 0.8 + 0.4 * Math.random(); } // no two pulses alike
          // smooth swells, not hard gates: it dips about 12 dB between pulses
          const g = 0.4 + 0.6 * Math.pow(0.5 + 0.5 * Math.cos(TAU * T.flutPh), 2);
          const n = randn();
          ty += (this.tFlut.run(n) * 1 + this.tFlutLo.run(n) * 0.6) * g * T.flutA * T.flut * 12;
          T.flut *= 1 - 1 / (0.55 * fs);
        }
        // the spool (whistle and air rush) goes through the engine's own EQ and room, as it always
        // has; set({ solo: 'turbo' }): the turbo on its own, no engine
        if (this.target.solo === 'turbo') y = 0;
        y += ty * T.on;
        this.turboOut = lift * T.on; // added after the engine's own EQ and room, below
      } else this.turboOut = 0;
      // supercharger: the rotors' gear whine, locked to the crank (no lag, no whistle: it climbs in a
      // straight line with the revs), louder on the gas, with the air rushing through it
      this.scOn += (scT - this.scOn) * 0.0005;
      let scY = 0;
      if (this.scOn > 0.001) {
        this.scPh += ((this.rpmS / 60) * 17.2) / fs; // 2.15:1 pulley, eight lobe meshes a turn
        this.scPh -= Math.floor(this.scPh);
        const u = Math.min(1.1, rpm / (E.redline || 6500));
        this.scAmp += (ign * (0.1 + 0.9 * thr) * (0.12 + 0.88 * u) - this.scAmp) * 0.0015;
        const w = TAU * this.scPh;
        const whine = Math.sin(w) + 0.45 * Math.sin(2 * w + 0.6) + 0.22 * Math.sin(3 * w + 1.1) + 0.12 * Math.sin(0.5 * w);
        scY = (whine * 0.12 * (1 + 0.05 * randn()) + this.scAir.run(randn()) * 0.12) * this.scAmp * this.scOn;
        if (this.target.solo === 'itb') scY = 0;
      }
      // with ITBs the intake takes over under load: the stacks cover up part of the exhaust
      const itbDuck = itbAct ? 1 - Math.min(0.93, 0.4 * itbFull * itbMix * itbMix * Math.sqrt(thr) * I.duck * (1 - 0.55 * aggro)) : 1; // a race pipe still barks through
      if (itbAct) y *= itbDuck;

      // zing (engines that define it): clean tones locked to the firing, rising with rpm
      if (E.zing && this.target.solo !== 'turbo') {
        const Z = E.zing;
        const u = Math.min(1, Math.max(0, (rpm - Z.from) / (Z.to - Z.from)));
        let target = ign * Z.level * (0.04 + 0.96 * u * u * (3 - 2 * u)) * ((Z.coast ?? 0.45) + (1 - (Z.coast ?? 0.45)) * thr) * (0.85 + 0.15 * X.open); // coast: share left off the throttle
        if (Z.vtec) target *= (Z.base || 0) + (1 - (Z.base || 0)) * this.vtecS + 0.8 * this.vtecKick; // a VTEC howl (base: share heard without VTEC)
        this.zingAmp += (target - this.zingAmp) * 0.002;
        // small random phase wobble: a howl from moving metal and air, not an organ note
        this.zj = this.zj * 0.9995 + randn() * 0.012;
        const fp = TAU * this.phase * ncyl + this.zj; // firing phase: ncyl firings per cycle
        let z = 0;
        for (const [h, a] of Z.harmonics) z += a * Math.sin(h * fp + this.zj * h * 0.7);
        // pulse a little with the actual firings, so it is part of the engine, not an organ note
        this.envF += (env - this.envF) * 0.02;
        y += z * this.zingAmp * (0.75 + 0.25 * Math.min(1.5, this.envF * 2)) * itbDuck;
      }
      // an engine's own tone EQ, on everything it makes (exhaust, rasp, intake, tick)
      if (E.eq) for (let k = 0; k < E.eq.length; k++) y = this.eq[k].run(y);
      if (E.rpmEq) for (let k = 0; k < E.rpmEq.length; k++) y = this.rpmEq[k].run(y);
      if (E.stateEq) {
        for (let k = 0; k < E.stateEq.idle.length; k++) y = this.stIdle[k].run(y);
        for (let k = 0; k < E.stateEq.rev.length; k++) y = this.stRev[k].run(y);
        const S = E.stateEq, offDb = S.coastDb == null ? (S.idleDb || 0) : S.idleDb * this.stNear + S.coastDb * (1 - this.stNear);
        y *= Math.pow(10, ((S.revDb || 0) * this.revL + offDb * (1 - this.revL)) / 20);
      }
      // loudness that follows the revs ([rpm, dB] points, straight lines between): engines that set it
      if (E.rpmDb) {
        const P = E.rpmDb, r = this.rpmS; let db = P[0][1];
        if (r >= P[P.length - 1][0]) db = P[P.length - 1][1];
        else for (let k = 1; k < P.length; k++) if (r < P[k][0]) { const u = Math.max(0, (r - P[k - 1][0]) / (P[k][0] - P[k - 1][0])); db = P[k - 1][1] + (P[k][1] - P[k - 1][1]) * u; break; }
        y *= Math.pow(10, db / 20);
        // itbFollowRpm: the trumpets follow the same climb, from its loudest point down (so an engine
        // that is quiet low in the revs doesn't have them blaring over it there)
        if (E.itbFollowRpm) { let top = -99; for (const q of P) top = Math.max(top, q[1]); this.itbRpmG = Math.pow(10, (db - top) / 20); }
      }
      y = this.dcHp.run(y);
      // outdoor room: a ground reflection (~3 ms) and nearby surfaces (7, 13 ms), plus a short,
      // soft diffuse tail; quiet, but it takes away the dry, in-the-box sound
      this.refl.write(y);
      let wet = this.reflLp.run(this.refl.read(fs * 0.0029) * 0.45 + this.refl.read(fs * 0.0073) * 0.28 + this.refl.read(fs * 0.013) * 0.2);
      let dif = this.roomHp.run(this.roomLp.run(this.refl.read(fs * 0.019)));
      for (const a of this.ap) { const dl = a.d.read(a.n - 1); const v = dif + 0.6 * dl; a.d.write(v); dif = dl - 0.6 * v; }
      const rm = E.room ?? 1;      // how much of the outdoor room (reflections and diffuse tail)
      y = y * (1 - 0.15 * rm) + wet * 0.5 * rm + dif * 0.22 * (E.diffuse ?? rm);
      // the trumpets go in after the room: they are right in front of you, and a near-pure note
      // through the ground reflection would swell and vanish as the revs sweep past its notches
      // the trumpets on their own (set({ solo: 'itb' })): no exhaust, starter, tick or turbo
      if (solo) y = 0;
      if (itbAct) {
        y += this.itbOut * itbMix * (E.itbFollowRpm && E.rpmDb ? this.itbRpmG ?? 1 : 1);
        // the whole car with ITBs on the throttle: low cut here, the rest after the output stage
        // (below). It comes in with the throttle, so the idle is left exactly as it was
        this.itbEqW = itbFull * Math.min(1, 3 * thr); // (a partial mix is already in the filters)
        const Q = this.itbEq;
        y += (Q[1].run(Q[0].run(y)) - y) * this.itbEqW;
        // intake bark: a burst on each snap of the throttle (how far it moved in the last ~50 ms;
        // above a threshold, so the burst ends ~0.1 s in rather than fading for a third of a second)
        this.itbThrSlow += (thr - this.itbThrSlow) * (1 / (0.05 * fs));
        const open = Math.min(1, Math.max(0, thr - this.itbThrSlow - 0.15) * 3);
        this.itbBarkEnv += (open - this.itbBarkEnv) * (open > this.itbBarkEnv ? this.itbBarkAtk : this.itbBarkRel);
        y += this.itbBark.run(this.itbBarkSrc) * this.itbBarkEnv * I.barkGain * itbMix / E.level;
        // air sucking through the trumpets: follows the throttle, not the revs
        const H = this.itbHiss;
        const hissLvl = I.hissFloor * Math.min(1, rpm / 400) + (1 - I.hissFloor) * thr; // fades out only when the engine stops
        y += H[2].run(H[1].run(H[0].run(randn()))) * I.hiss * itbOnE * itbMix * hissLvl / E.level;
        if (solo) { // a mic over the trumpets
          const F = this.soloF, S = I.solo, on = Math.min(1, thr * 2.5), off = 1 - on, run = Math.min(1, rpm / 400) * itbOnE * ign;
          // the lows: off the throttle everything below 150 Hz drops 10 dB, on it 70-150 Hz drops 5
          const hi = F.hp[1].run(F.hp[0].run(y)), lo = F.lp[1].run(F.lp[0].run(y));
          y = hi + lo * (on + off * Math.pow(10, S.offLowDb / 20));
          y += (F.pk.run(y) - y) * on;
          // off the throttle: air hissing past the barely open plates, swelling with each intake stroke
          // (on a lift-off from high revs it stays gentle: capped, and the per-stroke pulsing smooths
          // out as the strokes come faster, or it turns into a loud, grainy rasp)
          const rr = Math.max(1, rpm / (this.c.idleRpm || 900)), dep = 0.5 * Math.min(1, 2 / rr);
          const breathe = (1 - dep + dep * Math.min(1, itbB / 1.2)) * Math.min(S.breathCap, Math.pow(rr, S.breathRpm));
          const nz = randn();
          y += (F.br[1].run(F.br[0].run(nz)) * S.breath + F.brLo.run(nz) * S.breathLow[2]) * off * breathe * run / E.level;
          // and air on top, on and off the throttle
          y += F.air[2].run(F.air[1].run(F.air[0].run(randn()))) * (S.airOn * on + S.airOff * off / rr) * (I.soloAir ?? 1) * run / E.level; // off the throttle the air fades as the revs rise
          const T = I.soloTrim;
          if (T) {
            y += this.soloBody.run(nz) * T.body * off * breathe * run / E.level; // breathy body, not hum
            const b = this.soloBandOut; let r = y;
            for (let k = 0; k < 4; k++) { const X = this.soloBands[k]; b[k] = X.lp[1].run(X.lp[0].run(r)); r = X.hp[1].run(X.hp[0].run(r)); }
            b[4] = r;
            // off the throttle the trimmed bands; on it the sound as it was (crossfaded between)
            let t = 0;
            for (let k = 0; k < 5; k++) t += b[k] * Math.pow(10, T.off[k] / 20);
            y = y * on + t * off;
          }
          y *= I.soloGain ?? 1;
        }
      }
      if (solo) y *= 0.6; // on their own: headroom, so the trumpets' peaks stay out of the limiter
      // exhaustLoud: the pipe's level goes after the output stage (clean gain), not into it (more bite)
      const drive = 0.38 * E.level * (E.exhaustLoud ? 1 : X.level) * (E.vtec ? 1 + (E.vtec.level - 1) * this.vtecS : 1);
      // the recorded flutter and the blow-off valve: the same loudness whatever the engine and
      // exhaust (they skip its EQ, room and level, which were set for the exhaust note)
      y *= camGain;
      if (this.turboOut) y += this.turboOut * 0.38 / (drive * (E.post || 1));
      if (scY) y += scY / (drive * (E.post || 1)); // (the same on every engine too)
      let o = Math.tanh(y * drive) * 1.35 * (E.post || 1) * (E.exhaustLoud ? X.level : 1); // gentle: mostly linear, only peaks round off
      // soft knee above 0.9 so loud engines never clip the output
      if (o > 0.9) o = 0.9 + 0.1 * Math.tanh((o - 0.9) / 0.1);
      else if (o < -0.9) o = -0.9 - 0.1 * Math.tanh((-o - 0.9) / 0.1);
      // with ITBs: after the output stage (its soft saturation would refill what the EQ takes out),
      // the low cut again, the 400-1000 Hz drone down and the upper-mid rasp up
      if (itbOnE > 0.001) {
        const Q = this.itbEq;
        const e = Q[4].run(Q[3].run(Q[5].run(Q[2].run(this.itbPost[1].run(this.itbPost[0].run(o))))));
        o += (e - o) * this.itbEqW;
        // the rasp boost can push peaks back over: the same soft knee as above
        if (o > 0.9) o = 0.9 + 0.1 * Math.tanh((o - 0.9) / 0.1);
        else if (o < -0.9) o = -0.9 - 0.1 * Math.tanh((-o - 0.9) / 0.1);
      }
      // on their own, off the throttle: the output stage's distortion folds some of the loud breath
      // back down below 70 Hz, so the sub trim goes in again after it
      if (soloOut && this.I.soloTrim) {
        const P = this.soloPost, T = this.I.soloTrim, off = 1 - Math.min(1, this.thrS * 2.5);
        o = o * (1 - off) + (P.hp[1].run(P.hp[0].run(o)) + P.lp[1].run(P.lp[0].run(o)) * Math.pow(10, (T.offPost ?? 0) / 20)) * off;
      }
      out[i] = o;

      this.cyc[this.cycN] = o;
      if (this.cycN < this.cyc.length - 1) this.cycN++;
      this.sincePost++;
      if (this.phase < rpm / 60 / revs / fs * (E.pitch || 1) * this.pitchS) { // cycle wrapped (cylinder 1 exhaust opened)
        if (this.sincePost > fs / 12 && this.cycN > 16) {
          const pts = 360, s = new Float32Array(pts);
          for (let q = 0; q < pts; q++) s[q] = this.cyc[Math.floor(q / pts * this.cycN)];
          if (this.onCycle) this.onCycle(s, this.T.boost * this.T.on);
          this.sincePost = 0;
        }
        this.cycN = 0;
      }
    }
  }
}
