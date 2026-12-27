// Pick what to practice: any handouts and any run of lessons, finished or not.
// Used for practice quizzes, new flashcards and match-up. On Start it asks the
// backend for the set and hands the result to onReady.

import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiFetch } from '../lib/api';
import { supabase } from '../lib/supabase';
import { fonts, palette, radius, space } from '../lib/theme';
import { GradientButton } from './ui';
import { Text } from './ui/AppText';

const KINDS = {
  quiz: {
    title: 'Make a practice quiz',
    what: 'questions',
    counts: [5, 10, 15],
    start: 'Make quiz',
  },
  cards: { title: 'Make flashcards', what: 'cards', counts: [8, 12, 20], start: 'Make cards' },
  match: { title: 'Play match-up', what: 'pairs', counts: [6, 8, 12], start: 'Start match-up' },
};
const clean = (n) => (n || 'Handout').replace(/\.(pdf|jpe?g|png|webp)$/i, '');

export default function PracticeSheet({ visible, kind = 'quiz', classroom, onClose, onReady }) {
  const k = KINDS[kind];
  const [docs, setDocs] = useState([]);
  const [lessons, setLessons] = useState([]);
  const [picked, setPicked] = useState({}); // handout id -> true
  const [range, setRange] = useState([]); // [startIndex, endIndex] into lessons
  const [count, setCount] = useState(k.counts[1]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  useEffect(() => {
    if (!visible || !classroom) return;
    setPicked({});
    setRange([]);
    setErr(null);
    setCount(k.counts[1]);
    (async () => {
      const [{ data: d }, { data: l }] = await Promise.all([
        supabase
          .from('documents')
          .select('id,file_name,source')
          .eq('classroom_id', classroom.id)
          .eq('status', 'ready')
          .order('created_at'),
        supabase
          .from('lessons')
          .select('id,title,kind')
          .eq('classroom_id', classroom.id)
          .order('unit_order', { ascending: true })
          .order('lesson_order', { ascending: true }),
      ]);
      setDocs(d || []);
      setLessons((l || []).filter((x) => x.kind === 'lesson'));
    })();
  }, [visible, kind]);

  // Tap the first lesson, then the last; tapping again starts over.
  function tapLesson(i) {
    if (range.length !== 1) return setRange([i]);
    setRange([Math.min(range[0], i), Math.max(range[0], i)]);
  }
  const inRange = (i) =>
    range.length === 1 ? i === range[0] : range.length === 2 && i >= range[0] && i <= range[1];
  const chosenLessons = lessons.filter((_, i) => inRange(i));

  async function start() {
    setBusy(true);
    setErr(null);
    try {
      const params = new URLSearchParams({ classroom_id: classroom.id });
      const ids = Object.keys(picked).filter((x) => picked[x]);
      if (ids.length) params.append('document_ids', ids.join(','));
      if (chosenLessons.length)
        params.append('lesson_ids', chosenLessons.map((l) => l.id).join(','));
      let path;
      if (kind === 'quiz') {
        params.append('num_questions', String(count));
        path = '/generate-quiz';
      } else {
        params.append('count', String(count));
        path = '/generate-flashcards';
      }
      const res = await apiFetch(`${path}?${params}`, { method: 'POST', timeout: 90000 });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error)
        throw new Error(data.error || 'Kit could not make that set. Try again.');
      onReady?.(data);
    } catch (e) {
      setErr(e.name === 'AbortError' ? 'That took too long. Try fewer lessons.' : e.message);
    } finally {
      setBusy(false);
    }
  }

  const summary = chosenLessons.length
    ? `${chosenLessons.length} lesson${chosenLessons.length === 1 ? '' : 's'}${Object.values(picked).some(Boolean) ? ' plus the picked handouts' : ''}`
    : Object.values(picked).some(Boolean)
      ? 'The picked handouts'
      : 'Everything in this subject';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.wrap}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.title}>{k.title}</Text>
          <Text style={styles.sub}>
            You don't need to finish a lesson first. Pick what to cover.
          </Text>

          <ScrollView
            style={{ maxHeight: 420 }}
            contentContainerStyle={{ paddingBottom: space.md }}
          >
            <Text style={styles.label}>Lessons</Text>
            <Text style={styles.hint}>
              {range.length === 1
                ? 'Now tap the last lesson to cover.'
                : 'Tap the first lesson, then the last.'}
            </Text>
            {lessons.length === 0 ? (
              <Text style={styles.none}>No lessons yet. Pick handouts below.</Text>
            ) : null}
            {lessons.map((l, i) => {
              const on = inRange(i);
              return (
                <TouchableOpacity
                  key={l.id}
                  style={[styles.row, on && styles.rowOn]}
                  onPress={() => tapLesson(i)}
                  accessibilityRole="button"
                  accessibilityState={on ? { selected: true } : {}}
                  accessibilityLabel={`Lesson ${i + 1}, ${l.title}`}
                >
                  <Text style={[styles.num, on && styles.numOn]}>{i + 1}</Text>
                  <Text style={[styles.rowText, on && styles.rowTextOn]} numberOfLines={3}>
                    {l.title}
                  </Text>
                </TouchableOpacity>
              );
            })}

            <Text style={[styles.label, { marginTop: space.lg }]}>Handouts and notes</Text>
            <View style={styles.chips}>
              {docs.map((d) => {
                const on = !!picked[d.id];
                return (
                  <TouchableOpacity
                    key={d.id}
                    style={[styles.chip, on && styles.chipOn]}
                    onPress={() => setPicked((p) => ({ ...p, [d.id]: !p[d.id] }))}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                  >
                    {d.source === 'capture' ? (
                      <Ionicons
                        name="camera-outline"
                        size={16}
                        color={on ? palette.white : palette.ink}
                      />
                    ) : null}
                    <Text style={[styles.chipText, on && styles.chipTextOn]} numberOfLines={2}>
                      {clean(d.file_name)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              {docs.length === 0 ? <Text style={styles.none}>No handouts yet.</Text> : null}
            </View>

            <Text style={[styles.label, { marginTop: space.lg }]}>How many {k.what}</Text>
            <View style={styles.chips}>
              {k.counts.map((n) => (
                <TouchableOpacity
                  key={n}
                  style={[styles.chip, count === n && styles.chipOn]}
                  onPress={() => setCount(n)}
                  accessibilityRole="button"
                  accessibilityState={count === n ? { selected: true } : {}}
                >
                  <Text style={[styles.chipText, count === n && styles.chipTextOn]}>{n}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>

          <Text style={styles.summary}>Covers: {summary}</Text>
          {err ? <Text style={styles.err}>{err}</Text> : null}
          {busy ? (
            <View style={styles.busy}>
              <ActivityIndicator color={palette.primary} />
              <Text style={styles.busyText}>Kit is writing your {k.what}…</Text>
            </View>
          ) : (
            <GradientButton title={k.start} onPress={start} style={{ marginTop: space.sm }} />
          )}
          <TouchableOpacity onPress={onClose} disabled={busy} style={styles.cancel}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(29,36,51,0.35)' },
  sheet: {
    backgroundColor: palette.bg,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 2,
    borderColor: palette.ink,
    padding: space.xl,
    paddingBottom: space.xxl,
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: palette.rule,
    marginBottom: space.md,
  },
  title: { fontFamily: fonts.display, fontSize: 22, color: palette.ink },
  sub: {
    fontFamily: fonts.ui,
    fontSize: 15,
    color: palette.inkSoft,
    marginTop: 4,
    marginBottom: space.md,
  },
  label: { fontFamily: fonts.hand, fontSize: 22, color: palette.redPen },
  hint: { fontFamily: fonts.ui, fontSize: 14, color: palette.inkSoft, marginBottom: space.sm },
  none: { fontFamily: fonts.ui, fontSize: 14, color: palette.hint, paddingVertical: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 48,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  rowOn: { backgroundColor: palette.primarySoft, borderColor: palette.primary },
  num: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: palette.ink,
    textAlign: 'center',
    lineHeight: 24,
    fontFamily: fonts.displayMedium,
    fontSize: 13,
    color: palette.ink,
    fontVariant: ['tabular-nums'],
  },
  numOn: { backgroundColor: palette.primary, borderColor: palette.primary, color: palette.white },
  rowText: { flex: 1, fontFamily: fonts.ui, fontSize: 15, color: palette.ink },
  rowTextOn: { fontFamily: fonts.displayMedium },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingTop: space.xs },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    maxWidth: '100%',
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: palette.ink,
    backgroundColor: palette.bg,
  },
  chipOn: { backgroundColor: palette.primary, borderColor: palette.primaryDark },
  chipText: { flexShrink: 1, fontFamily: fonts.ui, fontSize: 15, color: palette.ink },
  chipTextOn: { color: palette.white },
  summary: { fontFamily: fonts.ui, fontSize: 14, color: palette.inkSoft, marginTop: space.sm },
  err: { fontFamily: fonts.ui, fontSize: 14, color: palette.red, marginTop: 6 },
  busy: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    minHeight: 56,
    marginTop: space.sm,
  },
  busyText: { fontFamily: fonts.hand, fontSize: 22, color: palette.primary },
  cancel: { alignItems: 'center', minHeight: 44, justifyContent: 'center', marginTop: space.sm },
  cancelText: { fontFamily: fonts.displayMedium, fontSize: 15, color: palette.inkSoft },
});
