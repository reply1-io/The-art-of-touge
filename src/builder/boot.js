// Loads your saved cars and the builder's draft (kept in IndexedDB) before the builder starts.
import { initStore } from './customStore.js';

initStore()
  .catch(() => {})
  .then(() => import('./builder.js'));
