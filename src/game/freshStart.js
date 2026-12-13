// The money update (once): every car goes back to stock and you start with nothing.
// This must run before config.js reads the saved tuning, so main.js imports it first.
const FLAG = 'touge.career.v2';
try {
  if (typeof localStorage !== 'undefined' && !localStorage.getItem(FLAG)) {
    const drop = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      // Each car's parts (and engine swap), the old shared setup, and the old wallet.
      if (/^touge\.tuning\./.test(k) || k === 'touge.wallet.v1' || k === 'touge.legacyClaim') drop.push(k);
    }
    for (const k of drop) localStorage.removeItem(k);
    const s = JSON.parse(localStorage.getItem('touge.settings.v4') || '{}');
    s.money = 'career';
    localStorage.setItem('touge.settings.v4', JSON.stringify(s));
    localStorage.setItem(FLAG, '1');
  }
} catch {
  // Without storage there is nothing to reset.
}
