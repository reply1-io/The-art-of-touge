import { defineConfig } from 'vite';

// Relative base so the build works from any folder (GitHub Pages project sites, Netlify, a phone test link).
export default defineConfig({
  base: './',
  // (Marks what the game keeps on the phone, so a new version starts fresh: see landCache.js.)
  define: { __BUILD__: JSON.stringify(String(Date.now())) },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 3000,
    // Two pages: the game, and the Car Builder.
    rollupOptions: { input: { main: 'index.html', builder: 'car-builder.html' } },
  },
});
