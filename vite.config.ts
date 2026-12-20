/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so the production build can be hosted from any sub-path.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: {
    target: 'es2022',
    sourcemap: true,
    chunkSizeWarningLimit: 900, // three.js alone is ~700 kB minified
  },
  test: {
    // Pure-math unit tests only; browser behaviour is covered by Playwright (tests/e2e).
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
