// Voice in and out, shared by lessons, flashcards and quizzes.
//   speak(text, opts)  reads text aloud with Kit's voice, made on the phone.
//   prepare(text)      makes the first pieces early, so Play starts sooner.
//   useVoiceInput()    listens once and hands back what the student said.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import KitVoice from '../modules/kit-voice';
import { joinWav, pieces, sayable, toVoice } from './speechText';
import { downloadVoice, modelDir, VOICE_MB, voiceReady } from './voiceModel';
import { makeQueue } from './voiceQueue';

let session = 0;
let player = null;
let speed = 1;

// Changes the speed now, also of what is playing.
export function setSpeed(rate) {
  speed = rate;
  try {
    player?.setPlaybackRate(rate);
  } catch (_) {}
}

export const getVoice = async () =>
  toVoice(await AsyncStorage.getItem('voice.name').catch(() => null)).id;
export const setVoice = (v) => AsyncStorage.setItem('voice.name', v).catch(() => {});

// Finished pieces stay in the cache folder, so replaying a lesson is instant.
const cache = new Directory(Paths.cache, 'kit-voice');
const CACHE_LIMIT = 150e6;

function hash(s) {
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

function trimCache() {
  const files = cache
    .list()
    .filter((f) => f instanceof File)
    .map((f) => ({ f, at: f.modificationTime || 0, size: f.size }));
  let total = files.reduce((n, x) => n + x.size, 0);
  files.sort((x, y) => x.at - y.at);
  for (const x of files) {
    if (total <= CACHE_LIMIT) break;
    x.f.delete();
    total -= x.size;
  }
}

const queue = makeQueue(async (key) => {
  const { text, sid } = JSON.parse(key);
  const file = new File(cache, `${hash(key)}.wav`);
  if (file.exists) return file.uri;
  if (!cache.exists) cache.create({ intermediates: true, idempotent: true });
  trimCache();
  await KitVoice.make(text, sid, modelDir.uri, file.uri);
  return file.uri;
});
const make = (text, voice, owner, urgent) =>
  queue.add(JSON.stringify({ text: sayable(text), sid: toVoice(voice).sid }), owner, urgent);

export async function prepare(text) {
  if (!voiceReady()) return;
  const voice = await getVoice();
  pieces(text)
    .slice(0, 3)
    .forEach((p) => {
      make(p, voice, 'play').catch(() => {});
    });
}

// Resolves when the piece has finished (or was stopped), rejects if it can't play.
function play(uri, id, onSound) {
  return new Promise((resolve, reject) => {
    if (id !== session) return resolve();
    player?.remove();
    const mine = createAudioPlayer({ uri }, { updateInterval: 100 });
    player = mine;
    mine.setPlaybackRate(speed);
    const late = setTimeout(() => {
      sub.remove();
      reject(new Error('no sound'));
    }, 8000);
    const sub = mine.addListener('playbackStatusUpdate', (st) => {
      if (st.playing || st.didJustFinish || id !== session) clearTimeout(late);
      if (st.playing && id === session) onSound();
      if (st.didJustFinish || id !== session) {
        sub.remove();
        resolve();
      }
    });
    mine.play();
  });
}

function offerDownload() {
  Alert.alert(
    "Get Kit's voice",
    `Kit needs a one-time download (${VOICE_MB} MB) to read aloud. After that it works offline.`,
    [
      { text: 'Not now', style: 'cancel' },
      {
        text: 'Download',
        onPress: () =>
          downloadVoice()
            .then(() => Alert.alert("Kit's voice is ready", 'Tap the speaker again to listen.'))
            .catch((e) => Alert.alert('Could not get the voice', e.message)),
      },
    ],
  );
}

// onState('loading') while sound is being made, 'playing' once it can be heard,
// 'idle' at the end. `quiet` is for reading the student did not tap for.
export async function speak(text, { rate = 1, onState = () => {}, quiet = false } = {}) {
  stopSpeaking();
  const id = ++session;
  speed = rate;
  const parts = pieces(text);
  if (!parts.length) return;
  if (!voiceReady()) {
    if (!quiet) offerDownload();
    return;
  }
  const tell = (s) => {
    if (id === session) onState(s);
  };
  tell('loading');
  setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  try {
    const voice = await getVoice();
    for (let i = 0; i < parts.length && id === session; i++) {
      const wait = make(parts[i], voice, 'play', true);
      const slow = setTimeout(() => tell('loading'), 150); // only when the piece isn't ready yet
      // Keep two pieces ahead of the one playing.
      parts.slice(i + 1, i + 3).forEach((p) => {
        make(p, voice, 'play').catch(() => {});
      });
      const uri = await wait.finally(() => clearTimeout(slow));
      await play(uri, id, () => tell('playing'));
    }
    tell('idle');
  } catch (_) {
    if (id !== session) return; // stopped on purpose
    tell('idle');
    if (!quiet)
      Alert.alert(
        "Kit couldn't read that",
        'Please try again. If it keeps happening, close the app and open it again.',
      );
  }
}

// Make the whole text as one audio file and open the share sheet, so the
// student can keep it in Files or Drive and listen offline.
export async function saveAudio(text, { name = 'StudyApp lesson' } = {}) {
  const voice = await getVoice();
  const parts = [];
  for (const p of pieces(text)) parts.push(await new File(await make(p, voice, 'save')).bytes());
  const file = new File(
    Paths.document,
    `${name.replace(/[^\w -]/g, '').slice(0, 60) || 'lesson'}.wav`,
  );
  if (file.exists) file.delete();
  file.write(joinWav(parts));
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(file.uri, {
      mimeType: 'audio/wav',
      dialogTitle: 'Save this lesson audio',
    });
  return file.uri;
}

export function stopSpeaking() {
  session++;
  queue.drop('play');
  try {
    player?.pause();
    player?.remove();
  } catch (_) {}
  player = null;
}

// Only one screen listens at a time; the others ignore the events.
let owner = 0;
let nextId = 1;

export function useVoiceInput(onFinal) {
  const id = useRef(nextId++).current;
  const cb = useRef(onFinal);
  cb.current = onFinal;
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState('');
  const mine = () => owner === id;

  useSpeechRecognitionEvent('start', () => {
    if (mine()) setListening(true);
  });
  useSpeechRecognitionEvent('end', () => {
    if (mine()) setListening(false);
  });
  useSpeechRecognitionEvent('result', (e) => {
    if (!mine()) return;
    const t = e.results?.[0]?.transcript || '';
    setHeard(t);
    if (e.isFinal && t) cb.current?.(t);
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (!mine()) return;
    setListening(false);
    if (e.error !== 'no-speech' && e.error !== 'aborted')
      Alert.alert('Could not hear that', 'Try again, a little closer to the phone.');
  });
  useEffect(
    () => () => {
      if (mine()) ExpoSpeechRecognitionModule.abort();
    },
    [],
  );

  async function start() {
    try {
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Microphone is off',
          'Allow StudyApp to use the microphone in your phone settings to answer by voice.',
        );
        return;
      }
      stopSpeaking();
      owner = id;
      setHeard('');
      ExpoSpeechRecognitionModule.start({ lang: 'en-US', interimResults: true, continuous: false });
    } catch (_) {
      Alert.alert(
        'Voice is not available',
        'This phone has no speech recognition service turned on.',
      );
    }
  }
  const stop = () => {
    if (mine()) ExpoSpeechRecognitionModule.stop();
  };
  return { listening, heard, start, stop };
}

// Which choice did the student say? Accepts the answer's words ("chinese"),
// its letter ("b", "letter b", "bee") or its place ("the second one").
const LETTERS = { a: 0, ay: 0, b: 1, be: 1, bee: 1, c: 2, see: 2, sea: 2, d: 3, de: 3, dee: 3 };
const PLACES = {
  first: 0,
  one: 0,
  1: 0,
  second: 1,
  two: 1,
  2: 1,
  third: 2,
  three: 2,
  3: 2,
  fourth: 3,
  four: 3,
  4: 3,
};
const words = (t) =>
  (t || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

export function matchChoice(said, choices) {
  const w = words(said);
  if (!w.length) return -1;
  const scores = choices.map((c) => {
    const cw = words(c).filter((x) => x.length > 2);
    if (!cw.length) return 0;
    return cw.filter((x) => w.includes(x)).length / cw.length;
  });
  const best = scores.indexOf(Math.max(...scores));
  if (scores[best] >= 0.5) return best;
  const tail = w.slice(-2);
  const letterWord = w.length <= 3 && tail.find((x) => x in LETTERS);
  if (letterWord) return LETTERS[letterWord];
  const place = w.find((x) => x in PLACES);
  if (place && w.length <= 4) return PLACES[place];
  return -1;
}
