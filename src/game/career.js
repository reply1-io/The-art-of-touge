// The rival career: one rival after another across the mountains, Easy up to Hard, and the king
// of Dragon's Tail at the end. Beat a rival in a tandem (on its bumper most of the way down, or
// past it) to unlock the next one. Progress is kept on this device.

export const CAREER = [
  {
    id: 'kenji',
    name: 'Kenji',
    title: 'The delivery boy',
    road: 'dragon',
    level: 'easy',
    car: 'civic',
    look: { paint: '#f2f2ee', number: 3 },
    line: 'Drives it like he stole it. Then again, it is his mum\'s Civic.',
  },
  {
    id: 'mika',
    name: 'Mika',
    title: 'Sunday driver',
    road: 'tunitas-down',
    level: 'easy',
    car: 'e30',
    look: { paint: '#8c1d22', number: 12 },
    line: 'A stock E30 and a lot of nerve through the redwoods.',
  },
  {
    id: 'shun',
    name: 'Shun',
    title: 'The night shift',
    road: 'us276-down',
    level: 'medium',
    car: 'civic',
    look: { paint: '#1f3c78', number: 21 },
    line: 'Sorted Civic, never lifts. Watch him on the brakes.',
  },
  {
    id: 'aya',
    name: 'Aya',
    title: 'Queen of the hairpins',
    road: 'dragon',
    level: 'medium',
    car: 'e30',
    look: { paint: '#e6e6e0', number: 7 },
    line: 'Lives on Dragon\'s Tail. Knows every bump.',
  },
  {
    id: 'daichi',
    name: 'Daichi',
    title: 'Redwood specialist',
    road: 'tunitas-down',
    level: 'hard',
    car: 'e30',
    look: { paint: '#2d4a2f', number: 44 },
    line: 'Everything done to it. He does not make mistakes.',
  },
  {
    id: 'ren',
    name: 'Ren',
    title: 'Pisgah\'s fastest',
    road: 'us276-down',
    level: 'hard',
    car: 'e30',
    look: { paint: '#c8a23c', number: 9 },
    line: 'Hasn\'t lost a run down the Pisgah in two years.',
  },
  {
    id: 'king',
    name: 'The King',
    title: 'King of Dragon\'s Tail',
    road: 'dragon',
    level: 'hard',
    car: 'e30',
    look: { paint: '#111214', number: 1, wheelColor: 'gold' },
    boss: true,
    line: 'Nobody knows his name. Beat him and the mountain is yours.',
  },
];

const KEY = 'touge.career';

export function careerProgress() {
  try {
    return Math.max(0, Math.min(CAREER.length, JSON.parse(localStorage.getItem(KEY) || '{}').beaten || 0));
  } catch {
    return 0;
  }
}

// Mark rival `id` beaten (unlocks the next). Returns the next rival, or null at the end.
export function beatRival(id) {
  const k = CAREER.findIndex((r) => r.id === id);
  if (k < 0) return null;
  const beaten = Math.max(careerProgress(), k + 1);
  try {
    localStorage.setItem(KEY, JSON.stringify({ beaten }));
  } catch {
    // (Progress won't be kept without storage.)
  }
  return CAREER[k + 1] || null;
}

// unlocked: you can race them (the beaten ones and the next one up).
export function careerState(k) {
  const beaten = careerProgress();
  return k < beaten ? 'beaten' : k === beaten ? 'next' : 'locked';
}
