// check-rules-allow: no-god-files formatting pushed it past the limit, splitting is its own ticket
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiFetch } from '../lib/api';
import { supabase } from '../lib/supabase';
import { fonts, palette, radius, shadow, space, subjectEmoji, type, unitColor } from '../lib/theme';
import {
  FadeIn,
  Fox,
  GradientButton,
  KitNote,
  KitStroll,
  Paper,
  PressScale,
  ProgressBar as UIProgressBar,
} from './ui';
import { Text } from './ui/AppText';
import { MASCOT } from './ui/Mascot';

// What Kit says. Tapping Kit shows the next line.
const CHEERS = [
  'One more keeps the streak alive.',
  'Five minutes. You have five minutes.',
  'Small lessons, every day. That is the trick.',
  'Your handouts, now in your head.',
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
  const [classrooms, setClassrooms] = useState([]); // for the course switcher
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const offsetsRef = useRef({}); // unit index -> y position of its header
  const scrollRef = useRef(null);
  const openedNext = useRef(false);
  const [kitLine, setKitLine] = useState(null); // what Kit says when tapped
  const [kitTaps, setKitTaps] = useState(0);

  useFocusEffect(
    useCallback(() => {
      navigation.setOptions({ title: `${classroom.name} · Path` });
      load();
    }, []),
  );

  async function load() {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      // All the student's classrooms — powers the top course switcher.
      const { data: cls } = await supabase
        .from('classrooms')
        .select('*')
        .order('created_at', { ascending: true });
      setClassrooms(cls || []);

      const { data: lessons } = await supabase
        .from('lessons')
        .select('*')
        .eq('classroom_id', classroom.id)
        .order('unit_order', { ascending: true })
        .order('lesson_order', { ascending: true });

      const { data: prog } = await supabase
        .from('lesson_progress')
        .select('lesson_id,best_score,total')
        .eq('user_id', user?.id);
      const pmap = {};
      (prog || []).forEach((p) => {
        pmap[p.lesson_id] = p;
      });
      setProgress(pmap);

      // Gamification stats for the top bar — same source as Profile.
      const { data: prof } = await supabase
        .from('profiles')
        .select(
          'xp,daily_xp,daily_xp_date,daily_goal,current_streak,longest_streak,last_active_date',
        )
        .eq('id', user?.id)
        .maybeSingle();
      const todayStr = new Date().toLocaleDateString('en-CA');
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yStr = yesterday.toLocaleDateString('en-CA');
      const dailyGoal = prof?.daily_goal ?? 50;
      const dailyXp = prof?.daily_xp_date === todayStr ? (prof?.daily_xp ?? 0) : 0;
      const alive = prof?.last_active_date === todayStr || prof?.last_active_date === yStr;
      setStats({
        streak: alive ? (prof?.current_streak ?? 0) : 0,
        totalXp: prof?.xp ?? 0,
        dailyXp,
        dailyGoal,
      });

      // Group lessons into units by unit_order
      const byUnit = [];
      let curKey = null,
        cur = null;
      (lessons || []).forEach((l) => {
        if (l.unit_order !== curKey) {
          curKey = l.unit_order;
          cur = {
            unit_order: l.unit_order,
            document_id: l.document_id,
            topic_id: l.topic_id,
            lessons: [],
          };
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
          .from('documents')
          .select('id,file_name,exam_id')
          .in('id', docIds);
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
          .from('topics')
          .select('id,name,intro,is_bridge')
          .in('id', topicIds);
        (tps || []).forEach((t) => {
          topicMeta[t.id] = t;
        });
      }

      const { data: examRows } = await supabase
        .from('exams')
        .select('id,name,exam_date')
        .eq('classroom_id', classroom.id);
      const examById = {};
      (examRows || []).forEach((e) => {
        examById[e.id] = e;
      });

      let tnum = 0;
      byUnit.forEach((u, i) => {
        const first = u.lessons[0] || {};
        u.kind = first.kind === 'exam' ? 'exam' : u.topic_id ? 'topic' : 'extra';
        const meta = topicMeta[u.topic_id];
        if (u.kind === 'exam') {
          u.title = first.title || 'Exam';
          u.kicker = 'Exam';
        } else if (u.kind === 'topic') {
          u.isBridge = !!(meta && meta.is_bridge);
          if (!u.isBridge) {
            tnum += 1;
            u.topicNumber = tnum;
          }
          u.title = (meta && meta.name) || (u.isBridge ? 'Foundation' : `Topic ${tnum}`);
          u.intro = meta && meta.intro;
          u.aiFilled = !u.isBridge && u.lessons.length > 0 && u.lessons.every((l) => l.is_bridge);
          u.kicker = u.isBridge
            ? 'AI foundation'
            : `Chapter ${tnum}${u.aiFilled ? ', built by AI' : ''}`;
        } else {
          u.title = 'Additional material';
          u.kicker = 'Bonus';
        }
        u.color = unitColor(i);
        u.exam = examById[docExamId[u.document_id]] || null;
        // AI-made lessons carry a handout id only to find their exam; they don't use the handout.
        u.handouts = [
          ...new Set(
            u.lessons
              .filter((l) => !l.is_bridge)
              .map((l) => names[l.document_id])
              .filter(Boolean),
          ),
        ];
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
            id: e.id,
            name: e.name,
            exam_date: e.exam_date,
            totalLessons,
            perDay,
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
        apiFetch(`/prewarm-lessons?classroom_id=${classroom.id}&count=2`, { method: 'POST' }).catch(
          (e) => console.warn('prewarm-lessons failed (non-fatal):', e?.message || e),
        );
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
        { method: 'POST' },
      );
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(`Server error ${res.status}: ${text.slice(0, 140) || 'no response body'}`);
      }
      if (!res.ok) throw new Error(data.error || `Server error ${res.status}`);
      if (data.error) throw new Error(data.error);
      await load();
    } catch (e) {
      Alert.alert(
        rebuild ? 'Could not rebuild the path' : 'Could not build the path',
        e.message || 'Could not reach the server. Please try again.',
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
      ],
    );
  }

  async function openLesson(lesson) {
    // Every teaching lesson opens the read-and-listen screen first, which then
    // launches the quiz. Topic quizzes and exams go straight to the questions.
    if (lesson.kind === 'lesson') {
      navigation.navigate('Lesson', {
        lesson: { id: lesson.id, topic_id: lesson.topic_id, title: lesson.title },
        classroom,
      });
      return;
    }
    setOpeningId(lesson.id);
    try {
      const res = await apiFetch(`/lesson-quiz?lesson_id=${lesson.id}`, {
        method: 'POST',
        timeout: 90000,
      });
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(`Server error ${res.status}: ${text.slice(0, 140) || 'no response body'}`);
      }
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
        e.message || 'Could not reach the server. Please try again.',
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

  // Land on the lesson you're up to, not the top of the course. From Home's
  // Continue button, open that lesson straight away.
  useEffect(() => {
    if (loading || !currentId) return;
    const ui = units.findIndex((u) => u.lessons.some((l) => l.id === currentId));
    const t = setTimeout(() => {
      const y = offsetsRef.current[ui];
      if (ui > 0 && y != null)
        scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: false });
    }, 250);
    if (route.params?.openNext && !openedNext.current) {
      openedNext.current = true;
      navigation.setParams({ openNext: false });
      if (firstOpen) openLesson(firstOpen);
    }
    return () => clearTimeout(t);
  }, [loading, currentId]);

  function stateOf(lesson) {
    if (progress[lesson.id]) return 'done';
    if (lesson.id === currentId) return 'current';
    return 'locked';
  }

  // One plain line under the course name: the exam and the pace, or what's next.
  function headerLine() {
    const next = schedule.find((x) => daysUntil(x.exam_date) >= 0);
    if (!allDone && next) {
      const when = countdownLabel(next.exam_date);
      const pace =
        next.perDay > 1
          ? `${next.perDay} lessons a day gets you there.`
          : 'One lesson a day gets you there.';
      return `${next.name} ${when === 'today' || when === 'tomorrow' ? 'is ' + when : when}. ${pace}`;
    }
    return mascotLine();
  }

  function mascotLine() {
    if (allDone) return "You've finished every lesson in this course.";
    const soon = schedule.find((s) => daysUntil(s.exam_date) >= 0 && daysUntil(s.exam_date) <= 5);
    if (soon) return `${soon.name} is ${countdownLabel(soon.exam_date)}. Let's get you ready.`;
    if (doneCount === 0) return 'First lesson takes five minutes. Tap Start.';
    return CHEERS[doneCount % CHEERS.length];
  }

  // Which unit's header should the pinned banner mirror? (scroll-spy)
  function onScroll(e) {
    const y = e.nativeEvent.contentOffset.y;
    let best = 0,
      bestY = -1;
    for (const [i, oy] of Object.entries(offsetsRef.current)) {
      if (oy <= y + 12 && oy > bestY) {
        bestY = oy;
        best = Number(i);
      }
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
          <Fox size={110} style={{ marginBottom: 12 }} />
          <Text style={styles.emptyTitle}>No learning path yet</Text>
          <Text style={styles.emptyText}>
            Build a path from your topics. Each topic becomes a chapter of short lessons, with a
            quiz after each and exam milestones along the way.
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
        ref={scrollRef}
        contentContainerStyle={{ paddingBottom: insets.bottom + 72 }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topStrip}>
          <View style={styles.titleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.pathTitle} accessibilityRole="header">
                {classroom.name}
              </Text>
              <FadeIn key={kitLine || 'base'}>
                <Text style={styles.pathSub}>{kitLine || headerLine()}</Text>
              </FadeIn>
            </View>
          </View>
          <View style={styles.progressRow}>
            <UIProgressBar
              progress={flat.length ? doneCount / flat.length : 0}
              grad={[palette.primary]}
              height={6}
              style={{ flex: 1 }}
            />
            <Text style={styles.pbLabel}>
              {doneCount} of {flat.length}
            </Text>
          </View>
        </View>

        {allDone && (
          <View style={styles.doneBanner}>
            <Ionicons name="trophy" size={22} color={palette.greenDark} />
            <Text style={styles.doneBannerText}>
              Every lesson is done. Review any stop to keep your streak going.
            </Text>
          </View>
        )}

        {units.map((unit, ui) => {
          if (unit.kind === 'exam') {
            const node = unit.lessons[0];
            return (
              <View
                key={unit.unit_order}
                onLayout={(e) => {
                  offsetsRef.current[ui] = e.nativeEvent.layout.y;
                }}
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
              onLayout={(e) => {
                offsetsRef.current[ui] = e.nativeEvent.layout.y;
              }}
            >
              <ChapterHeader unit={unit} done={uDone} total={quizNodes.length} />
              <View style={styles.trail}>
                {unit.lessons.map((lesson, li) => {
                  if (lesson.kind === 'checkpoint') {
                    return (
                      <CheckpointMarker key={lesson.id} title={lesson.title} color={unit.color} />
                    );
                  }
                  return (
                    <JourneyStop
                      key={lesson.id}
                      offset={Math.round(Math.sin(li * 1.1) * 70)}
                      lesson={lesson}
                      state={stateOf(lesson)}
                      onKitTap={() => {
                        const k = kitTaps + 1;
                        setKitTaps(k);
                        setKitLine(CHEERS[k % CHEERS.length]);
                      }}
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
          onPress={buildPath}
          disabled={building}
          activeOpacity={0.8}
        >
          {building ? (
            <ActivityIndicator color={palette.inkSoft} />
          ) : (
            <>
              <Ionicons name="add-circle-outline" size={18} color={palette.primary} />
              <Text style={styles.refreshText}>Add new topics to the path</Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.rebuildBtn, building && styles.dim]}
          onPress={confirmRebuild}
          disabled={building}
          activeOpacity={0.8}
        >
          <Ionicons name="refresh" size={16} color={palette.red} />
          <Text style={styles.rebuildText}>Rebuild path from scratch</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Classroom switcher sheet */}
      <Modal
        visible={switcherOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSwitcherOpen(false)}
      >
        <TouchableOpacity
          style={styles.switchBackdrop}
          activeOpacity={1}
          onPress={() => setSwitcherOpen(false)}
        >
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
                    <Text style={styles.switchName} numberOfLines={3}>
                      {c.name}
                    </Text>
                    {isCurrent ? (
                      <Ionicons name="checkmark-circle" size={20} color={palette.primary} />
                    ) : (
                      <Ionicons name="chevron-forward" size={18} color={palette.hint} />
                    )}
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
    <PressScale
      style={styles.statPill}
      onPress={onPress}
      scaleTo={0.94}
      accessibilityLabel={`${value} ${label}`}
    >
      <Ionicons name={icon} size={17} color={color} />
      <Text style={styles.statValue}>{value}</Text>
    </PressScale>
  );
}
function StatsBar({ stats, insetTop, nav }) {
  const s = stats || {};
  return (
    <View style={[styles.statsBar, { paddingTop: insetTop + 8 }]}>
      <Stat
        icon="flame"
        color={palette.orange}
        value={s.streak ?? 0}
        label="day streak"
        onPress={() => nav('Streak')}
      />
      <Stat
        icon="star"
        color={palette.primary}
        value={s.totalXp ?? 0}
        label="XP in total"
        onPress={() => nav('Quests')}
      />
      <Stat
        icon="flag"
        color={palette.green}
        value={`${s.dailyXp ?? 0}/${s.dailyGoal ?? 0}`}
        label="XP today"
        onPress={() => nav('Quests')}
      />
    </View>
  );
}

// ---------- Pinned chapter bar (mirrors the scrolled-to unit) ----------
function PinnedBanner({ unit }) {
  if (!unit) return null;
  return (
    <View style={styles.pinned}>
      <View style={[styles.pinnedDot, { backgroundColor: unit.color.main }]} />
      <Text style={styles.pinnedTitle} numberOfLines={3}>
        {unit.title}
      </Text>
    </View>
  );
}

// ---------- Chapter card (topic name, intro, handouts, progress) ----------
function ChapterHeader({ unit, done, total }) {
  const ai = unit.isBridge || unit.aiFilled;
  return (
    <FadeIn style={styles.chap}>
      <View style={styles.chapTop}>
        <View style={styles.chapBadge}>
          {ai || !unit.topicNumber ? (
            <Ionicons name={ai ? 'sparkles' : 'albums'} size={16} color={palette.ink} />
          ) : (
            <Text style={styles.chapBadgeText}>{unit.topicNumber}</Text>
          )}
        </View>
        <Text style={styles.chapCount}>
          {done} of {total} done
        </Text>
      </View>
      <Text style={styles.chapTitle}>{unit.title}</Text>
      {ai ? (
        <Text style={styles.chapIntro}>
          {unit.isBridge
            ? 'AI built this to fill a gap your handouts skip. Upload a handout on it to replace it.'
            : 'On your syllabus, not in your handouts yet, so AI built it. Upload a handout on it to replace it.'}
        </Text>
      ) : unit.intro ? (
        <Text style={styles.chapIntro}>{unit.intro}</Text>
      ) : null}
      {unit.handouts && unit.handouts.length ? (
        <View style={styles.chipRow}>
          {unit.handouts.slice(0, 4).map((h, i) => (
            <View key={i} style={styles.chip}>
              <Ionicons name="document-text-outline" size={13} color={palette.inkSoft} />
              <Text style={styles.chipText} numberOfLines={1}>
                {h}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </FadeIn>
  );
}

// ---------- A single stop on the winding path ----------
function JourneyStop({ lesson, state, busy, onPress, onKitTap, offset = 0 }) {
  const isReview = lesson.kind === 'review';
  const done = state === 'done';
  const current = state === 'current';
  const locked = state === 'locked';
  // Now is big and blue; done is small and calm; later is faded.
  const size = current ? 84 : 60;
  const iconName = isReview ? 'trophy' : done ? 'checkmark' : current ? 'play' : 'lock-closed';
  const fg = current ? palette.white : done ? palette.primary : palette.lockedText;
  const label = isReview ? 'Topic quiz' : lesson.title;

  return (
    <View style={[styles.stopRow, { transform: [{ translateX: offset }] }]}>
      <View style={{ alignItems: 'center', justifyContent: 'center' }}>
        {current && (
          // Kit lives on the path: it walks over and waits beside your next step.
          <View
            style={[
              styles.kitSpot,
              offset > 0 ? { right: size + 18, alignItems: 'flex-end' } : { left: size + 18 },
            ]}
          >
            <KitNote
              style={{
                alignSelf: 'stretch',
                textAlign: offset > 0 ? 'right' : 'left',
                paddingHorizontal: 5,
                transform: [{ rotate: offset > 0 ? '-5deg' : '4deg' }],
              }}
            >
              you're here
            </KitNote>
            <KitStroll size={70} tilt={offset > 0 ? -8 : 8} delay={500} onPress={onKitTap} />
          </View>
        )}
        {current && (
          <View
            pointerEvents="none"
            style={[
              styles.currentRing,
              { width: size + 16, height: size + 16, borderRadius: (size + 16) / 2 },
            ]}
          />
        )}
        <PressScale
          onPress={onPress}
          disabled={busy}
          scaleTo={0.92}
          accessibilityLabel={`${label}, ${locked ? 'locked' : done ? 'done' : 'start'}`}
        >
          <View
            style={[
              styles.stop,
              { width: size, height: size, borderRadius: size / 2 },
              current ? styles.stopNow : done ? styles.stopDone : styles.stopLocked,
            ]}
          >
            {busy ? (
              <ActivityIndicator color={fg} />
            ) : (
              <Ionicons
                name={iconName}
                size={current ? 34 : 24}
                color={fg}
                style={current && !isReview ? { marginLeft: 4 } : null}
              />
            )}
          </View>
        </PressScale>
      </View>
      {current ? (
        <>
          <Text style={[styles.stopLabel, styles.stopLabelNow]}>{label}</Text>
          <PressScale
            onPress={onPress}
            disabled={busy}
            style={styles.startPill}
            accessibilityLabel={`Start ${label}`}
          >
            <Text style={styles.startPillText}>{isReview ? 'Start quiz' : 'Start lesson'}</Text>
          </PressScale>
        </>
      ) : (
        <Text style={[styles.stopLabel, locked && styles.stopLabelLocked]} numberOfLines={3}>
          {label}
        </Text>
      )}
    </View>
  );
}

// ---------- A passive checkpoint signpost (legacy lesson-plan markers) ----------
function CheckpointMarker({ title, color }) {
  return (
    <View style={styles.checkpointRow}>
      <View style={[styles.checkpointPill, { backgroundColor: color.soft }]}>
        <Ionicons name="flag" size={15} color={color.dark} />
        <Text style={[styles.checkpointText, { color: color.dark }]} numberOfLines={2}>
          {title}
        </Text>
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
      <PressScale
        onPress={onPress}
        disabled={busy}
        scaleTo={0.97}
        style={[styles.examTile, locked && styles.examTileLocked]}
      >
        <View style={styles.examIcon}>
          {busy ? (
            <ActivityIndicator color={palette.ink} />
          ) : (
            <Ionicons
              name={done ? 'ribbon' : locked ? 'lock-closed' : 'school'}
              size={22}
              color={locked ? palette.lockedText : palette.ink}
            />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.examName, locked && { color: palette.inkSoft }]} numberOfLines={3}>
            {node.title}
          </Text>
          {exam && exam.exam_date ? (
            <Text style={styles.examMeta}>{countdownLabel(exam.exam_date)}</Text>
          ) : null}
        </View>
        {!locked && !busy ? (
          <Ionicons name="chevron-forward" size={18} color={palette.hint} />
        ) : null}
      </PressScale>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },

  emptyTitle: { ...type.h1, marginBottom: 10 },
  emptyText: {
    fontSize: 15,
    color: palette.inkSoft,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 28,
  },
  dim: { opacity: 0.6 },

  // Top stats bar
  statsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 48,
    paddingBottom: 4,
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  statValue: { fontFamily: fonts.ui, fontSize: 16, color: palette.ink },
  backBtn: {
    position: 'absolute',
    left: 4,
    zIndex: 20,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchBtn: {
    position: 'absolute',
    right: 4,
    zIndex: 20,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    padding: 28,
  },
  switchSheet: {
    backgroundColor: palette.bg,
    borderRadius: radius.xl,
    paddingVertical: 8,
    maxHeight: '70%',
    ...shadow.lift,
  },
  switchTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.inkSoft,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.line,
  },
  switchEmoji: { fontSize: 22 },
  switchName: { flex: 1, fontSize: 17, fontWeight: '500', color: palette.ink },

  // Pinned chapter bar
  pinned: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  pinnedDot: { width: 8, height: 8, borderRadius: 4 },
  pinnedKicker: { fontSize: 13, fontWeight: '600', color: palette.inkSoft },
  pinnedTitle: { flex: 1, fontFamily: fonts.displayMedium, fontSize: 16, color: palette.ink },

  // Top strip: the course name is the one loud line; Kit sits beside it
  topStrip: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  pathTitle: {
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 39,
    letterSpacing: -0.8,
    color: palette.ink,
  },
  pathSub: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 23,
    color: palette.inkSoft,
    marginTop: 10,
  },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18 },
  pbLabel: { fontSize: 14, color: palette.inkSoft, fontWeight: '600' },

  doneBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: palette.greenSoft,
    paddingVertical: 14,
    paddingHorizontal: 20,
    marginTop: 12,
    marginHorizontal: 20,
    borderRadius: radius.lg,
  },
  doneBannerEmoji: { fontSize: 26 },
  doneBannerText: { flex: 1, color: palette.greenDark, fontSize: 14, fontWeight: '600' },

  // Chapter: a heading on the page, not a box
  section: { marginTop: 36 },
  chap: {
    marginHorizontal: 20,
    paddingTop: 20,
    borderTopWidth: 1.5,
    borderTopColor: palette.rule,
    borderStyle: 'dashed',
  },
  chapTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chapBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2.5,
    borderColor: palette.redPen,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-8deg' }],
  },
  chapBadgeText: { color: palette.redPen, fontFamily: fonts.hand, fontSize: 24, lineHeight: 28 },
  chapCount: { fontFamily: fonts.hand, fontSize: 22, paddingRight: 5, color: palette.inkSoft },
  chapTitle: {
    fontFamily: fonts.display,
    fontSize: 25,
    lineHeight: 30,
    color: palette.ink,
    marginTop: 12,
  },
  chapIntro: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: palette.inkSoft,
    lineHeight: 23,
    marginTop: 6,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 8,
    maxWidth: 240,
    backgroundColor: palette.note,
    borderLeftWidth: 3,
    borderLeftColor: palette.noteEdge,
  },
  chipText: { fontFamily: fonts.body, fontSize: 13, color: palette.ink },

  // The winding path
  trail: { paddingVertical: 18 },
  stopRow: { alignItems: 'center', marginVertical: 10 },
  kitSpot: { position: 'absolute', bottom: -6, width: 130 },
  currentRing: {
    position: 'absolute',
    borderWidth: 2.5,
    borderColor: palette.primary,
    borderStyle: 'dashed',
  },
  stop: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  stopNow: { backgroundColor: palette.primary, borderWidth: 2.5, borderColor: palette.ink },
  stopDone: { backgroundColor: palette.bg, borderWidth: 2.5, borderColor: palette.primary },
  stopLocked: {
    backgroundColor: palette.bg,
    borderWidth: 2,
    borderColor: palette.rule,
    borderStyle: 'dashed',
  },
  stopLabel: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: palette.inkSoft,
    marginTop: 8,
    maxWidth: 160,
    textAlign: 'center',
  },
  stopLabelNow: {
    fontFamily: fonts.displayMedium,
    fontSize: 17,
    lineHeight: 22,
    color: palette.ink,
    maxWidth: 260,
  },
  stopLabelLocked: { color: palette.lockedText },

  startPill: {
    marginTop: 14,
    backgroundColor: palette.primary,
    borderRadius: 12,
    minHeight: 46,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: palette.ink,
  },
  startPillText: { color: palette.white, fontFamily: fonts.display, fontSize: 16 },

  checkpointRow: { alignItems: 'center', marginVertical: 6, paddingHorizontal: 24 },
  checkpointPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 20,
    paddingVertical: 7,
    paddingHorizontal: 14,
    maxWidth: 280,
  },
  checkpointText: { fontSize: 13, fontWeight: '600', flexShrink: 1 },

  // Exam: a marked row on the page
  examWrap: { marginTop: 24, marginBottom: 4, paddingHorizontal: 20 },
  examTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 12,
    padding: 16,
    borderWidth: 2,
    borderColor: palette.redPen,
    backgroundColor: palette.bg,
  },
  examTileLocked: { borderColor: palette.rule, borderStyle: 'dashed' },
  examIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: palette.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  examName: { fontFamily: fonts.display, fontSize: 19, color: palette.ink },
  examMeta: { fontSize: 14, fontWeight: '500', color: palette.inkSoft, marginTop: 2 },

  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 32,
    marginHorizontal: 40,
    paddingVertical: 12,
  },
  refreshText: { color: palette.primary, fontSize: 15, fontWeight: '600' },
  rebuildBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
    marginHorizontal: 40,
    paddingVertical: 12,
  },
  rebuildText: { color: palette.red, fontSize: 15, fontWeight: '500' },
});
