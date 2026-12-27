import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Alert, Animated, Easing, Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../lib/supabase';
import { apiFetch } from '../lib/api';
import { palette, radius, space, shadow, subjectEmoji, unitColor } from '../lib/theme';
import { GradientButton, ProgressBar as UIProgressBar } from './ui';
import { MASCOT } from './ui/Mascot';

const CHEERS = [
  "You're on a roll — keep going!",
  'Nice momentum! Each stop makes it clearer.',
  'One step at a time. You’ve got this!',
  'Your knowledge is growing 🌱',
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
    if (allDone) return "You've finished the whole course. Incredible! 🎉";
    const soon = schedule.find((s) => daysUntil(s.exam_date) >= 0 && daysUntil(s.exam_date) <= 5);
    if (soon) return `${soon.name} is ${countdownLabel(soon.exam_date)} — let's get you ready!`;
    if (doneCount === 0) return 'Ready to dive in? Tap START to begin your first lesson!';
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
          <Text style={styles.emptyEmoji}>🗺️</Text>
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
        <Ionicons name="chevron-back" size={26} color={palette.inkSoft} />
      </TouchableOpacity>

      {/* Course switcher — jump straight to another classroom's path */}
      <TouchableOpacity
        style={[styles.switchBtn, { top: insets.top + 6 }]}
        onPress={() => setSwitcherOpen(true)}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        activeOpacity={0.7}
      >
        <Ionicons name="swap-horizontal" size={24} color={palette.primary} />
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
          <BuddyLine line={mascotLine()} />
          <View style={{ marginTop: 14 }}>
            <UIProgressBar progress={flat.length ? doneCount / flat.length : 0} grad="mint" height={14} />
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
                  <Ionicons name="calendar" size={20} color={s.pace ? palette.orange : palette.blue} />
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
            <Text style={styles.doneBannerEmoji}>🎉</Text>
            <Text style={styles.doneBannerText}>You've finished every lesson — review any stop to keep your streak alive!</Text>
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
            : <><Ionicons name="add-circle-outline" size={18} color={palette.inkSoft} />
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
function Stat({ icon, color, value, onPress }) {
  return (
    <TouchableOpacity style={styles.statPill} activeOpacity={0.7} onPress={onPress}>
      <Ionicons name={icon} size={18} color={color} />
      <Text style={[styles.statValue, { color }]}>{value}</Text>
    </TouchableOpacity>
  );
}
function StatsBar({ stats, insetTop, nav }) {
  const s = stats || {};
  return (
    <View style={[styles.statsBar, { paddingTop: insetTop + 8 }]}>
      <Stat icon="flame" color={palette.orange} value={s.streak ?? 0} onPress={() => nav('Streak')} />
      <Stat icon="flash" color={palette.goldDark} value={s.totalXp ?? 0} onPress={() => nav('Quests')} />
      <Stat icon="ribbon" color={palette.green} value={`${s.dailyXp ?? 0}/${s.dailyGoal ?? 0}`} onPress={() => nav('Quests')} />
    </View>
  );
}

// ---------- Pinned chapter banner (mirrors the scrolled-to unit) ----------
function PinnedBanner({ unit }) {
  if (!unit) return null;
  return (
    <LinearGradient colors={unit.color.grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.pinned}>
      <View style={{ flex: 1 }}>
        <Text style={styles.pinnedKicker} numberOfLines={1}>{unit.kicker}</Text>
        <Text style={styles.pinnedTitle} numberOfLines={1}>{unit.title}</Text>
      </View>
      <View style={styles.guidebook}>
        <Ionicons name="reader" size={22} color={palette.white} />
      </View>
    </LinearGradient>
  );
}

// ---------- Study buddy line (a friendly face that reacts to progress) ----------
function BuddyLine({ line }) {
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: -5, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(bob, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <View style={styles.buddyRow}>
      <Animated.Text style={[styles.buddyFace, { transform: [{ translateY: bob }] }]}>{MASCOT}</Animated.Text>
      <View style={styles.buddyBubble}>
        <Text style={styles.buddyText}>{line}</Text>
        <View style={styles.buddyTail} />
      </View>
    </View>
  );
}

// ---------- Chapter header card (topic name + AI intro + handouts + progress) ----------
function ChapterHeader({ unit, done, total }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <LinearGradient colors={unit.color.grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.chapCard}>
      <View style={styles.chapTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.chapKicker}>{unit.kicker}</Text>
          <Text style={styles.chapTitle} numberOfLines={2}>{unit.title}</Text>
        </View>
        <View style={styles.guidebook}>
          <Ionicons name="reader" size={22} color={palette.white} />
        </View>
      </View>
      {unit.isBridge || unit.aiFilled
        ? <Text style={styles.chapIntro}>{unit.isBridge
            ? 'Built by AI to fill a gap your handouts skip — upload material on this to replace it.'
            : 'On your syllabus but not in your handouts yet, so AI built it. Upload material on this to replace it.'}</Text>
        : (unit.intro ? <Text style={styles.chapIntro}>{unit.intro}</Text> : null)}
      {unit.handouts && unit.handouts.length ? (
        <View style={styles.chipRow}>
          {unit.handouts.slice(0, 4).map((h, i) => (
            <View key={i} style={styles.chip}>
              <Text style={styles.chipText} numberOfLines={1}>📄 {h}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.chapPbTrack}>
        <View style={[styles.chapPbFill, { width: `${pct}%` }]} />
      </View>
    </LinearGradient>
  );
}

// ---------- A single stop on the vertical journey ----------
function JourneyStop({ lesson, state, color, busy, onPress, offset = 0 }) {
  const isReview = lesson.kind === 'review';
  const done = state === 'done';
  const current = state === 'current';
  const locked = state === 'locked';

  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!current) return;
    const p = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1.06, duration: 750, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: 750, useNativeDriver: true }),
    ]));
    p.start();
    return () => p.stop();
  }, [current]);

  const iconName = locked ? 'lock-closed'
    : isReview ? 'trophy'
    : done ? 'checkmark'
    : current ? 'play' : 'star';

  return (
    <View style={[styles.stopRow, { transform: [{ translateX: offset }] }]}>
      {current && (
        <View style={styles.startPill}>
          <Text style={styles.startPillText}>{done ? 'Review' : 'Start'}</Text>
          <View style={styles.startTail} />
        </View>
      )}
      <Animated.View style={{ transform: [{ scale: current ? pulse : 1 }] }}>
        <TouchableOpacity activeOpacity={locked ? 1 : 0.85} onPress={onPress} disabled={busy}>
          {locked ? (
            <View style={[styles.stop, styles.stopLocked]}>
              {busy ? <ActivityIndicator color={palette.lockedText} />
                : <Ionicons name={iconName} size={30} color={palette.lockedText} />}
            </View>
          ) : (
            <View style={[styles.stop, { backgroundColor: done ? color.soft : color.main }, current && styles.stopCurrent]}>
              {busy ? <ActivityIndicator color={done ? palette.ink : palette.white} />
                : <Ionicons name={iconName} size={30} color={done ? palette.red : palette.white} />}
            </View>
          )}
        </TouchableOpacity>
      </Animated.View>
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
  const body = (
    <>
      <View style={styles.examIcon}>
        {busy ? <ActivityIndicator color={locked ? palette.lockedText : palette.white} />
          : <Ionicons name={done ? 'ribbon' : (locked ? 'lock-closed' : 'school')} size={26} color={locked ? palette.lockedText : palette.white} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.examKicker, locked && { color: palette.lockedText }]}>Exam</Text>
        <Text style={[styles.examName, locked && { color: palette.lockedText }]} numberOfLines={1}>{node.title}</Text>
        {exam && exam.exam_date ? (
          <Text style={[styles.examMeta, locked && { color: palette.lockedText }]}>{countdownLabel(exam.exam_date)}</Text>
        ) : null}
      </View>
      {!locked && !busy ? <Ionicons name="chevron-forward" size={22} color={palette.white} /> : null}
    </>
  );
  return (
    <View style={styles.examWrap}>
      <View style={styles.examDivider} />
      <TouchableOpacity activeOpacity={locked ? 1 : 0.85} onPress={onPress} disabled={busy} style={{ alignSelf: 'stretch' }}>
        {locked ? (
          <View style={[styles.examTile, styles.examTileLocked]}>{body}</View>
        ) : (
          <View style={[styles.examTile, styles.examTileLive]}>{body}</View>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bgSoft },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },

  emptyEmoji: { fontSize: 64, marginBottom: 12 },
  emptyTitle: { fontSize: 22, fontWeight: '800', color: palette.ink, marginBottom: 10 },
  emptyText: { fontSize: 15, color: palette.inkSoft, textAlign: 'center', lineHeight: 22, marginBottom: 28 },
  dim: { opacity: 0.6 },

  // Top stats bar
  statsBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingHorizontal: 56, paddingBottom: 10, backgroundColor: palette.bgSoft },
  statPill: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    backgroundColor: palette.bg, borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 8,
    borderWidth: 2, borderColor: palette.ink },
  statValue: { fontSize: 15, fontWeight: '900' },
  backBtn: { position: 'absolute', left: 8, zIndex: 20, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  switchBtn: { position: 'absolute', right: 8, zIndex: 20, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  switchBackdrop: { flex: 1, backgroundColor: 'rgba(30,20,60,0.35)', justifyContent: 'center', padding: 28 },
  switchSheet: { backgroundColor: palette.bg, borderRadius: radius.xl, paddingVertical: 8, maxHeight: '70%', ...shadow.lift },
  switchTitle: { fontSize: 13, fontWeight: '800', color: palette.inkSoft, paddingHorizontal: 18, paddingVertical: 12, letterSpacing: 0.5 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 14, borderTopWidth: 1, borderTopColor: palette.lineSoft },
  switchEmoji: { fontSize: 22 },
  switchName: { flex: 1, fontSize: 16, fontWeight: '700', color: palette.ink },

  // Pinned chapter banner
  pinned: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12,
    borderBottomWidth: 3, borderColor: palette.ink },
  pinnedKicker: { fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,0.9)' },
  pinnedTitle: { fontSize: 19, fontWeight: '900', color: palette.white, marginTop: 1 },
  guidebook: { width: 44, height: 44, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 2, borderColor: palette.white, alignItems: 'center', justifyContent: 'center' },

  // Top strip: buddy + overall progress
  topStrip: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4 },
  buddyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  buddyFace: { fontSize: 40 },
  buddyBubble: { flex: 1, backgroundColor: palette.bg, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14,
    borderWidth: 2, borderColor: palette.ink },
  buddyText: { fontSize: 14, color: palette.ink, fontWeight: '600', lineHeight: 19 },
  buddyTail: { position: 'absolute', left: -8, top: 16, width: 14, height: 14, backgroundColor: palette.bg,
    borderLeftWidth: 2, borderBottomWidth: 2, borderColor: palette.ink, transform: [{ rotate: '45deg' }] },
  pbLabel: { fontSize: 12, color: palette.inkSoft, fontWeight: '700', marginTop: 6, textAlign: 'right' },

  // Exam schedule banner
  scheduleWrap: { paddingHorizontal: 16, paddingTop: 12, gap: 10 },
  scheduleCard: { borderRadius: radius.md, padding: 14, borderWidth: 2, borderColor: palette.ink },
  scheduleCardOk: { backgroundColor: palette.blueSoft },
  scheduleCardWarn: { backgroundColor: palette.pad },
  scheduleTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  scheduleName: { flex: 1, fontSize: 15, fontWeight: '800', color: palette.ink },
  scheduleCountdown: { fontSize: 12, fontWeight: '700', color: palette.inkSoft },
  schedulePace: { fontSize: 13, fontWeight: '600', marginTop: 6 },
  schedulePaceOk: { color: palette.blueDark },
  schedulePaceWarn: { color: palette.orangeDark },

  doneBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: palette.greenSoft,
    paddingVertical: 14, paddingHorizontal: 20, marginTop: 12, marginHorizontal: 16, borderRadius: radius.md },
  doneBannerEmoji: { fontSize: 26 },
  doneBannerText: { flex: 1, color: palette.greenDark, fontSize: 13, fontWeight: '700' },

  // Chapter
  section: { marginTop: 22 },
  chapCard: { marginHorizontal: 16, borderRadius: radius.lg, padding: 18, ...shadow.card },
  chapTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  chapKicker: { fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,0.9)', marginBottom: 2 },
  chapTitle: { fontSize: 22, fontWeight: '900', color: palette.white, letterSpacing: -0.3 },
  chapIntro: { fontSize: 14, color: 'rgba(255,255,255,0.96)', lineHeight: 20, marginTop: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  chip: { backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: 10, paddingVertical: 4, paddingHorizontal: 9, maxWidth: 180 },
  chipText: { color: palette.white, fontSize: 11, fontWeight: '700' },
  chapPbTrack: { height: 12, backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: 6, overflow: 'hidden', marginTop: 14,
    borderWidth: 2, borderColor: palette.ink },
  chapPbFill: { height: '100%', backgroundColor: palette.highlight },

  // Journey trail (straight vertical spine)
  trail: { position: 'relative', paddingVertical: 12 },
  spine: { position: 'absolute', top: 8, bottom: 8, left: '50%', width: 4, marginLeft: -2, backgroundColor: palette.line, borderRadius: 2 },

  stopRow: { alignItems: 'center', marginVertical: 12 },
  stop: { width: 76, height: 72, borderRadius: 38, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: palette.ink, borderBottomWidth: 6 },
  stopCurrent: { borderWidth: 3, borderBottomWidth: 7 },
  stopLocked: { backgroundColor: palette.lockedNode, borderColor: palette.lockedNodeDk },
  stopLabel: { fontSize: 13, fontWeight: '800', color: palette.ink, marginTop: 6, maxWidth: 160, textAlign: 'center' },
  stopLabelLocked: { color: palette.lockedText },

  startPill: { backgroundColor: palette.highlight, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 6, marginBottom: 10,
    borderWidth: 2, borderColor: palette.ink },
  startPillText: { color: palette.ink, fontWeight: '900', fontSize: 14 },
  startTail: { position: 'absolute', bottom: -7, alignSelf: 'center', width: 12, height: 12, backgroundColor: palette.highlight,
    borderRightWidth: 2, borderBottomWidth: 2, borderColor: palette.ink, transform: [{ rotate: '45deg' }] },

  checkpointRow: { alignItems: 'center', marginVertical: 6, paddingHorizontal: 24 },
  checkpointPill: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 20, paddingVertical: 7, paddingHorizontal: 14, maxWidth: 280 },
  checkpointText: { fontSize: 13, fontWeight: '700', flexShrink: 1 },

  // Exam tile
  examWrap: { alignItems: 'center', marginTop: 18, marginBottom: 4, paddingHorizontal: 16 },
  examDivider: { width: 2, height: 18, backgroundColor: palette.line, marginBottom: 10 },
  examTile: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.lg, padding: 16,
    borderWidth: 2, borderColor: palette.lockedNodeDk, borderBottomWidth: 5 },
  examTileLive: { backgroundColor: palette.red, borderColor: palette.ink, transform: [{ rotate: '-1deg' }] },
  examTileLocked: { backgroundColor: palette.lockedNode, borderStyle: 'dashed' },
  examIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 2, borderColor: palette.white, alignItems: 'center', justifyContent: 'center' },
  examKicker: { color: palette.white, fontSize: 13, fontWeight: '700', opacity: 0.95 },
  examName: { color: palette.white, fontSize: 18, fontWeight: '900', marginTop: 1 },
  examMeta: { color: palette.white, fontSize: 12, fontWeight: '600', marginTop: 2, opacity: 0.95 },

  refreshBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 32,
    marginHorizontal: 40, paddingVertical: 12, borderRadius: radius.md, borderWidth: 2, borderColor: palette.line },
  refreshText: { color: palette.inkSoft, fontSize: 13, fontWeight: '700' },
  rebuildBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 12,
    marginHorizontal: 40, paddingVertical: 12, borderRadius: radius.md, borderWidth: 2, borderColor: palette.redSoft },
  rebuildText: { color: palette.red, fontSize: 13, fontWeight: '700' },
});
