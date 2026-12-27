// "Listen to this lesson": Kit reads the lesson aloud, as it is or retold the
// way the student asks ("simpler", "like gossip"). Students can type or say
// their own way, and their own ways are kept as buttons for next time.
import React, { useEffect, useState } from 'react';
import { View, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { Text, TextInput } from './ui/AppText';
import { apiFetch } from '../lib/api';
import { speak, stopSpeaking, useVoiceInput, getVoice, setVoice, listPhoneVoices, openPhoneVoiceSettings, saveAudio } from '../lib/voice';
import { palette, fonts, space, radius } from '../lib/theme';

const PLAIN = 'Read it as it is';
const PRESETS = [PLAIN, 'Simpler', 'Like gossip', 'Like a story', 'Like I\'m 10'];
const SPEEDS = [1, 1.25, 1.5];
const SAVED = 'listen.myStyles';
const VOICES = [['warm', 'Warm'], ['upbeat', 'Upbeat'], ['calm', 'Calm'], ['clear', 'Clear']];
// How the voice should sound for each way of explaining.
const TONE = {
  [PLAIN]: 'warm, friendly tutor, natural pace',
  Simpler: 'patient and gentle, a little slower',
  'Like gossip': 'excited and gossipy, like sharing juicy news with a friend',
  'Like a story': 'storyteller, expressive, with pauses for suspense',
  "Like I'm 10": 'playful and cheerful, talking to a ten-year-old',
};

export default function ListenPanel({ lesson, plainText }) {
  const [style, setStyle] = useState(PLAIN);
  const [mine, setMine] = useState([]);        // the student's own saved ways
  const [custom, setCustom] = useState('');
  const [speed, setSpeed] = useState(1);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [retold, setRetold] = useState(null);  // { style, text }
  const [err, setErr] = useState(null);
  const [who, setWho] = useState('warm');
  const [phoneVoices, setPhoneVoices] = useState(null);   // shown when the student opens "Phone voices"
  const [saving, setSaving] = useState(false);
  const voice = useVoiceInput((said) => { setCustom(said); play(said); });

  useEffect(() => {
    AsyncStorage.getItem(SAVED).then((v) => v && setMine(JSON.parse(v))).catch(() => {});
    getVoice().then(setWho);
    return () => stopSpeaking();
  }, []);

  async function play(way = style) {
    setErr(null);
    setStyle(way);
    if (playing) stopSpeaking();
    let text = plainText;
    if (way !== PLAIN) {
      if (retold?.style === way) text = retold.text;
      else {
        setBusy(true);
        try {
          const res = await apiFetch(`/lesson-retell?lesson_id=${lesson.id}&style=${encodeURIComponent(way)}`, { method: 'POST', timeout: 60000 });
          const data = await res.json();
          if (!res.ok || data.error) throw new Error(data.error || 'Kit could not retell this one.');
          text = data.text;
          setRetold({ style: way, text });
        } catch (e) {
          setErr(e.message || 'Kit could not retell this one.');
          setBusy(false);
          return;
        }
        setBusy(false);
      }
      if (!PRESETS.includes(way) && !mine.includes(way)) {
        const next = [way, ...mine].slice(0, 3);
        setMine(next);
        AsyncStorage.setItem(SAVED, JSON.stringify(next)).catch(() => {});
      }
    }
    setPlaying(true);
    speak(text, { rate: speed, style: TONE[way] || `${way}, expressive and natural`, onDone: () => setPlaying(false) });
  }

  function stop() { stopSpeaking(); setPlaying(false); }
  function pick(v) { setWho(v); setVoice(v); if (playing) stop(); }
  async function togglePhone() {
    if (phoneVoices) return setPhoneVoices(null);
    setPhoneVoices(await listPhoneVoices());
  }
  async function save() {
    setErr(null); setSaving(true);
    try {
      const text = style !== PLAIN && retold?.style === style ? retold.text : plainText;
      await saveAudio(text, { style: TONE[style] || `${style}, expressive and natural`, name: `${lesson.title || 'Lesson'} (${style})` });
    } catch (e) {
      setErr('Kit could not save the audio just now. Try again in a minute.');
    } finally { setSaving(false); }
  }
  const ways = [...PRESETS, ...mine];

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Ionicons name="headset-outline" size={22} color={palette.ink} />
        <Text style={styles.title}>Listen to this lesson</Text>
        <TouchableOpacity onPress={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}
          style={styles.speed} accessibilityRole="button" accessibilityLabel={`Speed ${speed} times. Change speed`}>
          <Text style={styles.speedText}>{speed}x</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.label}>Kit's voice</Text>
      <View style={styles.chips}>
        {VOICES.map(([k, name]) => (
          <TouchableOpacity key={k} style={[styles.chip, who === k && styles.chipOn]} onPress={() => pick(k)}
            accessibilityRole="button" accessibilityState={who === k ? { selected: true } : {}} accessibilityLabel={`${name} voice`}>
            <Text style={[styles.chipText, who === k && styles.chipTextOn]}>{name}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={[styles.chip, who.startsWith('phone:') && styles.chipOn]} onPress={togglePhone}
          accessibilityRole="button" accessibilityLabel="Voices on your phone">
          <Text style={[styles.chipText, who.startsWith('phone:') && styles.chipTextOn]}>Phone voices</Text>
        </TouchableOpacity>
      </View>
      {phoneVoices ? (
        <View style={styles.phoneBox}>
          {phoneVoices.length === 0 ? <Text style={styles.small}>No voices found on this phone yet.</Text> : phoneVoices.map((v) => {
            const on = who === `phone:${v.identifier}`;
            return (
              <TouchableOpacity key={v.identifier} style={styles.phoneRow} onPress={() => pick(`phone:${v.identifier}`)}
                accessibilityRole="button" accessibilityState={on ? { selected: true } : {}}>
                <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? palette.primary : palette.inkSoft} />
                <Text style={styles.phoneName} numberOfLines={1}>{v.name}</Text>
                <Text style={styles.small}>{v.language}</Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity onPress={openPhoneVoiceSettings} style={styles.more} accessibilityRole="link">
            <Ionicons name="download-outline" size={18} color={palette.primary} />
            <Text style={styles.moreText}>Download more voices in your phone settings</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <Text style={styles.label}>How should Kit explain it?</Text>
      <View style={styles.chips}>
        {ways.map((w) => (
          <TouchableOpacity key={w} style={[styles.chip, style === w && styles.chipOn]} onPress={() => play(w)}
            accessibilityRole="button" accessibilityState={style === w ? { selected: true } : {}}>
            <Text style={[styles.chipText, style === w && styles.chipTextOn]}>{w}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.askRow}>
        <TextInput style={styles.input} value={voice.listening ? voice.heard : custom} onChangeText={setCustom}
          placeholder="Your way, e.g. “like a basketball game”" placeholderTextColor={palette.hint}
          returnKeyType="go" onSubmitEditing={() => custom.trim() && play(custom.trim())} maxLength={120}
          accessibilityLabel="Your own way to explain it" />
        <TouchableOpacity style={[styles.mic, voice.listening && styles.micOn]} onPress={voice.listening ? voice.stop : voice.start}
          accessibilityRole="button" accessibilityLabel={voice.listening ? 'Stop listening' : 'Say how to explain it'}>
          <Ionicons name={voice.listening ? 'stop' : 'mic'} size={22} color={voice.listening ? palette.white : palette.ink} />
        </TouchableOpacity>
      </View>
      {voice.listening ? <Text style={styles.hint}>Listening… say how you want it explained</Text> : null}

      <TouchableOpacity style={styles.play} onPress={playing ? stop : () => play(custom.trim() && !ways.includes(style) ? custom.trim() : style)}
        disabled={busy} accessibilityRole="button" accessibilityLabel={playing ? 'Stop' : `Play, ${style}`}>
        {busy ? <ActivityIndicator color={palette.white} /> : (
          <>
            <Ionicons name={playing ? 'stop' : 'play'} size={20} color={palette.white} />
            <Text style={styles.playText}>{playing ? 'Stop' : busy ? 'Kit is rewriting…' : 'Play'}</Text>
          </>
        )}
      </TouchableOpacity>
      <TouchableOpacity style={styles.saveBtn} onPress={save} disabled={saving || busy}
        accessibilityRole="button" accessibilityLabel="Save this lesson as audio">
        {saving ? <ActivityIndicator color={palette.ink} /> : <Ionicons name="download-outline" size={20} color={palette.ink} />}
        <Text style={styles.saveText}>{saving ? 'Making your audio…' : 'Save audio to listen offline'}</Text>
      </TouchableOpacity>
      {busy ? <Text style={styles.hint}>Kit is rewriting it {style.toLowerCase()}…</Text> : null}
      {err ? <Text style={styles.err}>{err}</Text> : null}

      {retold && style === retold.style ? (
        <View style={styles.retold}>
          <Text style={styles.retoldLabel}>{retold.style}</Text>
          <Text style={styles.retoldText}>{retold.text}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  phoneBox: { borderWidth: 2, borderColor: palette.rule, borderRadius: radius.md, padding: space.sm, marginBottom: space.sm },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  phoneName: { flex: 1, fontFamily: fonts.ui, fontSize: 15, color: palette.ink },
  small: { fontFamily: fonts.ui, fontSize: 13, color: palette.inkSoft },
  more: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  moreText: { fontFamily: fonts.displayMedium, fontSize: 14, color: palette.primary, flexShrink: 1 },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, minHeight: 48, marginTop: space.sm, borderRadius: radius.md, borderWidth: 2, borderColor: palette.ink },
  saveText: { fontFamily: fonts.displayMedium, fontSize: 15, color: palette.ink },
  card: { backgroundColor: palette.bg, borderWidth: 2, borderColor: palette.ink, borderRadius: radius.lg, padding: space.lg, marginBottom: space.xl },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 18, color: palette.ink },
  speed: { minWidth: 52, minHeight: 36, borderRadius: radius.pill, borderWidth: 2, borderColor: palette.ink, alignItems: 'center', justifyContent: 'center' },
  speedText: { fontFamily: fonts.displayMedium, fontSize: 14, color: palette.ink },
  label: { fontFamily: fonts.hand, fontSize: 22, color: palette.redPen, marginTop: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingVertical: space.sm },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 2, borderColor: palette.ink, justifyContent: 'center', backgroundColor: palette.bg },
  chipOn: { backgroundColor: palette.primary, borderColor: palette.primaryDark },
  chipText: { fontFamily: fonts.ui, fontSize: 15, color: palette.ink },
  chipTextOn: { color: palette.white },
  askRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
  input: { flex: 1, minHeight: 48, borderRadius: radius.md, borderWidth: 2, borderColor: palette.ink, paddingHorizontal: 12, fontSize: 15, color: palette.ink },
  mic: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: palette.ink, alignItems: 'center', justifyContent: 'center' },
  micOn: { backgroundColor: palette.redPen, borderColor: palette.redPen },
  hint: { fontFamily: fonts.hand, fontSize: 20, color: palette.primary, marginTop: 6 },
  play: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', minHeight: 52, borderRadius: radius.md, backgroundColor: palette.ink, marginTop: space.md },
  playText: { fontFamily: fonts.display, fontSize: 17, color: palette.white },
  err: { fontFamily: fonts.body, fontSize: 14, color: palette.redPen, marginTop: 6 },
  retold: { marginTop: space.md, backgroundColor: palette.note, borderLeftWidth: 6, borderLeftColor: palette.noteEdge, borderRadius: 10, padding: space.md },
  retoldLabel: { fontFamily: fonts.hand, fontSize: 22, color: palette.redPen, marginBottom: 4 },
  retoldText: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: palette.ink },
});
