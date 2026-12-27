import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiFetch } from '../lib/api';
import { hasCards } from '../lib/guided';
import { fonts, palette, radius, space, type } from '../lib/theme';
import GuidedLesson from './GuidedLesson';
import ListenPanel from './ListenPanel';
import { Card, Fox, GradientButton, RichText, ScreenHeader } from './ui';
import { Text } from './ui/AppText';

const WAY_KEY = 'lesson.way';
const WAYS = [
  {
    id: 'guided',
    icon: 'footsteps-outline',
    title: 'Guided',
    about: 'Kit explains one idea at a time, and you try each one together.',
  },
  {
    id: 'transcript',
    icon: 'headset-outline',
    title: 'Transcript',
    about: "Read or listen to the whole lesson in Kit's voice, then do the exercises.",
  },
];

// Opens a lesson: the student picks a way (kept for next time), then either goes through
// it card by card or reads it first. A lesson that has no cards yet (they could not be
// made just now) is shown as text and followed by a quiz.
export default function LessonScreen({ route, navigation }) {
  const { lesson, classroom } = route.params; // lesson: {id, topic_id, title}; classroom: {id, name}
  const [loading, setLoading] = useState(true);
  const [content, setContent] = useState(null); // { explanation, key_points }
  const [err, setErr] = useState(null);
  const [starting, setStarting] = useState(false);
  const [way, setWay] = useState('guided');
  const [stage, setStage] = useState('start'); // 'start' | 'read' | 'steps'
  const cards = hasCards(content);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await apiFetch(`/lesson-content?lesson_id=${lesson.id}&cards=true`, {
        method: 'POST',
        timeout: 90000, // making the cards for the first time takes a while
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || `Server error ${res.status}`);
      setContent(data.content || null);
    } catch (e) {
      setErr(e.message || 'Could not load this lesson.');
    } finally {
      setLoading(false);
    }
  }, [lesson.id]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    AsyncStorage.getItem(WAY_KEY)
      .then((w) => w === 'transcript' && setWay(w))
      .catch(() => {});
  }, []);

  function pickWay(w) {
    setWay(w);
    AsyncStorage.setItem(WAY_KEY, w).catch(() => {});
  }

  // Pretty host label for a source URL (e.g. "ocw.mit.edu").
  function hostOf(url) {
    try {
      return (url || '')
        .replace(/^https?:\/\//, '')
        .replace(/^www\./, '')
        .split('/')[0];
    } catch {
      return url;
    }
  }
  function openSource(url) {
    if (url) Linking.openURL(url).catch(() => {});
  }

  // Generate (or fetch cached) the quiz for this lesson, then hand off to Quiz.
  async function startQuiz() {
    if (starting) return;
    setStarting(true);
    try {
      const res = await apiFetch(`/lesson-quiz?lesson_id=${lesson.id}`, {
        method: 'POST',
        timeout: 90000,
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || `Server error ${res.status}`);
      navigation.navigate('Quiz', {
        quiz: data,
        lesson: { id: lesson.id, topic_id: lesson.topic_id },
        classroomId: classroom?.id,
      });
    } catch (e) {
      Alert.alert('Could not start the quiz', e.message || 'Please try again in a moment.');
    } finally {
      setStarting(false);
    }
  }

  if (cards && stage === 'steps') {
    return (
      <GuidedLesson
        content={content}
        way={way}
        lesson={lesson}
        classroomId={classroom?.id}
        onClose={() => navigation.goBack()}
      />
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScreenHeader
        title={classroom?.name || 'Lesson'}
        onBack={() => navigation.goBack()}
        safeTop={false}
      />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={palette.primary} />
          <Text style={styles.loadingText}>Preparing your lesson…</Text>
        </View>
      ) : err ? (
        <View style={styles.center}>
          <Fox size={90} mood="sad" sticker />
          <Text style={styles.errText}>{err}</Text>
          <GradientButton
            title="Try again"
            onPress={load}
            style={{ marginTop: space.lg, minWidth: 160 }}
          />
          <Text style={styles.skip} onPress={startQuiz}>
            Skip to the quiz
          </Text>
        </View>
      ) : cards && stage === 'start' ? (
        <>
          <ScrollView contentContainerStyle={{ padding: space.xl }}>
            <Text style={styles.lessonTitle}>{lesson.title}</Text>
            <Text style={styles.kpHeader}>In this lesson</Text>
            {content.cards.map((c, i) => (
              <View key={`${i}-${c.title}`} style={styles.idea}>
                <Text style={styles.ideaNumber}>{i + 1}</Text>
                <Text style={styles.ideaText}>{c.title}</Text>
              </View>
            ))}
            <Text style={[styles.kpHeader, { marginTop: space.xl }]}>
              How do you want to learn?
            </Text>
            <View accessibilityRole="radiogroup">
              {WAYS.map((w) => (
                <TouchableOpacity
                  key={w.id}
                  style={[styles.way, way === w.id && styles.wayOn]}
                  onPress={() => pickWay(w.id)}
                  activeOpacity={0.8}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: way === w.id }}
                >
                  <Ionicons
                    name={w.icon}
                    size={26}
                    color={way === w.id ? palette.primary : palette.inkSoft}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.wayTitle}>{w.title}</Text>
                    <Text style={styles.wayAbout}>{w.about}</Text>
                  </View>
                  <Ionicons
                    name={way === w.id ? 'radio-button-on' : 'radio-button-off'}
                    size={22}
                    color={way === w.id ? palette.primary : palette.hint}
                  />
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
          <View style={styles.footer}>
            <GradientButton
              title="Start lesson"
              onPress={() => setStage(way === 'guided' ? 'steps' : 'read')}
            />
          </View>
        </>
      ) : (
        <>
          <ScrollView contentContainerStyle={{ padding: space.xl, paddingBottom: space.xl }}>
            <Text style={styles.lessonTitle}>{lesson.title}</Text>
            <ListenPanel
              lesson={lesson}
              plainText={`${lesson.title}. ${content?.explanation || ''} Key points. ${(content?.key_points || []).join(' ')}`}
            />
            {cards ? (
              content.cards.map((c, i) => (
                <View key={`${i}-${c.title}`} style={styles.part}>
                  <Text style={styles.partTitle}>{c.title}</Text>
                  <RichText text={c.teach} style={styles.explanation} />
                  {c.example ? (
                    <Text style={styles.example}>
                      {c.example.by_kit ? "Kit's example: " : 'Example: '}
                      {c.example.text}
                    </Text>
                  ) : null}
                </View>
              ))
            ) : (
              <RichText text={content?.explanation || ''} style={styles.explanation} />
            )}

            {content?.key_points?.length ? (
              <Card style={{ marginTop: space.xl }}>
                <Text style={styles.kpHeader}>Key points</Text>
                {content.key_points.map((k, i) => (
                  <View key={i} style={[styles.kpRow, i > 0 && styles.kpDivider]}>
                    <View style={styles.kpDot}>
                      <Text style={styles.kpDotText}>{i + 1}</Text>
                    </View>
                    <Text style={styles.kpText}>{k}</Text>
                  </View>
                ))}
              </Card>
            ) : null}

            {content?.sources?.length ? (
              <Card style={{ marginTop: space.lg }}>
                <View style={styles.srcHeaderRow}>
                  <Ionicons name="library-outline" size={16} color={palette.inkSoft} />
                  <Text style={styles.srcHeader}>Sources</Text>
                </View>
                <Text style={styles.srcSub}>Based on reputable educational sources</Text>
                {content.sources.map((s, i) => (
                  <TouchableOpacity
                    key={i}
                    style={[styles.srcRow, i > 0 && styles.kpDivider]}
                    onPress={() => openSource(s.url)}
                    activeOpacity={0.6}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.srcTitle} numberOfLines={2}>
                        {s.title || hostOf(s.url)}
                      </Text>
                      <Text style={styles.srcHost} numberOfLines={1}>
                        {hostOf(s.url)}
                      </Text>
                    </View>
                    <Ionicons name="open-outline" size={16} color={palette.primary} />
                  </TouchableOpacity>
                ))}
              </Card>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <GradientButton
              title={cards ? 'Go to the exercises' : 'Start quiz'}
              loading={starting}
              onPress={cards ? () => setStage('steps') : startQuiz}
              icon={<Ionicons name="arrow-forward" size={18} color={palette.white} />}
            />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bgSoft },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  headerTitle: { ...type.h3, flex: 1, textAlign: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xxl },
  loadingText: { ...type.caption, marginTop: space.md },
  emoji: { fontSize: 44, marginBottom: space.md },
  errText: { ...type.body, color: palette.inkSoft, textAlign: 'center' },
  skip: { ...type.label, color: palette.primary, marginTop: space.xl },
  lessonTitle: { ...type.h1, marginBottom: space.md },
  idea: { flexDirection: 'row', alignItems: 'baseline', gap: space.md, paddingVertical: 5 },
  ideaNumber: { fontFamily: fonts.hand, fontSize: 24, minWidth: 20, color: palette.primary },
  ideaText: { ...type.body, flex: 1 },
  way: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    marginTop: space.sm,
    borderWidth: 2,
    borderColor: palette.line,
    borderRadius: radius.lg,
    backgroundColor: palette.bg,
  },
  wayOn: { borderColor: palette.primary, backgroundColor: palette.primarySoft },
  wayTitle: { ...type.h3 },
  wayAbout: { ...type.label, marginTop: 2, lineHeight: 20 },
  part: { marginTop: space.xl },
  partTitle: { ...type.h2, marginBottom: space.sm },
  example: {
    ...type.body,
    lineHeight: 25,
    marginTop: space.md,
    padding: space.md,
    backgroundColor: palette.note,
    borderLeftWidth: 4,
    borderLeftColor: palette.noteEdge,
  },
  explanation: { ...type.body, lineHeight: 26, color: palette.ink },
  kpHeader: { ...type.label, marginBottom: space.sm },
  kpRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: space.md },
  kpDivider: { borderTopWidth: 1, borderTopColor: palette.lineSoft },
  kpDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: palette.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: space.md,
    marginTop: 1,
  },
  kpDotText: { color: palette.primaryDark, fontWeight: '800', fontSize: 13 },
  kpText: { ...type.body, flex: 1, lineHeight: 22 },
  srcHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  srcHeader: { ...type.label },
  srcSub: { ...type.caption, color: palette.inkSoft, marginTop: 2, marginBottom: space.xs },
  srcRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, gap: space.sm },
  srcTitle: { ...type.body, fontWeight: '600', color: palette.ink },
  srcHost: { ...type.caption, color: palette.primary, marginTop: 2 },
  footer: {
    padding: space.xl,
    borderTopWidth: 1,
    borderTopColor: palette.line,
    backgroundColor: palette.bg,
  },
});
