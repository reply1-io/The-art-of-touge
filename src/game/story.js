// The story: you start with a bit of cash and no car, buy something rough, fix it, and work up
// through the people who own the mountain at night. This file is the data and the state; the
// screens are in ui/storyScreen.js.
import { saveKey } from './profile.js';

export const START_CASH = 2600;

// ---------- What can be wrong with a used car ----------
// check: how you find it. sign: what you notice if it's bad / fine: if it isn't. fix: what it
// costs. The numbers scale the physics (see Vehicle.setWear).
export const FAULTS = {
  engine: { name: 'Tired engine', check: 'Start it up', sign: 'Blue smoke, and it idles like it has a cold. Low compression.', fine: 'Fires first turn and settles straight away.', job: 'Rebuild the top end', fix: 900, feel: 'Down on power everywhere', torque: 0.84 },
  clutch: { name: 'Slipping clutch', check: 'Drive it up the hill', sign: 'The revs climb but the car doesn\'t. That clutch is done.', fine: 'Pulls clean in every gear.', job: 'Fit a new clutch', fix: 320, feel: 'Slips under full gas', clutch: 0.5 },
  shocks: { name: 'Blown shocks', check: 'Push down on a corner', sign: 'It keeps bouncing long after you let go. Shocks are finished.', fine: 'Goes down, comes up once, stops.', job: 'Replace all four shocks', fix: 420, feel: 'Floats and bounces over bumps', damping: 0.3 },
  tires: { name: 'Worn-out tires', check: 'Look at the tires', sign: 'Bald on the inside edges, and older than you are.', fine: 'Plenty of tread, all four matching.', job: 'Fit four fresh tires', fix: 280, feel: 'Lets go early in corners', grip: 0.87 },
  brakes: { name: 'Worn brakes', check: 'Stand on the brake pedal', sign: 'Soft, long, and something is grinding.', fine: 'Firm and even.', job: 'New pads, rotors and fluid', fix: 240, feel: 'Takes longer to stop', brakes: 0.6 },
  align: { name: 'Bent alignment', check: 'Let go of the wheel', sign: 'It heads for the ditch on its own. Someone hit a curb.', fine: 'Tracks dead straight.', job: 'Straighten and align it', fix: 60, feel: 'Pulls to one side', pull: 0.004 },
};

// The three ads you start with. faults are hidden until you check for them.
export const LISTINGS = [
  { id: 'cheap', car: 'e30', price: 900, title: '\'87 325i, runs, needs nothing', seller: 'Dale', ad: 'Ran when I parked it. Which was before my divorce. No lowballers.', paint: '#6d6f63', faults: ['engine', 'clutch', 'shocks', 'tires'] },
  { id: 'civic', car: 'civic', price: 1100, title: 'Civic SiR, one careless owner', seller: 'Priya', ad: 'My brother\'s car. He moved out. I want the driveway back.', paint: '#7a2a2a', faults: ['engine', 'brakes', 'align', 'tires'] },
  { id: 'clean', car: 'e30', price: 1900, title: '\'87 325i, garage kept', seller: 'Mr. Boone', ad: 'Church and back since new. My knees can\'t do the clutch any more.', paint: '#2c4a6b', faults: ['clutch', 'shocks'] },
];
export const CHECKS_BEFORE_BUYING = 3; // then the seller wants an answer
// Point out a fault you found and the price comes down.
export const haggled = (l, found) => Math.max(300, Math.round((l.price - found.filter((f) => l.faults.includes(f)).reduce((a, f) => a + FAULTS[f].fix * 0.4, 0)) / 10) * 10);

// ---------- Rare parts: never in the shop, won off people ----------
export const RARE = {
  pads: { name: 'Takahashi\'s brake pads', blurb: 'Tow-truck compound he cuts himself. 12% more braking, on anything you drive.', brakes: 1.12 },
  cam: { name: 'Nadia\'s cam gear', blurb: 'Dialed in by ear at 4 a.m. 5% more torque, on anything you drive.', torque: 1.05 },
};

// ---------- The rivals ----------
// event: 'tandem' (stay on their bumper, or get past) or 'battle' (first to the bottom).
// run: the stretch of road raced [start, finish], in 2 m road samples. pace: how close to its
// tyres' limit they drive. Lines: texts = the phone; meet / win / lose = face to face; race = mid-run.
export const STORY = [
  {
    id: 'takahashi', name: 'Takahashi', full: 'Goro Takahashi', title: 'Tow truck driver', story: true,
    road: 'dragon', run: [30, 1330], event: 'tandem', level: 'easy', pace: 0.55,
    car: 'rx7', carName: 'Mazda RX-7 (FC)', look: { paint: '#1f3d2b', wheel: 'watanabe', wheelColor: 'gunmetal', rim: 15, profile: 60 }, plate: 'TOW-86',
    build: { tire: 'street' },
    purse: 700, consolation: 80, part: 'pads',
    face: { skin: '#c99872', hair: '#8d8f94', hat: '#c96a1a', hatText: true, stubble: '#8a7362', shirt: '#3a4652', bg: '#1b2a24', wide: 1, brow: '#6b6d72' },
    texts: ['Heard you bought that heap.', 'I towed it twice. Before you owned it.', 'I drive the mountain when the calls dry up. Midnight, top of Dragon\'s Tail. Follow me down.', 'Keep my taillights in sight and I\'ll quit laughing.'],
    reply: 'Bring a rope. For yours.',
    meet: [['r', 'So it made it up here under its own power. That\'s one more than I expected.'], ['me', 'What are the rules?'], ['r', 'No rules. I go, you follow. Lose me, and I drive back up and pull you out of a tree. That\'s ninety bucks.'], ['r', 'Try to keep up, kid.']],
    race: { start: 'Easy on that clutch, kid.', close: 'Huh. Still there.', pass: 'Hey! I\'m the one with the truck!', passed: 'There we go. Natural order.', far: 'Want me to put the hazards on?', half: 'Halfway. Mind the hairpins.', end: 'Last bit. Don\'t embarrass yourself.' },
    win: [['r', 'Well. Twenty-six years up here and I\'ve towed most of the people who tried that.'], ['r', 'Take these pads. I cut them for the truck. You brake too late to live without them.'], ['me', 'Thanks. Who else drives up here?'], ['r', 'There\'s a nurse in a Civic. Don\'t let the scrubs fool you.']],
    lose: [['r', 'You drive like you\'re carrying soup.'], ['r', 'Fix whatever\'s making that noise and come back. I\'m here every night. Nobody else calls.']],
  },
  {
    id: 'nadia', name: 'Nadia', full: 'Nadia Cole', title: 'Night-shift nurse', story: true,
    road: 'tunitas-down', run: [60, 1360], event: 'battle', level: 'easy', pace: 0.66,
    car: 'civic', carName: 'Honda Civic SiR', look: { paint: '#e9ece8', wheel: 'rpf1', wheelColor: 'silver', rim: 15, profile: 50 }, plate: 'N1GHT',
    build: { tire: 'street', intake: 'pod', exhaust: 'street', coilovers: true, rideHeightFront: -20, rideHeightRear: -20, springFront: 36000, springRear: 34000 },
    purse: 1100, consolation: 120, part: 'cam',
    face: { skin: '#8a5a3c', hair: '#1c1512', long: true, shirt: '#3f8f8a', bg: '#1a2430', brow: '#1c1512', lashes: true },
    texts: ['Goro says you kept up with him. He also says his truck can fly, so.', 'I get off at 3. Tunitas is on my way home.', 'Side by side, first one to the bottom. I have to be asleep by 5.'],
    reply: 'I\'ll have you home early.',
    meet: [['r', 'Twelve hours on my feet. This is the only part of the day that\'s mine.'], ['me', 'We could do it another night.'], ['r', 'And lie awake thinking about it? No.'], ['r', 'I see what this road does to people. So drive it properly, or don\'t drive it.']],
    race: { start: 'Good start. Now breathe.', close: 'I can hear you back there.', pass: 'Okay. Okay! There you are.', passed: 'Too wide. Every time.', far: 'You still with me?', half: 'Halfway. Stay loose.', end: 'Bottom\'s coming. Everything you\'ve got.' },
    win: [['r', 'I haven\'t lost here since spring.'], ['r', 'Here. It\'s a cam gear, I set it up myself. It\'s only useful to someone who revs it out, and you clearly do.'], ['me', 'You\'re just giving it to me?'], ['r', 'I\'m prescribing it. Now go find Wes, before he finds you. He bets cars, and he doesn\'t like new people.']],
    lose: [['r', 'You brake like you\'re apologizing.'], ['r', 'Sleep, eat something, come back. Same road, same time.']],
  },
  {
    id: 'wes', name: 'Wes', full: 'Wes Harlan', title: 'Bets what he can\'t replace', story: true,
    road: 'dragon', run: [3000, 4350], event: 'battle', level: 'medium', pace: 0.73,
    car: 's13', carName: 'Nissan Silvia (S13)', look: { paint: '#5a2a78', wheel: 'te37', wheelColor: 'bronze', rim: 16, profile: 45 }, plate: 'WES',
    purse: 1500, consolation: 150, winCar: 's13',
    face: { skin: '#e0b592', hair: '#b8863b', shirt: '#5a2a78', bg: '#2a1a30', brow: '#8a6328', smirk: true, chain: true },
    texts: ['so ur the one', 'goro AND nadia? those two are practically retired', 'my silvia against ur nothing. thats how sure i am', 'dragons tail. the fast half'],
    reply: 'Bring the title. Signed.',
    meet: [['r', 'You really drove that here? On purpose?'], ['me', 'You\'re really betting your car?'], ['r', 'I\'ve bet it eleven times. Look what I drove up in.'], ['r', 'You lose, you go home and I tell everybody. That\'s all I want. That\'s worth more than your car anyway.']],
    race: { start: 'Bye!', close: 'Get OFF my bumper.', pass: 'No. No no no.', passed: 'Eleven and oh!', far: 'I\'m gonna be home by the time you finish.', half: 'You\'re still here?', end: 'Come on, come ON.' },
    win: [['r', '...'], ['r', 'I wasn\'t ready. The tires were cold. There was a deer.'], ['me', 'The keys, Wes.'], ['r', 'She pulls left when it rains. Be nice to her.'], ['r', 'And don\'t get comfortable. Somebody was parked at the top with their lights off. They watched the whole thing.']],
    lose: [['r', 'Twelve and oh! Somebody write that down!'], ['r', 'Come back when it\'s fast. Or don\'t. I\'m good either way.']],
  },
];
// After the last rival so far.
export const EPILOGUE = { name: 'Unknown number', texts: ['That was my mountain you were on.', 'Keep the Silvia running. You\'ll hear from me.'] };

const KEY = 'touge.v1';

// Take the price out of the wallet (unlimited money pays for anything and stays as it was).
function pay(wallet, price) {
  if (wallet.unlimited) return true;
  if (wallet.money < price) return false;
  wallet.money -= price;
  return true;
}

export class Story {
  constructor() {
    let s = null;
    try {
      s = JSON.parse(localStorage.getItem(saveKey(KEY, true)));
    } catch {
      s = null;
    }
    this.s = { step: 0, bought: false, faults: {}, found: {}, parts: [], tries: {}, checks: {}, read: -1, ...(s || {}) };
  }
  save() {
    try {
      localStorage.setItem(saveKey(KEY, true), JSON.stringify(this.s));
    } catch {
      // Lasts for this visit.
    }
  }
  get rival() {
    return STORY[this.s.step] || null;
  }

  // ---- Buying ----
  foundOn(id) {
    return this.s.checks[id] || [];
  }
  check(id, fault) {
    const done = this.foundOn(id);
    if (done.includes(fault) || done.length >= CHECKS_BEFORE_BUYING) return false;
    this.s.checks[id] = [...done, fault];
    this.save();
    return true;
  }
  buy(listing, wallet) {
    const price = haggled(listing, this.foundOn(listing.id));
    if (this.s.bought || !pay(wallet, price)) return false;
    wallet.cars.add(listing.car);
    wallet.save();
    this.s.bought = true;
    this.s.faults[listing.car] = [...listing.faults];
    this.s.found[listing.car] = [...this.foundOn(listing.id)];
    this.save();
    return true;
  }

  // ---- Fixing ----
  faultsOf(car) {
    return this.s.faults[car] || [];
  }
  // What you know about each part of the car: 'unknown' | 'bad' | 'good'.
  condition(car, fault) {
    if (!(this.s.found[car] || []).includes(fault)) return this.s.faults[car] ? 'unknown' : 'good';
    return this.faultsOf(car).includes(fault) ? 'bad' : 'good';
  }
  inspect(car, fault) {
    this.s.found[car] = [...new Set([...(this.s.found[car] || []), fault])];
    this.save();
    return this.faultsOf(car).includes(fault);
  }
  repair(car, fault, wallet) {
    const cost = FAULTS[fault].fix;
    if (!this.faultsOf(car).includes(fault) || !pay(wallet, cost)) return false;
    wallet.save();
    this.s.faults[car] = this.faultsOf(car).filter((f) => f !== fault);
    this.save();
    return true;
  }
  // What the car's condition and your rare parts do to the physics.
  wearFor(car) {
    const w = { grip: 1, torque: 1, clutch: 1, brakes: 1, damping: 1, pull: 0 };
    for (const x of [...this.faultsOf(car).map((f) => FAULTS[f]), ...this.s.parts.map((p) => RARE[p])]) {
      if (!x) continue;
      for (const k of ['grip', 'torque', 'clutch', 'brakes', 'damping']) if (x[k]) w[k] *= x[k];
      if (x.pull) w.pull += x.pull;
    }
    return w;
  }

  // ---- Racing ----
  // Beat (or lose to) a rival. Returns what you won. You never lose anything but the race.
  finish(rival, won, wallet) {
    this.s.tries[rival.id] = (this.s.tries[rival.id] || 0) + 1;
    const out = { part: null, car: null };
    if (won && this.rival?.id === rival.id) {
      this.s.step++;
      if (rival.part && !this.s.parts.includes(rival.part)) {
        this.s.parts.push(rival.part);
        out.part = rival.part;
      }
      if (rival.winCar && !wallet.cars.has(rival.winCar)) {
        wallet.cars.add(rival.winCar);
        wallet.save();
        out.car = rival.winCar;
      }
    }
    this.save();
    return out;
  }
}

// What a rival says during the race: a line when something happens, not too often.
export class RaceTalk {
  constructor(rival, say) {
    this.r = rival;
    this.say = say;
    this.t = 0;
    this.quiet = 0;
    this.used = {};
    this.side = 0; // 1 you're ahead, -1 they are
    this.closeFor = 0;
  }
  // lead: metres you are ahead (- behind). done: 0..1 of the race run.
  step(dt, lead, done) {
    this.t += dt;
    this.quiet -= dt;
    this.closeFor = lead < 0 && lead > -10 ? this.closeFor + dt : 0;
    const side = lead > 5 ? 1 : lead < -5 ? -1 : this.side;
    const passed = this.side !== 0 && side !== this.side ? (side > 0 ? 'pass' : 'passed') : null;
    this.side = side;
    if (passed && this.t > 6) return this.#line(passed, 2);
    if (this.t > 3) this.#line('start');
    if (done > 0.5) this.#line('half');
    if (done > 0.85) this.#line('end');
    if (this.closeFor > 4) this.#line('close');
    if (lead < -70) this.#line('far');
  }
  #line(key, times = 1) {
    if (this.quiet > 0 || (this.used[key] || 0) >= times || !this.r.race[key]) return;
    this.used[key] = (this.used[key] || 0) + 1;
    this.quiet = 7;
    this.say(this.r, this.r.race[key]);
  }
}
