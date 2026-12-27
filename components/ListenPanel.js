// "Listen to this lesson": Kit reads the lesson aloud, as it is or retold the
// way the student picks ("simpler", "like gossip").

import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';
import { apiFetch } from '../lib/api';
import { VOICES } from '../lib/speechText';
import { fonts, palette, radius, space } from '../lib/theme';
import {
  getVoice,
  prepare,
  saveAudio,
  setVoice,
  setSpeed as setVoiceSpeed,
  speak,
  stopSpeaking,
} from '../lib/voice';
import { downloadVoice, useVoiceModel, VOICE_MB } from '../lib/voiceModel';
import { Text } from './ui/AppText';

const PLAIN = 'Read it as it is';
const PRESETS = [PLAIN, 'Simpler', 'Like gossip', 'Like a story', "Like I'm 10"];
const SPEEDS = [1, 1.25, 1.5];
export default function ListenPanel({ lesson, plainText }) {
  const [style, setStyle] = useState(PLAIN);
  const [speed, setSpeed] = useState(1);
  const [busy, setBusy] = useState(false);
  const [sound, setSound] = useState('idle'); // 'idle' | 'loading' | 'playing'
  const model = useVoiceModel();
  const [retold, setRetold] = useState(null); // { style, text }
  const [err, setErr] = useState(null);
  const [who, setWho] = useState(VOICES[0].id);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getVoice().then(setWho);
    return () => stopSpeaking();
  }, []);

  // Make the start of the lesson early, so Play has something to play.
  useEffect(() => {
    if (model.status === 'ready') prepare(plainText);
  }, [model.status, plainText, who]);

  async function play(way = style) {
    setErr(null);
    setStyle(way);
    stop();
    let text = plainText;
    if (way !== PLAIN) {
      if (retold?.style === way) text = retold.text;
      else {
        setBusy(true);
        try {
          const res = await apiFetch(
            `/lesson-retell?lesson_id=${lesson.id}&style=${encodeURIComponent(way)}`,
            { method: 'POST', timeout: 60000 },
          );
          const data = await res.json();
          if (!res.ok || data.error)
            throw new Error(data.error || 'Kit could not retell this one.');
          text = data.text;
          setRetold({ style: way, text });
        } catch (e) {
          setErr(e.message || 'Kit could not retell this one.');
          setBusy(false);
          return;
        }
        setBusy(false);
      }
    }
    speak(text, { rate: speed, onState: setSound });
  }

  function stop() {
    stopSpeaking();
    setSound('idle');
  }
  // A new voice or speed takes over at once if Kit is already reading.
  async function pick(v) {
    const reading = sound !== 'idle';
    stop();
    await setVoice(v);
    setWho(v);
    if (reading) play();
  }
  function faster() {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(next);
    setVoiceSpeed(next);
  }
  async function getModel() {
    setErr(null);
    try {
      await downloadVoice();
    } catch (e) {
      setErr(e.message);
    }
  }
  async function save() {
    setErr(null);
    setSaving(true);
    try {
      const text = style !== PLAIN && retold?.style === style ? retold.text : plainText;
      await saveAudio(text, { name: `${lesson.title || 'Lesson'} (${style})` });
    } catch (e) {
      setErr('Kit could not save the audio just now. Try again in a minute.');
    } finally {
      setSaving(false);
    }
  }

  if (model.status === 'none') return null; // no voice engine in this build
  if (model.status !== 'ready') {
    const pct = Math.round(model.progress * 100);
    return (
      <View style={styles.card}>
        <View style={styles.head}>
          <Ionicons name="headset-outline" size={22} color={palette.ink} />
          <Text style={styles.title}>Listen to this lesson</Text>
        </View>
        <Text style={styles.about}>
          Get Kit's voice once ({VOICE_MB} MB). After that Kit reads your lessons aloud, even
          offline.
        </Text>
        {model.status === 'loading' ? (
          <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }}>
            <View style={styles.bar}>
              <View style={[styles.barFill, { width: `${pct}%` }]} />
            </View>
            <Text style={styles.about}>{pct}%. Keep StudyApp open until it's done.</Text>
          </View>
        ) : (
          <TouchableOpacity style={styles.play} onPress={getModel} accessibilityRole="button">
            <Ionicons name="download-outline" size={20} color={palette.white} />
            <Text style={styles.playText}>Get Kit's voice</Text>
          </TouchableOpacity>
        )}
        {err ? <Text style={styles.err}>{err}</Text> : null}
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Ionicons name="headset-outline" size={22} color={palette.ink} />
        <Text style={styles.title}>Listen to this lesson</Text>
        <TouchableOpacity
          onPress={faster}
          style={styles.speed}
          accessibilityRole="button"
          accessibilityLabel={`Speed ${speed} times. Change speed`}
        >
          <Text style={styles.speedText}>{speed}x</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.label}>Kit's voice</Text>
      <View style={styles.chips}>
        {VOICES.map(({ id: k, name }) => (
          <TouchableOpacity
            key={k}
            style={[styles.chip, who === k && styles.chipOn]}
            onPress={() => pick(k)}
            accessibilityRole="button"
            accessibilityState={who === k ? { selected: true } : {}}
            accessibilityLabel={name}
          >
            <Text style={[styles.chipText, who === k && styles.chipTextOn]}>{name}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>How should Kit explain it?</Text>
      <View style={styles.chips}>
        {PRESETS.map((w) => (
          <TouchableOpacity
            key={w}
            style={[styles.chip, style === w && styles.chipOn]}
            onPress={() => play(w)}
            accessibilityRole="button"
            accessibilityState={style === w ? { selected: true } : {}}
          >
            <Text style={[styles.chipText, style === w && styles.chipTextOn]}>{w}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity
        style={styles.play}
        onPress={sound === 'idle' ? () => play() : stop}
        disabled={busy}
        accessibilityRole="button"
        accessibilityState={{ busy: sound === 'loading' }}
        accessibilityLabel={
          sound === 'playing'
            ? 'Stop'
            : sound === 'loading'
              ? 'Getting ready. Tap to cancel'
              : `Play, ${style}`
        }
      >
        {busy || sound === 'loading' ? (
          <ActivityIndicator color={palette.white} />
        ) : (
          <Ionicons name={sound === 'playing' ? 'stop' : 'play'} size={20} color={palette.white} />
        )}
        {busy ? null : (
          <Text style={styles.playText}>
            {sound === 'playing' ? 'Stop' : sound === 'loading' ? 'Getting ready…' : 'Play'}
          </Text>
        )}
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.saveBtn}
        onPress={save}
        disabled={saving || busy}
        accessibilityRole="button"
        accessibilityLabel="Save this lesson as audio"
      >
        {saving ? (
          <ActivityIndicator color={palette.ink} />
        ) : (
          <Ionicons name="download-outline" size={20} color={palette.ink} />
        )}
        <Text style={styles.saveText}>
          {saving ? 'Making your audio…' : 'Save audio to listen offline'}
        </Text>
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
  about: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 21,
    color: palette.inkSoft,
    marginTop: space.sm,
  },
  bar: {
    height: 10,
    borderRadius: 5,
    backgroundColor: palette.grid,
    overflow: 'hidden',
    marginTop: space.md,
  },
  barFill: { height: 10, borderRadius: 5, backgroundColor: palette.primary },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    minHeight: 48,
    marginTop: space.sm,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: palette.ink,
  },
  saveText: { fontFamily: fonts.displayMedium, fontSize: 15, color: palette.ink },
  card: {
    backgroundColor: palette.bg,
    borderWidth: 2,
    borderColor: palette.ink,
    borderRadius: radius.lg,
    padding: space.lg,
    marginBottom: space.xl,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 18, color: palette.ink },
  speed: {
    minWidth: 52,
    minHeight: 36,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: palette.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speedText: { fontFamily: fonts.displayMedium, fontSize: 14, color: palette.ink },
  label: { fontFamily: fonts.hand, fontSize: 22, color: palette.redPen, marginTop: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingVertical: space.sm },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: palette.ink,
    justifyContent: 'center',
    backgroundColor: palette.bg,
  },
  chipOn: { backgroundColor: palette.primary, borderColor: palette.primaryDark },
  chipText: { fontFamily: fonts.ui, fontSize: 15, color: palette.ink },
  chipTextOn: { color: palette.white },
  hint: { fontFamily: fonts.hand, fontSize: 20, color: palette.primary, marginTop: 6 },
  play: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    borderRadius: radius.md,
    backgroundColor: palette.ink,
    marginTop: space.md,
  },
  playText: { fontFamily: fonts.display, fontSize: 17, color: palette.white },
  err: { fontFamily: fonts.body, fontSize: 14, color: palette.redPen, marginTop: 6 },
  retold: {
    marginTop: space.md,
    backgroundColor: palette.note,
    borderLeftWidth: 6,
    borderLeftColor: palette.noteEdge,
    borderRadius: 10,
    padding: space.md,
  },
  retoldLabel: { fontFamily: fonts.hand, fontSize: 22, color: palette.redPen, marginBottom: 4 },
  retoldText: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: palette.ink },
});
