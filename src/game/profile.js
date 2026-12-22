// Two saves side by side: free play (the one that was always there) and the story. The story keeps
// its own money, cars, parts, builds, dents and times under touge.story.*, so nothing done in it
// touches the free play save. Settings (steering, cameras, sound) are shared; the car, road and
// weather you were on are each save's own. Switching between them reloads the game.
// (No imports: config.js reads this before anything else loads.)
const PROFILE = 'touge.profile';
const WORLD = 'touge.story.world';

function get(key) {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}
function set(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Without storage the story lasts for this visit only.
  }
}

export const storyOn = get(PROFILE) === 'story';

// A save key in the current profile.
export const saveKey = (key, story = storyOn) => (story ? key.replace(/^touge\./, 'touge.story.') : key);

export function setProfile(story) {
  set(PROFILE, story ? 'story' : 'free');
}

// The settings that belong to a save rather than to the player.
const WORLD_KEYS = ['car', 'map', 'time', 'weather', 'traffic', 'money', 'driveMode'];
export function storyWorld() {
  let w = null;
  try {
    w = JSON.parse(get(WORLD));
  } catch {
    w = null;
  }
  return { car: 'e30', map: 'dragon', time: 'night', weather: 'clear', traffic: 'off', ...(w || {}), money: 'career', driveMode: 'free' };
}
// Saving settings while in the story: free play's own car, road and so on stay as they were.
export function splitSettings(s, free) {
  const world = {};
  const shared = { ...s };
  for (const k of WORLD_KEYS) {
    world[k] = s[k];
    if (k in free) shared[k] = free[k];
    else delete shared[k];
  }
  set(WORLD, JSON.stringify(world));
  return shared;
}

// Start the story over: only the story's own keys go.
export function clearStory() {
  try {
    const drop = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith('touge.story.')) drop.push(k);
    }
    for (const k of drop) localStorage.removeItem(k);
  } catch {
    // Nothing to clear.
  }
}
