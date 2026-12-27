// Voice in and out, shared by lessons and quizzes.
//   speak(text, rate)  reads text aloud in short chunks (Android caps one utterance).
//   useVoiceInput()    listens once and hands back what the student said.
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';

export function speak(text, { rate = 1, onDone } = {}) {
  Speech.stop();
  const parts = (text || '').replace(/[*_#`]/g, '').split(/(?<=[.!?])\s+/).reduce((out, s) => {
    const last = out[out.length - 1];
    if (last && (last + ' ' + s).length < 600) out[out.length - 1] = last + ' ' + s; else out.push(s);
    return out;
  }, []).filter(Boolean);
  parts.forEach((p, i) => Speech.speak(p, {
    rate, language: 'en-US',
    onDone: i === parts.length - 1 ? onDone : undefined,
    onStopped: i === parts.length - 1 ? onDone : undefined,
  }));
}
export const stopSpeaking = () => Speech.stop();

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
      Speech.stop();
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
