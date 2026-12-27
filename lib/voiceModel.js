// Kit's voice lives on the phone: seven files, downloaded once.
// Model: Supertonic 3 by Supertone (see the licence in its repository).

import { Directory, File, Paths } from 'expo-file-system';
import * as Legacy from 'expo-file-system/legacy';
import { useEffect, useState } from 'react';
import KitVoice from '../modules/kit-voice';
import { untilStalled } from './stall';

// Pinned to one commit, so the voice can never change under us.
const FROM =
  'https://huggingface.co/csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/resolve/cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4/';
const FILES = [
  ['tts.json', 8253, '42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09'],
  [
    'unicode_indexer.bin',
    262144,
    '8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30',
  ],
  ['voice.bin', 517168, '67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8'],
  [
    'duration_predictor.int8.onnx',
    3700147,
    'c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db',
  ],
  [
    'vocoder.int8.onnx',
    25991073,
    'e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152',
  ],
  [
    'text_encoder.int8.onnx',
    36416150,
    'c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff',
  ],
  [
    'vector_estimator.int8.onnx',
    78400833,
    '20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd',
  ],
];
const TOTAL = FILES.reduce((n, f) => n + f[1], 0);
export const VOICE_MB = Math.round(TOTAL / 1e6);

// Not the cache folder: Android may empty that at any time.
export const modelDir = new Directory(Paths.document, 'kit-voice-3');
const has = ([name, size]) => {
  const f = new File(modelDir, name);
  return f.exists && f.size === size;
};

// 'none' (this phone can't), 'missing', 'loading' or 'ready'
let state = { status: !KitVoice ? 'none' : FILES.every(has) ? 'ready' : 'missing', progress: 0 };
const watchers = new Set();
const set = (s) => {
  state = { ...state, ...s };
  watchers.forEach((w) => {
    w(state);
  });
};
export const voiceReady = () => state.status === 'ready';

export function useVoiceModel() {
  const [s, setS] = useState(state);
  useEffect(() => {
    setS(state);
    watchers.add(setS);
    return () => {
      watchers.delete(setS);
    };
  }, []);
  return s;
}

let running = null;
export function downloadVoice() {
  running ||= download().finally(() => {
    running = null;
  });
  return running;
}

async function download() {
  set({ status: 'loading', progress: 0 });
  try {
    if (!modelDir.exists) modelDir.create({ intermediates: true });
    let done = 0;
    for (const file of FILES) {
      const [name, size, sha] = file;
      if (!has(file)) {
        const part = new File(modelDir, `${name}.part`);
        if (part.exists) part.delete();
        let shown = 0;
        let job;
        const res = await untilStalled((moved) => {
          job = Legacy.createDownloadResumable(FROM + name, part.uri, {}, (p) => {
            moved();
            if (p.totalBytesWritten - shown < 1e6) return; // redraw once per MB
            shown = p.totalBytesWritten;
            set({ progress: (done + shown) / TOTAL });
          });
          return job.downloadAsync();
        }, 45000).catch((e) => {
          job.cancelAsync().catch(() => {});
          throw e;
        });
        // The name is only given to a file that is whole and is the one we expect.
        if (res?.status !== 200 || (await KitVoice.sha256(part.uri)) !== sha) {
          if (part.exists) part.delete();
          throw new Error('incomplete');
        }
        const file_ = new File(modelDir, name);
        if (file_.exists) file_.delete();
        part.move(file_);
      }
      done += size;
      set({ progress: done / TOTAL });
    }
    set({ status: 'ready' });
  } catch (e) {
    set({ status: 'missing' });
    throw new Error(
      'The download stopped. Check your internet and free space, then try again. It continues from the last finished part.',
    );
  }
}
