/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/** All files below a directory, as '/'-separated paths relative to it. */
function listFiles(dir: string, root = dir): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full, root) : [relative(root, full).split(sep).join('/')];
  });
}

/** Fills the version and the file list into dist/sw.js so the first visit can cache the whole application (offline use). */
function serviceWorkerManifest(): Plugin {
  let outDir = 'dist';
  return {
    name: 'singularity-sw-manifest',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle: {
      order: 'post',
      handler() {
        const swPath = join(outDir, 'sw.js');
        const files = listFiles(outDir).filter((f) => f !== 'sw.js' && !f.endsWith('.map'));
        // The file names carry content hashes, so their digest gives every changed build its own cache.
        const build = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 8);
        const source = readFileSync(swPath, 'utf8')
          .replace('__VERSION__', `${pkg.version}-${build}`)
          .replace('__FILES__', JSON.stringify(['./', ...files]));
        writeFileSync(swPath, source);
      },
    },
  };
}

// Relative base so the production build can be hosted from any sub-path.
export default defineConfig({
  base: './',
  plugins: [react(), serviceWorkerManifest()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: {
    target: 'es2022',
    sourcemap: false, // the 4 MB map was shipped to every visitor; build with `vite build --sourcemap` when debugging
    chunkSizeWarningLimit: 700, // three.js alone is ~700 kB minified; it has its own chunk below
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 20 },
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|zustand)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
  test: {
    // Pure-math unit tests only; browser behaviour is covered by Playwright (tests/e2e).
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
