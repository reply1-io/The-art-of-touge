// Unlimited money is the owner's alone. Opening the game once with the right ?owner= code (or
// typing it in after holding the money on the title screen) unlocks the Money setting on that
// device. Only the code's fingerprint is kept here.
const FLAG = 'touge.owner';
const PRINT = '705e5b57dafcadf637b7452494dc02529f83471411c406242f2aaa2e05c1e3c7';

export function isOwner() {
  try {
    return localStorage.getItem(FLAG) === PRINT;
  } catch {
    return false;
  }
}

// Try a code. True if it was right (and saved on this device).
export async function unlockOwner(code) {
  if (!code || !globalThis.crypto?.subtle) return false;
  const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code.trim()));
  if ([...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, '0')).join('') !== PRINT) return false;
  try {
    localStorage.setItem(FLAG, PRINT);
    return true;
  } catch {
    return false;
  }
}
