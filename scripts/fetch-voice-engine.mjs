// Downloads the speech engine (sherpa-onnx, Apache-2.0) after npm install.
// It is 42 MB, so it is fetched and checked instead of kept in git.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const URL_ =
  'https://github.com/k2-fsa/sherpa-onnx/releases/download/v2.0.4/sherpa-onnx-static-link-onnxruntime-2.0.4.aar';
const SHA = '0a8a733aeec4da28f0a22375606ee1c7d8b9c7125babd707a9a0d4e3a3975087';
const file = fileURLToPath(
  new URL('../modules/kit-voice/android/libs/sherpa-onnx.aar', import.meta.url),
);
const sha = (b) => createHash('sha256').update(b).digest('hex');

if (!existsSync(file) || sha(readFileSync(file)) !== SHA) {
  const res = await fetch(URL_);
  if (!res.ok) throw new Error(`voice engine download failed: ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (sha(bytes) !== SHA) throw new Error('voice engine download is damaged or changed');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, bytes);
}
console.log('voice engine ready');
