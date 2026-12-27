import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Alert, Animated, Easing, Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { apiFetch } from '../lib/api';
import { palette, radius, space, shadow, subjectEmoji, unitColor, type, fonts } from '../lib/theme';
import { GradientButton, ProgressBar as UIProgressBar, Fox, PressScale, FadeIn } from './ui';
import { MASCOT } from './ui/Mascot';

// What Kit says. Tapping Kit shows the next line.
const CHEERS = [
  "You're on a roll. One more lesson keeps it going.",
  'Each stop makes the next one easier.',
  'Short lessons add up. You did one today already.',
  'Your handouts are turning into things you know.',
];

function daysUntil(iso) {
  return Math.floor((new Date(iso).getTime() - Date.now()) / 86400000);
}
function countdownLabel(iso) {
  const d = daysUntil(iso);
  if (d < 0) return 'past';
  if (d === 0) return 'today';
  if (d === 1) return 'tomorrow';
  return `in ${d} days`;
}

export default function LessonPath({ route, navigation }) {
  const { classroom } = route.params;
  const insets = useSafeAreaInsets();
  const [units, setUnits] = useState([]);
  const [schedule, setSchedule] = useState([]);
  const [progress, setProgress] = useState({});
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [building, setBuilding] = useState(false);
  const [openingId, setOpeningId] = useState(null);
  const [activeUnit, setActiveUnit] = useState(0);
  const [classrooms, setClassrooms] = useState([]);   // for the course switcher
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const offsetsRef = useRef({});      // unit index -> y position of its header

  useFocusEffect(useCallback(() => {
    navigation.setOptions({ title: `${classroom.name} · Path` });
    load();
  }, []));

  async function load() {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();

      // All the student's classrooms — powers the top course switcher.
      const { data: cls } = await supabase
        .from('classrooms').select('*').order('created_at', { ascending: true });
      setClassrooms(cls || []);

      const { data: lessons } = await supabase
        .from('lessons').select('*')
        .eq('classroom_id', classroom.id)
        .order('unit_order', { ascending: true })
        .order('lesson_order', { ascending: true });

      const { data: prog } = await supabase
        .from('lesson_progress').select('lesson_id,best_score,total')
        .eq('user_id', user?.id);
      const pmap = {};
      (prog || []).forEach((p) => { pmap[p.lesson_id] = p; });
      setProgress(pmap);

      // Gamification stats for the top bar — same source as Profile.
      const { data: prof } = await supabase
        .from('profiles')
        .select('xp,daily_xp,daily_xp_date,daily_goal,current_streak,longest_streak,last_active_date')
        .eq('id', user?.id).maybeSingle();
      const todayStr = new Date().toLocaleDateString('en-CA');
      const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
      const yStr = yesterday.toLocaleDateString('en-CA');
      const dailyGoal = prof?.daily_goal ?? 50;
      const dailyXp = prof?.daily_xp_date === todayStr ? (prof?.daily_xp ?? 0) : 0;
      const alive = prof?.last_active_date === todayStr || prof?.last_active_date === yStr;
      setStats({
        streak: alive ? (prof?.current_streak ?? 0) : 0,
        totalXp: prof?.xp ?? 0,
        dailyXp, dailyGoal,
      });

      // Group lessons into units by unit_order
      const byUnit = [];
      let curKey = null, cur = null;
      (lessons || []).forEach((l) => {
        if (l.unit_order !== curKey) {
          curKey = l.unit_order;
          cur = { unit_order: l.unit_order, document_id: l.document_id, topic_id: l.topic_id, lessons: [] };
          byUnit.push(cur);
        }
        cur.lessons.push(l);
      });

      // Every handout referenced by any lesson (a topic's chunks can span several)
      const docIds = [...new Set((lessons || []).map((l) => l.document_id).filter(Boolean))];
      const names = {};
      const docExamId = {};
      if (docIds.length) {
        const { data: docs } = await supabase
          .from('documents').select('id,file_name,exam_id').in('id', docIds);
        (docs || []).forEach((d) => {
          names[d.id] = (d.file_name || 'Handout').replace(/\.pdf$/i, '');
          docExamId[d.id] = d.exam_id || null;
        });
      }

      // Topic names + AI intros drive the chapter cards
      const topicIds = [...new Set(byUnit.map((u) => u.topic_id).filter(Boolean))];
      const topicMeta = {};
      if (topicIds.length) {
        const { data: tps } = await supabase
          .from('topics').select('id,name,intro,is_bridge').in('id', topicIds);
        (tps || []).forEach((t) => { topicMeta[t.id] = t; });
      }

      const { data: examRows } = await supabase
        .from('exams').select('id,name,exam_date').eq('classroom_id', classroom.id);
      const examById = {};
      (examRows || []).forEach((e) => { examById[e.id] = e; });

      let tnum = 0;
      byUnit.forEach((u, i) => {
        const first = u.lessons[0] || {};
        u.kind = first.kind === 'exam' ? 'exam' : (u.topic_id ? 'topic' : 'extra');
        const meta = topicMeta[u.topic_id];
        if (u.kind === 'exam') {
          u.title = first.title || 'Exam';
          u.kicker = 'Exam';
        } else if (u.kind === 'topic') {
          u.isBridge = !!(meta && meta.is_bridge);
          if (!u.isBridge) { tnum += 1; u.topicNumber = tnum; }
          u.title = (meta && meta.name) || (u.isBridge ? 'Foundation' : `Topic ${tnum}`);
          u.intro = meta && meta.intro;
          u.aiFilled = !u.isBridge && u.lessons.length > 0 && u.lessons.every((l) => l.is_bridge);
          u.kicker = u.isBridge ? '✨ AI foundation' : `Chapter ${tnum}${u.aiFilled ? ', built by AI ✨' : ''}`;
        } else {
          u.title = 'Additional material';
          u.kicker = 'Bonus';
        }
        u.color = unitColor(i);
        u.exam = examById[docExamId[u.document_id]] || null;
        u.handouts = [...new Set(u.lessons.map((l) => names[l.document_id]).filter(Boolean))];
      });

      // Pace, from the actual lesson nodes on the path (stays true across reloads)
      const lessonsByExam = {};
      byUnit.forEach((u) => {
        if (!u.exam) return;
        const c = u.lessons.filter((l) => l.kind === 'lesson').length;
        lessonsByExam[u.exam.id] = (lessonsByExam[u.exam.id] || 0) + c;
      });
      const sched = (examRows || [])
        .filter((e) => e.exam_date && lessonsByExam[e.id])
        .map((e) => {
          const du = daysUntil(e.exam_date);
          const studyDays = Math.max(1, du - 3);
          const totalLessons = lessonsByExam[e.id];
          const perDay = Math.ceil(totalLessons / studyDays);
          return {
            id: e.id, name: e.name, exam_date: e.exam_date, totalLessons, perDay,
            pace: perDay > 1 ? `≈${perDay} lessons/day to finish on time` : null,
          };
        })
        .sort((a, b) => new Date(a.exam_date) - new Date(b.exam_date));

      setUnits(byUnit);
      setSchedule(sched);
      setActiveUnit(0);
      offsetsRef.current = {};

      // Warm the next couple of stops in the background so they open instantly.
      // Non-fatal: if it fails, the stop just generates on-demand when tapped.
      if ((lessons || []).length) {
        apiFetch(`/prewarm-lessons?classroom_id=${classroom.id}&count=2`, { method: 'POST' })
          .catch((e) => console.warn('prewarm-lessons failed (non-fatal):', e?.message || e));
      }
    } catch (e) {
      Alert.alert('Could not load your path', e.message || String(e));
    } finally {
      setLoading(false);
    }
  }

  async function postBuild(rebuild) {
    setBuilding(true);
    try {
      const res = await apiFetch(
        `/build-path?classroom_id=${classroom.id}${rebuild ? '&rebuild=true' : ''}`,
        { method: 'POST' }
      );
      const text = await res.text();
      let data;
      try { data = JSON.parse(text); }
      catch { throw new Error(`Server error ${res.status}: ${text.slice(0, 140) || 'no response body'}`); }
      if (!res.ok) throw new Error(data.error || `Server error ${res.status}`);
      if (data.error) throw new Error(data.error);
      await load();
    } catch (e) {
      Alert.alert(
        rebuild ? 'Could not rebuild the path' : 'Could not build the path',
        e.message || 'Could not reach the server. Please try again.'
      );
    } finally {
      setBuilding(false);
    }
  }
  const buildPath = () => postBuild(false);
  const rebuildPath = () => postBuild(true);

  function confirmRebuild() {
    Alert.alert(
      'Rebuild path?',
      'This regenerates every chapter from your topics using the latest settings. It resets your lesson progress for THIS classroom (your XP and streak are not affected).',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Rebuild', style: 'destructive', onPress: rebuildPath },
      ]
    );
  }

  async function openLesson(lesson) {
    // Phase 4: AI-course teaching lessons open the read screen first (it then
    // launches the quiz). Review/quiz nodes and upload-based lessons are unchanged.
    if (classroom.origin === 'ai_course' && lesson.kind === 'lesson') {
      navigation.navigate('Lesson', {
        lesson: { id: lesson.id, topic_id: lesson.topic_id, title: lesson.title },
        classroom,
      });
      return;
    }
    setOpeningId(lesson.id);
    try {
      const res = await apiFetch(`/lesson-quiz?lesson_id=${lesson.id}`, { method: 'POST' });
      const text = await res.text();
      let data;
      try { data = JSON.parse(text); }
      catch { throw new Error(`Server error ${res.status}: ${text.slice(0, 140) || 'no response body'}`); }
      if (!res.ok) throw new Error(data.error || `Server error ${res.status}`);
      if (data.error) throw new Error(data.error);
      navigation.navigate('Quiz', {
        quiz: data,
        lesson: { id: lesson.id, topic_id: lesson.topic_id },
        classroomId: classroom.id,
      });
    } catch (e) {
      Alert.alert(
        'Could not start the lesson',
        e.message || 'Could not reach the server. Please try again.'
      );
    } finally {
      setOpeningId(null);
    }
  }

  // Unlock logic: walk every node in order. Completed ones are done; the FIRST
  // not-yet-completed node is "current"; everything after stays locked.
  const flat = units.flatMap((u) => u.lessons.filter((l) => l.kind !== 'checkpoint'));
  const firstOpen = flat.find((l) => !progress[l.id]);
  const currentId = firstOpen ? firstOpen.id : null;
  const allDone = flat.length > 0 && currentId === null;
  const doneCount = flat.filter((l) => progress[l.id]).length;

  function stateOf(lesson) {
    if (progress[lesson.id]) return 'done';
    if (lesson.id === currentId) return 'current';
    return 'locked';
  }

  function mascotLine() {
    if (allDone) return "You've finished every lesson in this course.";
    const soon = schedule.find((s) => daysUntil(s.exam_date) >= 0 && daysUntil(s.exam_date) <= 5);
    if (soon) return `${soon.name} is ${countdownLabel(soon.exam_date)}. Let's get you ready.`;
    if (doneCount === 0) return 'Tap Start on the first lesson. It takes about five minutes.';
    return CHEERS[doneCount % CHEERS.length];
  }

  // Which unit's header should the pinned banner mirror? (scroll-spy)
  function onScroll(e) {
    const y = e.nativeEvent.contentOffset.y;
    let best = 0, bestY = -1;
    for (const [i, oy] of Object.entries(offsetsRef.current)) {
      if (oy <= y + 12 && oy > bestY) { bestY = oy; best = Number(i); }
    }
    if (best !== activeUnit) setActiveUnit(best);
  }

  // ---------- Loading ----------
  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  // ---------- Empty ----------
  if (units.length === 0) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.center}>
          <Fox size={84} style={{ marginBottom: 16 }} />
          <Text style={styles.emptyTitle}>No learning path yet</Text>
          <Text style={styles.emptyText}>
            Build a path from your topics. Each topic becomes a chapter of short lessons,
            with a quiz after each and exam milestones along the way.
          </Text>
          <GradientButton
            title="Build my path"
            onPress={buildPath}
            loading={building}
            style={{ alignSelf: 'stretch' }}
          />
        </View>
      </SafeAreaView>
    );
  }

  // ---------- Path ----------
  const active = units[activeUnit] || units[0];

  return (
    <View style={styles.container}>
      {/* Sticky top stats bar (streak / XP / daily goal) */}
      <StatsBar stats={stats} insetTop={insets.top} nav={(s) => navigation.navigate(s)} />

      {/* Back affordance (header is hidden for a full-bleed top) */}
      <TouchableOpacity
        style={[styles.backBtn, { top: insets.top + 6 }]}
        onPress={() => navigation.goBack()}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        activeOpacity={0.7}
      >
        <Ionicons name="chevron-back" size={26} color={palette.primary} />
      </TouchableOpacity>

      {/* Course switcher — jump straight to another classroom's path */}
      <TouchableOpacity
        style={[styles.switchBtn, { top: insets.top + 6 }]}
        onPress={() => setSwitcherOpen(true)}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        activeOpacity={0.7}
      >
        <Ionicons name="swap-horizontal" size={22} color={palette.primary} />
      </TouchableOpacity>

      {/* Sticky unit banner — mirrors whichever chapter you're scrolled to */}
      <PinnedBanner unit={active} />

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 72 }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topStrip}>
          <BuddyLine line={mascotLine()} mood={allDone ? 'cheer' : 'idle'} />
          <View style={{ marginTop: 14 }}>
            <UIProgressBar progress={flat.length ? doneCount / flat.length : 0} grad="mint" height={8} />
            <Text style={styles.pbLabel}>
              {doneCount} of {flat.length} lessons done
            </Text>
          </View>
        </View>

        {schedule.length > 0 && (
          <View style={styles.scheduleWrap}>
            {schedule.map((s) => (
              <View key={s.id} style={[styles.scheduleCard, s.pace ? styles.scheduleCardWarn : styles.scheduleCardOk]}>
                <View style={styles.scheduleTop}>
                  <Ionicons name="calendar" size={20} color={s.pace ? palette.orange : palette.primary} />
                  <Text style={styles.scheduleName} numberOfLines={1}>{s.name}</Text>
                  <Text style={styles.scheduleCountdown}>{countdownLabel(s.exam_date)}</Text>
                </View>
                <Text style={[styles.schedulePace, s.pace ? styles.schedulePaceWarn : styles.schedulePaceOk]}>
                  {s.pace ? `⚡ ${s.pace}` : '✓ On track: about 1 lesson a day'}
                </Text>
              </View>
            ))}
          </View>
        )}

        {allDone && (
          <View style={styles.doneBanner}>
            <Ionicons name="trophy" size={22} color={palette.greenDark} />
            <Text style={styles.doneBannerText}>Every lesson is done. Review any stop to keep your streak going.</Text>
          </View>
        )}

        {units.map((unit, ui) => {
          if (unit.kind === 'exam') {
            const node = unit.lessons[0];
            return (
              <View
                key={unit.unit_order}
                onLayout={(e) => { offsetsRef.current[ui] = e.nativeEvent.layout.y; }}
              >
                <ExamTile
                  unit={unit}
                  node={node}
                  state={stateOf(node)}
                  busy={openingId === node.id}
                  onPress={() => {
                    if (stateOf(node) === 'locked') {
                      Alert.alert('Locked', 'Finish the topics this exam covers first.');
                      return;
                    }
                    openLesson(node);
                  }}
                />
              </View>
            );
          }
          const quizNodes = unit.lessons.filter((l) => l.kind !== 'checkpoint');
          const uDone = quizNodes.filter((l) => progress[l.id]).length;
          return (
            <View
              key={unit.unit_order}
              style={styles.section}
              onLayout={(e) => { offsetsRef.current[ui] = e.nativeEvent.layout.y; }}
            >
              <ChapterHeader unit={unit} done={uDone} total={quizNodes.length} />
              <View style={styles.trail}>
                {unit.lessons.map((lesson, li) => {
                  if (lesson.kind === 'checkpoint') {
                    return <CheckpointMarker key={lesson.id} title={lesson.title} color={unit.color} />;
                  }
                  return (
                    <JourneyStop
                      key={lesson.id}
                      offset={Math.round(Math.sin(li * 1.1) * 70)}
                      lesson={lesson}
                      state={stateOf(lesson)}
                      color={unit.color}
                      busy={openingId === lesson.id}
                      onPress={() => {
                        if (stateOf(lesson) === 'locked') {
                          Alert.alert('Locked', 'Finish the lesson before this one first.');
                          return;
                        }
                        openLesson(lesson);
                      }}
                    />
                  );
                })}
              </View>
            </View>
          );
        })}

        <TouchableOpacity
          style={[styles.refreshBtn, building && styles.dim]}
          onPress={buildPath} disabled={building} activeOpacity={0.8}
        >
          {building ? <ActivityIndicator color={palette.inkSoft} />
            : <><Ionicons name="add-circle-outline" size={18} color={palette.primary} />
                <Text style={styles.refreshText}>Add new topics to the path</Text></>}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.rebuildBtn, building && styles.dim]}
          onPress={confirmRebuild} disabled={building} activeOpacity={0.8}
        >
          <Ionicons name="refresh" size={16} color={palette.red} />
          <Text style={styles.rebuildText}>Rebuild path from scratch</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Classroom switcher sheet */}
      <Modal visible={switcherOpen} transparent animationType="fade" onRequestClose={() => setSwitcherOpen(false)}>
        <TouchableOpacity style={styles.switchBackdrop} activeOpacity={1} onPress={() => setSwitcherOpen(false)}>
          <View style={styles.switchSheet}>
            <Text style={styles.switchTitle}>Your classrooms</Text>
            <ScrollView>
              {classrooms.map((c) => {
                const isCurrent = c.id === classroom.id;
                return (
                  <TouchableOpacity
                    key={c.id}
                    style={styles.switchRow}
                    activeOpacity={0.7}
                    onPress={() => {
                      setSwitcherOpen(false);
                      if (!isCurrent) navigation.push('LessonPath', { classroom: c });
                    }}
                  >
                    <Text style={styles.switchEmoji}>{subjectEmoji(c.name)}</Text>
                    <Text style={styles.switchName} numberOfLines={1}>{c.name}</Text>
                    {isCurrent
                      ? <Ionicons name="checkmark-circle" size={20} color={palette.primary} />
                      : <Ionicons name="chevron-forward" size={18} color={palette.hint} />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

// ---------- Top stats bar ----------
function Stat({ icon, color, value, label, onPress }) {
  return (
    <PressScale style={styles.statPill} onPress={onPress} scaleTo={0.94} accessibilityLabel={`${value} ${label}`}>
      <Ionicons name={icon} size={17} color={color} />
      <Text style={styles.statValue}>{value}</Text>
    </PressScale>
  );
}
function StatsBar({ stats, insetTop, nav }) {
  const s = stats || {};
  return (
    <View style={[styles.statsBar, { paddingTop: insetTop + 8 }]}>
      <Stat icon="flame" color={palette.orange} value={s.streak ?? 0} label="day streak" onPress={() => nav('Streak')} />
      <Stat icon="star" color={palette.primary} value={s.totalXp ?? 0} label="XP in total" onPress={() => nav('Quests')} />
      <Stat icon="flag" color={palette.green} value={`${s.dailyXp ?? 0}/${s.dailyGoal ?? 0}`} label="XP today" onPress={() => nav('Quests')} />
    </View>
  );
}

// ---------- Pinned chapter bar (mirrors the scrolled-to unit) ----------
function PinnedBanner({ unit }) {
  if (!unit) return null;
  return (
    <View style={styles.pinned}>
      <View style={[styles.pinnedDot, { backgroundColor: unit.color.main }]} />
      <Text style={styles.pinnedTitle} numberOfLines={1}>{unit.title}</Text>
    </View>
  );
}

// ---------- Study buddy line (a friendly face that reacts to progress) ----------
function BuddyLine({ line, mood }) {
  const [extra, setExtra] = useState(null);   // a fresh line each time Kit is tapped
  const [n, setN] = useState(0);
  return (
    <View style={styles.buddyRow}>
      <Fox size={52} mood={mood} onPress={() => { setN((k) => k + 1); setExtra(CHEERS[(n + 1) % CHEERS.length]); }} />
      <FadeIn key={extra || 'base'} style={styles.buddyBubble}>
        <Text style={styles.buddyText}>{extra || line}</Text>
      </FadeIn>
    </View>
  );
}

// ---------- Chapter card (topic name, intro, handouts, progress) ----------
function ChapterHeader({ unit, done, total }) {
  const c = unit.color;
  return (
    <FadeIn style={styles.chapCard}>
      <View style={styles.chapTop}>
        <View style={[styles.chapBadge, { backgroundColor: c.main }]}>
          {unit.isBridge || unit.aiFilled || !unit.topicNumber
            ? <Ionicons name={unit.isBridge || unit.aiFilled ? 'bulb' : 'albums'} size={20} color={palette.white} />
            : <Text style={styles.chapBadgeText}>{unit.topicNumber}</Text>}
        </View>
        <Text style={[styles.chapTitle, { flex: 1 }]} numberOfLines={2}>{unit.title}</Text>
      </View>
      {unit.isBridge || unit.aiFilled
        ? <Text style={styles.chapIntro}>{unit.isBridge
            ? 'Built by AI to fill a gap your handouts skip. Upload material on this to replace it.'
            : 'On your syllabus but not in your handouts yet, so AI built it. Upload material on this to replace it.'}</Text>
        : (unit.intro ? <Text style={styles.chapIntro}>{unit.intro}</Text> : null)}
      {unit.handouts && unit.handouts.length ? (
        <View style={styles.chipRow}>
          {unit.handouts.slice(0, 4).map((h, i) => (
            <View key={i} style={[styles.chip, { backgroundColor: c.soft }]}>
              <Ionicons name="document-text" size={12} color={c.dark} />
              <Text style={[styles.chipText, { color: c.dark }]} numberOfLines={1}>{h}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.chapProgressRow}>
        <UIProgressBar progress={total ? done / total : 0} grad={[c.main]} height={6} style={{ flex: 1 }} />
        <Text style={styles.chapProgressText}>{done}/{total}</Text>
      </View>
    </FadeIn>
  );
}

// ---------- A single stop on the winding path ----------
function JourneyStop({ lesson, state, color, busy, onPress, offset = 0 }) {
  const isReview = lesson.kind === 'review';
  const done = state === 'done';
  const current = state === 'current';
  const locked = state === 'locked';
  const size = isReview ? 76 : 68;

  const iconName = locked ? 'lock-closed'
    : isReview ? 'trophy'
    : done ? 'checkmark'
    : current ? 'play' : 'star';

  return (
    <View style={[styles.stopRow, { transform: [{ translateX: offset }] }]}>
      {current && (
        <View style={styles.startPill}>
          <Text style={styles.startPillText}>{done ? 'Review' : 'Start'}</Text>
        </View>
      )}
      <View style={{ alignItems: 'center', justifyContent: 'center' }}>
        {current && <View pointerEvents="none" style={[styles.currentRing, { width: size + 14, height: size + 14, borderRadius: (size + 14) / 2, borderColor: color.soft }]} />}
        <PressScale onPress={onPress} disabled={busy} scaleTo={0.92}
          accessibilityLabel={`${isReview ? 'Topic quiz' : lesson.title}, ${locked ? 'locked' : done ? 'done' : 'start'}`}>
          <View style={[
            styles.stop, { width: size, height: size, borderRadius: size / 2 },
            locked ? styles.stopLocked : { backgroundColor: color.main },
          ]}>
            {busy ? <ActivityIndicator color={locked ? palette.lockedText : palette.white} />
              : <Ionicons name={iconName} size={isReview ? 32 : 28} color={locked ? palette.lockedText : palette.white} />}
          </View>
        </PressScale>
      </View>
      <Text style={[styles.stopLabel, locked && styles.stopLabelLocked]} numberOfLines={1}>
        {isReview ? 'Topic quiz' : lesson.title}
      </Text>
    </View>
  );
}

// ---------- A passive checkpoint signpost (legacy lesson-plan markers) ----------
function CheckpointMarker({ title, color }) {
  return (
    <View style={styles.checkpointRow}>
      <View style={[styles.checkpointPill, { backgroundColor: color.soft }]}>
        <Ionicons name="flag" size={15} color={color.dark} />
        <Text style={[styles.checkpointText, { color: color.dark }]} numberOfLines={2}>{title}</Text>
      </View>
    </View>
  );
}

// ---------- Exam milestone tile (gated, opens a broader exam quiz) ----------
function ExamTile({ unit, node, state, busy, onPress }) {
  const done = state === 'done';
  const locked = state === 'locked';
  const exam = unit.exam;
  return (
    <View style={styles.examWrap}>
      <PressScale onPress={onPress} disabled={busy} scaleTo={0.97} style={[styles.examTile, locked && styles.examTileLocked]}>
        <View style={[styles.examIcon, { backgroundColor: locked ? palette.lockedNode : palette.red }]}>
          {busy ? <ActivityIndicator color={palette.white} />
            : <Ionicons name={done ? 'ribbon' : (locked ? 'lock-closed' : 'school')} size={24} color={locked ? palette.lockedText : palette.white} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.examName, locked && { color: palette.inkSoft }]} numberOfLines={1}>{node.title}</Text>
          {exam && exam.exam_date ? <Text style={styles.examMeta}>{countdownLabel(exam.exam_date)}</Text> : null}
        </View>
        {!locked && !busy ? <Ionicons name="chevron-forward" size={18} color={palette.hint} /> : null}
      </PressScale>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bgSoft },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },

  emptyTitle: { ...type.h1, marginBottom: 10 },
  emptyText: { fontSize: 15, color: palette.inkSoft, textAlign: 'center', lineHeight: 22, marginBottom: 28 },
  dim: { opacity: 0.6 },

  // Top stats bar
  statsBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingHorizontal: 48, paddingBottom: 10, backgroundColor: palette.bgSoft },
  statPill: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    backgroundColor: palette.bg, borderRadius: radius.pill, paddingVertical: 8, paddingHorizontal: 10, ...shadow.card },
  statValue: { fontFamily: fonts.display, fontSize: 16, color: palette.ink },
  backBtn: { position: 'absolute', left: 4, zIndex: 20, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  switchBtn: { position: 'absolute', right: 4, zIndex: 20, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  switchBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', padding: 28 },
  switchSheet: { backgroundColor: palette.bg, borderRadius: radius.xl, paddingVertical: 8, maxHeight: '70%', ...shadow.lift },
  switchTitle: { fontSize: 13, fontWeight: '600', color: palette.inkSoft, paddingHorizontal: 18, paddingVertical: 12 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line },
  switchEmoji: { fontSize: 22 },
  switchName: { flex: 1, fontSize: 17, fontWeight: '500', color: palette.ink },

  // Pinned chapter bar
  pinned: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingVertical: 10,
    backgroundColor: 'rgba(245,245,247,0.96)', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  pinnedDot: { width: 8, height: 8, borderRadius: 4 },
  pinnedKicker: { fontSize: 13, fontWeight: '600', color: palette.inkSoft },
  pinnedTitle: { flex: 1, fontFamily: fonts.displayMedium, fontSize: 16, color: palette.ink },

  // Top strip: buddy + overall progress
  topStrip: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4 },
  buddyRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  buddyBubble: { flex: 1, backgroundColor: palette.bg, borderRadius: 18, borderBottomLeftRadius: 6,
    paddingVertical: 12, paddingHorizontal: 16, ...shadow.card },
  buddyText: { fontSize: 15, color: palette.ink, fontWeight: '500', lineHeight: 20 },
  pbLabel: { fontSize: 13, color: palette.inkSoft, fontWeight: '500', marginTop: 6, textAlign: 'right' },

  // Exam schedule
  scheduleWrap: { paddingHorizontal: 20, paddingTop: 14, gap: 10 },
  scheduleCard: { borderRadius: radius.lg, padding: 16, backgroundColor: palette.bg, ...shadow.card },
  scheduleCardOk: {},
  scheduleCardWarn: { backgroundColor: palette.orangeSoft },
  scheduleTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  scheduleName: { flex: 1, fontSize: 16, fontWeight: '700', color: palette.ink, letterSpacing: -0.2 },
  scheduleCountdown: { fontSize: 13, fontWeight: '600', color: palette.inkSoft },
  schedulePace: { fontSize: 14, fontWeight: '500', marginTop: 6 },
  schedulePaceOk: { color: palette.greenDark },
  schedulePaceWarn: { color: palette.orangeDark },

  doneBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: palette.greenSoft,
    paddingVertical: 14, paddingHorizontal: 20, marginTop: 12, marginHorizontal: 20, borderRadius: radius.lg },
  doneBannerEmoji: { fontSize: 26 },
  doneBannerText: { flex: 1, color: palette.greenDark, fontSize: 14, fontWeight: '600' },

  // Chapter
  section: { marginTop: 26 },
  chapCard: { marginHorizontal: 20, borderRadius: radius.lg, padding: 18, backgroundColor: palette.bg, ...shadow.card },
  chapTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chapBadge: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chapBadgeText: { color: palette.white, fontFamily: fonts.display, fontSize: 20 },
  chapKicker: { fontSize: 13, fontWeight: '600' },
  chapTitle: { fontFamily: fonts.display, fontSize: 22, color: palette.ink },
  chapIntro: { fontSize: 15, color: palette.inkSoft, lineHeight: 21, marginTop: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.pill, paddingVertical: 4, paddingHorizontal: 10, maxWidth: 220 },
  chipText: { fontSize: 12, fontWeight: '600' },
  chapProgressRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  chapProgressText: { fontSize: 13, fontWeight: '600', color: palette.inkSoft },

  // The winding path
  trail: { paddingVertical: 14 },
  stopRow: { alignItems: 'center', marginVertical: 12 },
  currentRing: { position: 'absolute', borderWidth: 5 },
  stop: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', ...shadow.lift },
  stopLocked: { backgroundColor: palette.lockedNode, shadowOpacity: 0, elevation: 0 },
  stopLabel: { fontSize: 13, fontWeight: '500', color: palette.ink, marginTop: 8, maxWidth: 160, textAlign: 'center' },
  stopLabelLocked: { color: palette.lockedText },

  startPill: { backgroundColor: palette.ink, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 5, marginBottom: 14 },
  startPillText: { color: palette.white, fontWeight: '600', fontSize: 13 },

  checkpointRow: { alignItems: 'center', marginVertical: 6, paddingHorizontal: 24 },
  checkpointPill: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 20, paddingVertical: 7, paddingHorizontal: 14, maxWidth: 280 },
  checkpointText: { fontSize: 13, fontWeight: '600', flexShrink: 1 },

  // Exam tile
  examWrap: { marginTop: 18, marginBottom: 4, paddingHorizontal: 20 },
  examTile: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: radius.lg, padding: 16,
    backgroundColor: palette.bg, ...shadow.card },
  examTileLocked: { backgroundColor: palette.lineSoft, shadowOpacity: 0, elevation: 0 },
  examIcon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  examKicker: { fontSize: 13, fontWeight: '600', color: palette.red },
  examName: { fontFamily: fonts.display, fontSize: 19, color: palette.ink },
  examMeta: { fontSize: 13, fontWeight: '500', color: palette.inkSoft, marginTop: 2 },

  refreshBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 32,
    marginHorizontal: 40, paddingVertical: 12 },
  refreshText: { color: palette.primary, fontSize: 15, fontWeight: '600' },
  rebuildBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 4,
    marginHorizontal: 40, paddingVertical: 12 },
  rebuildText: { color: palette.red, fontSize: 15, fontWeight: '500' },
});
