// Voice in and out, shared by lessons and quizzes.
//   speak(text, opts)  reads text aloud in a natural voice, piece by piece.
//   useVoiceInput()    listens once and hands back what the student said.
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import * as Speech from 'expo-speech';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Linking, Platform } from 'react-native';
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

// Voices installed on the phone. Students can download more in the phone's
// text-to-speech settings, then pick them here. Stored as 'phone:<identifier>'.
export async function listPhoneVoices() {
  try {
    const all = await Speech.getAvailableVoicesAsync();
    return all.filter((v) => /^(en|fil|tl)/i.test(v.language || ''))
      .sort((a, b) => (b.quality === 'Enhanced') - (a.quality === 'Enhanced') || a.language.localeCompare(b.language))
      .slice(0, 12);
  } catch (_) { return []; }
}
export function openPhoneVoiceSettings() {
  if (Platform.OS === 'android') Linking.sendIntent('com.android.settings.TTS_SETTINGS').catch(() => Linking.openSettings());
  else Linking.openSettings();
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

function phoneVoice(parts, rate, onDone, voiceId) {
  parts.forEach((p, i) => Speech.speak(p, {
    rate, language: 'en-US', ...(voiceId ? { voice: voiceId } : {}),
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
  if (voice.startsWith('phone:')) return phoneVoice(parts, rate, onDone, voice.slice(6));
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

// The sound samples inside a WAV file (after its 'data' marker).
function wavData(b) {
  for (let i = 12; i < Math.min(b.length - 8, 400); i++) {
    if (b[i] === 100 && b[i + 1] === 97 && b[i + 2] === 116 && b[i + 3] === 97) return b.slice(i + 8);
  }
  return b.slice(44);
}

// Make the whole text as one audio file and open the share sheet, so the
// student can keep it in Files or Drive and listen offline.
export async function saveAudio(text, { style, name = 'StudyApp lesson' } = {}) {
  let voice = await getVoice();
  if (voice.startsWith('phone:')) voice = 'warm';   // phone voices can't be saved as files
  const pcm = [];
  for (const piece of pieces(text)) {
    const uri = await fetchAudio(piece, style, voice, 'save');
    const f = new File(uri);
    const bytes = await f.bytes();
    pcm.push(wavData(bytes));   // keep only the sound, not each piece's header
    f.delete();
  }
  const size = pcm.reduce((n, b) => n + b.length, 0);
  const out = new Uint8Array(44 + size);
  const dv = new DataView(out.buffer);
  const str = (o, t) => [...t].forEach((c, i) => out[o + i] = c.charCodeAt(0));
  str(0, 'RIFF'); dv.setUint32(4, 36 + size, true); str(8, 'WAVEfmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, 24000, true); dv.setUint32(28, 48000, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  str(36, 'data'); dv.setUint32(40, size, true);
  let at = 44; pcm.forEach((b) => { out.set(b, at); at += b.length; });
  const file = new File(Paths.document, `${name.replace(/[^\w -]/g, '').slice(0, 60) || 'lesson'}.wav`);
  if (file.exists) file.delete();
  file.write(out);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'audio/wav', dialogTitle: 'Save this lesson audio' });
  return file.uri;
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
