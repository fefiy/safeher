#!/usr/bin/env node
/**
 * Track B3: downloads the on-device voice-trigger files (not committed to git):
 *   - sherpa-onnx Android library (AAR)       → android/app/libs/
 *   - Silero VAD + CAM++ speaker-embedding model → android/app/src/main/assets/sherpa/
 *
 *   cd mobile && npm run voice:fetch
 *
 * Every file is pinned to a release and checked against a SHA-256 hash. Without these
 * files the app still builds; the voice code word is simply unavailable.
 */
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const mobile = join(dirname(fileURLToPath(import.meta.url)), '..');
const REL = 'https://github.com/k2-fsa/sherpa-onnx/releases/download';

export const FILES = [
  {
    // v2.0.1 (2026-10-26). Static-link build: carries its own onnxruntime.
    url: `${REL}/v2.0.1/sherpa-onnx-static-link-onnxruntime-2.0.1.aar`,
    dest: 'android/app/libs/sherpa-onnx.aar',
    sha256: '07e042d97f3a6bd5b7fe74d4eef0513dc01a714b16c15a903250095aba43a575',
  },
  {
    url: `${REL}/asr-models/silero_vad.onnx`,
    dest: 'android/app/src/main/assets/sherpa/silero_vad.onnx',
    sha256: '9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6',
  },
  {
    // Matches checksum.txt published with the speaker-recongition-models release.
    url: `${REL}/speaker-recongition-models/3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx`,
    dest: 'android/app/src/main/assets/sherpa/speaker.onnx',
    sha256: '53cab20ba8f2eb2f6e2d89ecc18e88ef3222169b61b4419cbc13666744a4574b',
  },
];

function sha256(path) {
  return new Promise((resolve, reject) => {
    const h = createHash('sha256');
    createReadStream(path)
      .on('data', (d) => h.update(d))
      .on('end', () => resolve(h.digest('hex')))
      .on('error', reject);
  });
}

let failed = false;
for (const f of FILES) {
  const dest = join(mobile, f.dest);
  if (existsSync(dest) && (await sha256(dest)) === f.sha256) {
    console.log(`ok       ${f.dest}`);
    continue;
  }
  mkdirSync(dirname(dest), { recursive: true });
  const tmp = `${dest}.download`;
  process.stdout.write(`download ${f.dest} … `);
  const res = await fetch(f.url, { redirect: 'follow' });
  if (!res.ok) {
    console.log(`failed (HTTP ${res.status})`);
    failed = true;
    continue;
  }
  await writeFile(tmp, Buffer.from(await res.arrayBuffer()));
  const got = await sha256(tmp);
  if (got !== f.sha256) {
    rmSync(tmp, { force: true });
    console.log(`hash mismatch (got ${got}) — file removed`);
    failed = true;
    continue;
  }
  renameSync(tmp, dest);
  console.log('ok');
}
process.exit(failed ? 1 : 0);
