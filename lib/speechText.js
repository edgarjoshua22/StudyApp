// What Kit says and who says it. No phone code here, so it can be tested with
// plain Node: npm test.

// `sid` is the speaker number inside the Supertonic 3 voice file.
// The first is the default: its pitch moves the most of the ten, so it sounds
// the least flat.
export const VOICES = [
  { id: 'v6', name: 'Expressive', sid: 5 },
  { id: 'v3', name: 'Lively', sid: 2 },
  { id: 'v2', name: 'Bright', sid: 1 },
  { id: 'v9', name: 'Low', sid: 8 },
];
// Older versions saved other names ('warm', 'phone:...'): those get the first voice.
export const toVoice = (id) => VOICES.find((v) => v.id === id) || VOICES[0];

// English rules mangle these, so they are spelled the way they sound.
const SOUNDS_LIKE = { barangay: 'bahrangai', datu: 'dahtoo' };
const FILIPINO = new RegExp(`\\b(${Object.keys(SOUNDS_LIKE).join('|')})(s?)\\b`, 'gi');
export const sayable = (text) => text.replace(FILIPINO, (_, w, s) => SOUNDS_LIKE[w.toLowerCase()] + s);

// Split at sentences. Pieces start small and grow, so sound starts soon and the
// next piece is ready before the one playing ends.
const CAPS = [80, 140, 220];
const LONGEST = 220;

// A sentence too long to make in one go breaks at a comma, or else at a space.
function shorter(s) {
  const out = [];
  while (s.length > LONGEST) {
    const head = s.slice(0, LONGEST);
    const comma = Math.max(...[', ', '; ', ': '].map((m) => head.lastIndexOf(m))) + 1;
    const at = comma > 60 ? comma : head.lastIndexOf(' ') > 0 ? head.lastIndexOf(' ') : LONGEST;
    out.push(s.slice(0, at)); s = s.slice(at).trim();
  }
  return s ? [...out, s] : out;
}

export function pieces(text) {
  // A line with no full stop (a heading, a list item) gets one, so Kit pauses there.
  const sentences = (text || '').replace(/[*_#`$]/g, '').split(/\n+/)
    .map((l) => l.replace(/^\s*[-•]\s+/, '').trim()).filter(Boolean)
    .map((l) => (/[.!?,;:]["')\]]?$/.test(l) ? l : `${l}.`))
    .flatMap((l) => l.split(/(?<=[.!?])\s+/)).filter(Boolean).flatMap(shorter);
  const out = [];
  for (const s of sentences) {
    const cap = CAPS[Math.min(out.length, CAPS.length) - 1];
    const last = out[out.length - 1];
    if (last && last.length + 1 + s.length <= cap) out[out.length - 1] = `${last} ${s}`; else out.push(s);
  }
  return out;
}

// The sound samples inside a WAV file (after its 'data' marker).
function wavData(b) {
  for (let i = 12; i < Math.min(b.length - 8, 400); i++) {
    if (b[i] === 100 && b[i + 1] === 97 && b[i + 2] === 116 && b[i + 3] === 97) return b.slice(i + 8);
  }
  return b.slice(44);
}

// Several 16-bit mono WAV files as one.
export function joinWav(files) {
  const rate = new DataView(files[0].buffer, files[0].byteOffset).getUint32(24, true);
  const pcm = files.map(wavData);
  const size = pcm.reduce((n, b) => n + b.length, 0);
  const out = new Uint8Array(44 + size);
  const dv = new DataView(out.buffer);
  const str = (o, t) => [...t].forEach((c, i) => { out[o + i] = c.charCodeAt(0); });
  str(0, 'RIFF'); dv.setUint32(4, 36 + size, true); str(8, 'WAVEfmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  str(36, 'data'); dv.setUint32(40, size, true);
  let at = 44;
  pcm.forEach((b) => { out.set(b, at); at += b.length; });
  return out;
}
