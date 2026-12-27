// Voice in and out, shared by lessons and quizzes.
//   speak(text, opts)  reads text aloud in a natural voice, piece by piece.
//   useVoiceInput()    listens once and hands back what the student said.
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import * as Speech from 'expo-speech';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { apiFetch } from './api';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';

// Natural voice: the backend turns each piece into audio (Gemini TTS) and the app
// plays piece 1 while piece 2 is being made. If the voice can't be reached, the
// phone's own voice reads the rest so the student is never left in silence.
let session = 0;
let player = null;

function pieces(text) {
  const sentences = (text || '').replace(/[*_#`$]/g, '').split(/(?<=[.!?])\s+/).filter(Boolean);
  const out = [];
  for (const s of sentences) {
    const cap = out.length === 0 ? 260 : 700;   // a short first piece starts sooner
    const last = out[out.length - 1];
    if (last && (last + ' ' + s).length < cap) out[out.length - 1] = last + ' ' + s; else out.push(s);
  }
  return out;
}

export async function getVoice() {
  return (await AsyncStorage.getItem('voice.name').catch(() => null)) || 'warm';
}
export const setVoice = (v) => AsyncStorage.setItem('voice.name', v).catch(() => {});

async function fetchAudio(text, style, voice, id) {
  const res = await apiFetch('/speak', {
    method: 'POST', timeout: 45000,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, style, voice }),
  });
  if (!res.ok) throw new Error('voice ' + res.status);
  const buf = await res.arrayBuffer();
  const file = new File(Paths.cache, `speak-${id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.wav`);
  file.write(new Uint8Array(buf));
  return file.uri;
}

function play(uri, rate, id) {
  return new Promise((resolve) => {
    if (id !== session) return resolve();
    player?.remove();
    player = createAudioPlayer({ uri });
    player.setPlaybackRate(rate);
    const sub = player.addListener('playbackStatusUpdate', (st) => {
      if (st.didJustFinish || id !== session) {
        sub.remove();
        try { new File(uri).delete(); } catch (_) {}
        resolve();
      }
    });
    player.play();
  });
}

function phoneVoice(parts, rate, onDone) {
  parts.forEach((p, i) => Speech.speak(p, {
    rate, language: 'en-US',
    onDone: i === parts.length - 1 ? onDone : undefined,
    onStopped: i === parts.length - 1 ? onDone : undefined,
  }));
}

export async function speak(text, { rate = 1, onDone, style } = {}) {
  stopSpeaking();
  const id = ++session;
  const parts = pieces(text);
  if (!parts.length) return onDone?.();
  setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  const voice = await getVoice();
  let next = fetchAudio(parts[0], style, voice, id);
  for (let i = 0; i < parts.length; i++) {
    let uri;
    try { uri = await next; } catch (_) {
      if (id === session) phoneVoice(parts.slice(i), rate, onDone);
      return;
    }
    if (id !== session) return;
    if (i + 1 < parts.length) { next = fetchAudio(parts[i + 1], style, voice, id); next.catch(() => {}); }
    await play(uri, rate, id);
    if (id !== session) return;
  }
  onDone?.();
}

export function stopSpeaking() {
  session++;
  Speech.stop();
  try { player?.pause(); player?.remove(); } catch (_) {}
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

  useSpeechRecognitionEvent('start', () => { if (mine()) setListening(true); });
  useSpeechRecognitionEvent('end', () => { if (mine()) setListening(false); });
  useSpeechRecognitionEvent('result', (e) => {
    if (!mine()) return;
    const t = e.results?.[0]?.transcript || '';
    setHeard(t);
    if (e.isFinal && t) cb.current?.(t);
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (!mine()) return;
    setListening(false);
    if (e.error !== 'no-speech' && e.error !== 'aborted') Alert.alert('Could not hear that', 'Try again, a little closer to the phone.');
  });
  useEffect(() => () => { if (mine()) ExpoSpeechRecognitionModule.abort(); }, []);

  async function start() {
    try {
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Microphone is off', 'Allow StudyApp to use the microphone in your phone settings to answer by voice.');
        return;
      }
      stopSpeaking();
      owner = id;
      setHeard('');
      ExpoSpeechRecognitionModule.start({ lang: 'en-US', interimResults: true, continuous: false });
    } catch (_) {
      Alert.alert('Voice is not available', 'This phone has no speech recognition service turned on.');
    }
  }
  const stop = () => { if (mine()) ExpoSpeechRecognitionModule.stop(); };
  return { listening, heard, start, stop };
}

// Which choice did the student say? Accepts the answer's words ("chinese"),
// its letter ("b", "letter b", "bee") or its place ("the second one").
const LETTERS = { a: 0, ay: 0, b: 1, be: 1, bee: 1, c: 2, see: 2, sea: 2, d: 3, de: 3, dee: 3 };
const PLACES = { first: 0, one: 0, '1': 0, second: 1, two: 1, '2': 1, third: 2, three: 2, '3': 2, fourth: 3, four: 3, '4': 3 };
const words = (t) => (t || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);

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
