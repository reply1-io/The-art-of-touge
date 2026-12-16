// Loads your Car Builder cars (kept in IndexedDB) before the game starts, so the car list has them.
import { initStore } from './builder/customStore.js';

initStore()
  .catch(() => {})
  .then(() => import('./main.js'));
