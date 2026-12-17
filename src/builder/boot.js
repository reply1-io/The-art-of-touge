// Loads your saved cars and the builder's draft (kept in IndexedDB) before the builder starts.
import { initStore } from './customStore.js';
import { recoverStaleLoad, showStartError } from '../bootGuard.js';

Promise.race([initStore(), new Promise((ok) => setTimeout(ok, 8000))])
  .catch(() => {})
  .then(() => import('./builder.js'))
  .catch((err) => recoverStaleLoad(err) || showStartError(err));
