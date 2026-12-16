// Start-up safety nets.
//
// Right after an update, the phone can still have the old page saved for a few minutes, and that
// old page asks for game files the update replaced: they're gone, so it would sit on the loading
// screen. When that happens, load the page fresh (once).
const KEY = 'touge.freshLoad';
export function recoverStaleLoad() {
  try {
    const last = Number(sessionStorage.getItem(KEY)) || 0;
    if (Date.now() - last < 60000) return false; // already tried just now
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false;
  }
  const url = new URL(location.href);
  url.searchParams.set('fresh', Date.now().toString(36));
  location.replace(url.href);
  return true;
}
window.addEventListener('vite:preloadError', (e) => {
  if (recoverStaleLoad()) e.preventDefault();
});

// Anything else that stops the game starting shows on the loading line, so it can be reported.
export function showStartError(err) {
  const el = document.getElementById('loading');
  if (el) el.textContent = `Could not start: ${err?.message || err}. Close the tab and open the game again.`;
  console.error(err);
}
window.addEventListener('error', (e) => {
  const el = document.getElementById('loading');
  if (el && el.textContent && !el.textContent.startsWith('Could not')) el.textContent += ` (error: ${e.message})`;
});
window.addEventListener('unhandledrejection', (e) => {
  const el = document.getElementById('loading');
  if (el && el.textContent && !el.textContent.startsWith('Could not')) el.textContent += ` (error: ${e.reason?.message || e.reason})`;
});
