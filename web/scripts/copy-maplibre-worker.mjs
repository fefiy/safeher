#!/usr/bin/env node
/**
 * MapLibre loads its web worker from a separate file, which the Next.js webpack build
 * cannot resolve. Copy the installed worker into public/ so the map can load it from
 * /maplibre-gl-worker.mjs (see components/maps/LiveMap.tsx). Runs after npm install.
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(web, 'node_modules', 'maplibre-gl', 'dist', 'maplibre-gl-worker.mjs');
if (!existsSync(src)) {
  console.warn('maplibre-gl not installed yet; skipping worker copy.');
  process.exit(0);
}
mkdirSync(join(web, 'public'), { recursive: true });
copyFileSync(src, join(web, 'public', 'maplibre-gl-worker.mjs'));
console.log('Copied maplibre-gl-worker.mjs to public/');
