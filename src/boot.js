// Loads your Car Builder cars (kept in IndexedDB) before the game starts, so the car list has them.
import { initStore } from './builder/customStore.js';
import { recoverStaleLoad, showStartError } from './bootGuard.js';

// (whatever happens, the page starts within a few seconds)
Promise.race([initStore(), new Promise((ok) => setTimeout(ok, 8000))])
  .catch(() => {})
  .then(() => import('./main.js'))
  .catch((err) => recoverStaleLoad(err) || showStartError(err));
