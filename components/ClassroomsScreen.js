import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiFetch } from '../lib/api';
import { words } from '../lib/copy';
import { wantsFirstSubject } from '../lib/firstSubject';
import { supabase } from '../lib/supabase';
import { fonts, palette, radius, shadow, space, subjectIcon, type } from '../lib/theme';
import SubjectCard from './SubjectCard';
import { Circled, FadeIn, GradientButton, Highlight, KitStroll, PressScale } from './ui';
import { Text, TextInput } from './ui/AppText';
import KeyboardRoom from './ui/KeyboardRoom';
import { useDeleteSubject } from './useDeleteSubject';

const TAB_COLORS = [palette.primary, palette.redPen, palette.green, palette.orange, palette.teal];
const SEMESTERS = ['1st Semester', '2nd Semester', 'Mid Year'];
const CURRENT_YEAR = new Date().getFullYear();
const START_YEARS = Array.from({ length: 7 }, (_, i) => CURRENT_YEAR - 1 + i);

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
// First word of a full name, e.g. "Edgar Joshua Hernandez" -> "Edgar".
function firstName(full = '') {
  const f = (full || '').trim().split(/\s+/)[0];
  return f ? f.charAt(0).toUpperCase() + f.slice(1) : '';
}

function daysUntil(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return Math.round((new Date(y, m - 1, d) - t) / 86400000);
}
function Dropdown({ placeholder, value, options, onSelect }) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <TouchableOpacity style={styles.input} onPress={() => setOpen(true)} activeOpacity={0.7}>
        <Text style={value ? styles.inputText : styles.placeholderText}>
          {value || placeholder}
        </Text>
        <Ionicons name="chevron-down" size={20} color={palette.hint} />
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={() => setOpen(false)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{placeholder}</Text>
            <ScrollView>
              {options.map((opt) => (
                <TouchableOpacity
                  key={opt.value}
                  style={styles.option}
                  onPress={() => {
                    onSelect(opt.value);
                    setOpen(false);
                  }}
                >
                  <Text style={styles.optionText}>{opt.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

export default function ClassroomsScreen({ navigation, session }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [classGoal, setClassGoal] = useState('');
  const [semester, setSemester] = useState('');
  const [startYear, setStartYear] = useState(null);
  const [classrooms, setClassrooms] = useState([]);
  const [profile, setProfile] = useState(null);
  const [dueCount, setDueCount] = useState(0);
  const [nextExam, setNextExam] = useState(null);
  const [steps, setSteps] = useState([]); // the next stops on the current subject's path
  const [stats, setStats] = useState({}); // { [classroomId]: { total, done, last } }
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);

  // Phase 4: "teach me anything" — build a zero-content AI course from a typed topic.
  const [teachOpen, setTeachOpen] = useState(false);
  const [teachTopic, setTeachTopic] = useState('');
  const [building, setBuilding] = useState(false);

  const [askDelete, deleteDialog] = useDeleteSubject((gone) => {
    setClassrooms((all) => all.filter((c) => c.id !== gone.id));
    fetchDue();
    fetchExam();
    fetchStats();
  });

  const isPathfinder = profile?.user_type === 'pathfinder';
  const w = words(profile?.user_type);

  async function buildCourse() {
    const topic = teachTopic.trim();
    if (!topic || building) return;
    setBuilding(true);
    try {
      const res = await apiFetch(`/teach-me?topic=${encodeURIComponent(topic)}`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || `Server error ${res.status}`);
      setTeachOpen(false);
      setTeachTopic('');
      fetchClassrooms();
      navigation.navigate('LessonPath', {
        classroom: { id: data.classroom_id, name: data.name, origin: 'ai_course' },
      });
    } catch (e) {
      Alert.alert('Could not build the course', e.message || 'Please try again in a moment.');
    } finally {
      setBuilding(false);
    }
  }

  useFocusEffect(
    useCallback(() => {
      fetchClassrooms();
      fetchProfile();
      fetchDue();
      fetchExam();
      fetchStats();
    }, []),
  );

  // A new account goes to the first-subject guide once.
  React.useEffect(() => {
    wantsFirstSubject(session.user.id).then((yes) => yes && navigation.navigate('FirstSubject'));
  }, []);

  // How far along each subject is, and when it was last studied.
  async function fetchStats() {
    const { data: ls } = await supabase.from('lessons').select('id,classroom_id,kind');
    const { data: prog } = await supabase
      .from('lesson_progress')
      .select('lesson_id,completed_at')
      .eq('user_id', session.user.id);
    const when = Object.fromEntries((prog || []).map((p) => [p.lesson_id, p.completed_at]));
    const out = {};
    (ls || [])
      .filter((l) => l.kind === 'lesson' || l.kind === 'review')
      .forEach((l) => {
        out[l.classroom_id] ||= { total: 0, done: 0, last: null };
        const o = out[l.classroom_id];
        o.total += 1;
        if (when[l.id] !== undefined) {
          o.done += 1;
          if (when[l.id] && (!o.last || when[l.id] > o.last)) o.last = when[l.id];
        }
      });
    setStats(out);
  }

  // The nearest exam from today on, across all subjects (RLS: own rows only).
  async function fetchExam() {
    const { data } = await supabase
      .from('exams')
      .select('id,name,exam_date,classroom_id')
      .gte('exam_date', localToday())
      .order('exam_date', { ascending: true })
      .limit(1);
    setNextExam((data && data[0]) || null);
  }

  // The last stop done and the next two on this subject's path.
  async function fetchSteps(cid) {
    const { data: lessons } = await supabase
      .from('lessons')
      .select('id,title,kind,topic_id')
      .eq('classroom_id', cid)
      .order('unit_order', { ascending: true })
      .order('lesson_order', { ascending: true });
    const stops = (lessons || []).filter((l) => l.kind === 'lesson' || l.kind === 'review');
    if (!stops.length) {
      setSteps([]);
      return;
    }
    const { data: prog } = await supabase
      .from('lesson_progress')
      .select('lesson_id')
      .eq('user_id', session.user.id);
    const done = new Set((prog || []).map((p) => p.lesson_id));
    const tids = [...new Set(stops.map((l) => l.topic_id).filter(Boolean))];
    const { data: tps } = tids.length
      ? await supabase.from('topics').select('id,name').in('id', tids)
      : { data: [] };
    const tname = Object.fromEntries((tps || []).map((t) => [t.id, t.name]));
    let i = stops.findIndex((l) => !done.has(l.id));
    if (i < 0) i = stops.length;
    setSteps(
      stops.slice(i, i + 3).map((l, k) => ({
        id: l.id,
        current: k === 0,
        title: l.kind === 'review' ? 'Topic quiz' : l.title,
        topic: tname[l.topic_id] || null,
      })),
    );
  }

  async function fetchDue() {
    // RLS scopes this to the signed-in user's own cards.
    const { count } = await supabase
      .from('flashcards')
      .select('id', { count: 'exact', head: true })
      .lte('due_at', new Date().toISOString());
    setDueCount(count || 0);
  }

  async function fetchClassrooms() {
    const { data, error } = await supabase
      .from('classrooms')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) Alert.alert('Could not load classrooms', error.message);
    else setClassrooms(data);
  }

  async function fetchProfile() {
    const { data } = await supabase
      .from('profiles')
      .select('xp,daily_xp,daily_xp_date,daily_goal,current_streak,user_type,full_name')
      .eq('id', session.user.id)
      .maybeSingle();
    setProfile(data || null);
  }

  async function addClassroom() {
    if (!name.trim()) {
      Alert.alert('Missing info', 'Please enter a subject name.');
      return;
    }
    if (!isPathfinder && (!semester || !startYear)) {
      Alert.alert('Missing info', 'Please choose a semester and academic year.');
      return;
    }
    const fullSemester =
      !isPathfinder && semester && startYear
        ? `${semester}, AY ${startYear}-${startYear + 1}`
        : null;
    setLoading(true);
    const { error } = await supabase.from('classrooms').insert({
      name: name.trim(),
      semester: fullSemester,
      description: description.trim() || null,
      goal: classGoal.trim() || null,
      user_id: session.user.id,
    });
    if (error) Alert.alert('Could not save', error.message);
    else {
      setName('');
      setDescription('');
      setClassGoal('');
      setSemester('');
      setStartYear(null);
      setShowForm(false);
      fetchClassrooms();
    }
    setLoading(false);
  }

  const streak = profile?.current_streak || 0;
  const xp = profile?.xp || 0;
  const goal = profile?.daily_goal || 0;
  const todayXp = profile?.daily_xp_date === localToday() ? profile?.daily_xp || 0 : 0;
  const goalDone = goal > 0 && todayXp >= goal;
  const name1 = firstName(profile?.full_name);

  // The one thing that matters today, said plainly: the next exam if there is
  // one, otherwise today's goal. This is the only loud line on the screen.
  const examClass = nextExam && classrooms.find((c) => c.id === nextExam.classroom_id);
  const lastStudied = [...classrooms]
    .filter((c) => stats[c.id]?.last)
    .sort((a, b) => (stats[b.id].last > stats[a.id].last ? 1 : -1))[0];
  const recent = lastStudied || examClass || classrooms[0];
  const recentStats = recent ? stats[recent.id] : null;
  React.useEffect(() => {
    if (recent?.id) fetchSteps(recent.id);
  }, [recent?.id]);
  const days = nextExam ? daysUntil(nextExam.exam_date) : null;
  const examWords = nextExam
    ? days <= 0
      ? 'is today.'
      : days === 1
        ? 'is tomorrow.'
        : null
    : null;

  return (
    <View style={styles.container}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <KeyboardRoom style={{ flex: 1 }}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: 48 }}
          >
            <View style={styles.topBar}>
              <Text style={styles.hello} numberOfLines={1}>
                {name1 ? `Hi, ${name1}` : 'StudyApp'}
              </Text>
              <PressScale
                style={styles.chip}
                onPress={() => navigation.navigate('Streak')}
                accessibilityLabel={`${streak} day streak`}
              >
                <Ionicons name="flame" size={17} color={palette.orange} />
                <Text style={styles.chipText}>
                  {streak} {streak === 1 ? 'day' : 'days'}
                </Text>
              </PressScale>
            </View>

            {streak > 0 && todayXp === 0 ? (
              <Text style={styles.urgent}>
                Study one lesson today to keep your {streak}-day streak.
              </Text>
            ) : null}

            {/* One headline: the nearest exam, circled in red pen. */}
            {nextExam ? (
              <FadeIn style={styles.heroBlock}>
                <Circled>
                  <Text style={styles.hero} accessibilityRole="header">
                    {nextExam.name}
                  </Text>
                </Circled>
                <View style={styles.heroLine}>
                  {examWords ? (
                    <Text style={styles.hero}>{examWords}</Text>
                  ) : (
                    <>
                      <Text style={styles.hero}>in </Text>
                      <Highlight progress={1} color={palette.highlight} delay={500}>
                        <Text style={styles.hero}>{days} days</Text>
                      </Highlight>
                      <Text style={styles.hero}>.</Text>
                    </>
                  )}
                </View>
              </FadeIn>
            ) : null}

            {/* Continue: the one next step, as an index card. */}
            {recent ? (
              <FadeIn style={styles.card}>
                <View style={styles.cardHead}>
                  <Text style={styles.cardLabel}>Continue where you left off</Text>
                  <KitStroll
                    size={64}
                    tilt={8}
                    mood={goalDone ? 'cheer' : 'idle'}
                    style={styles.cardKit}
                  />
                </View>
                <Text style={styles.cardSubject}>{recent.name}</Text>
                {recentStats?.total ? (
                  <Text style={styles.cardMeta}>
                    {recentStats.done} of {recentStats.total} lessons done
                  </Text>
                ) : null}

                {steps.length ? (
                  steps.map((st) => (
                    <View
                      key={st.id}
                      style={styles.step}
                      accessible
                      accessibilityLabel={`${st.current ? 'Next: ' : 'Then: '}${st.title}${st.topic ? `, ${st.topic}` : ''}`}
                    >
                      <View style={[styles.dot, st.current && styles.dotNow]} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.stepTitle, st.current && styles.stepTitleNow]}>
                          {st.title}
                        </Text>
                        {st.topic ? <Text style={styles.stepTopic}>{st.topic}</Text> : null}
                      </View>
                    </View>
                  ))
                ) : (
                  <Text style={styles.cardMeta}>Open the subject to build its learning path.</Text>
                )}

                <GradientButton
                  title={steps.length ? 'Continue lesson' : 'Open subject'}
                  onPress={() =>
                    steps.length
                      ? navigation.navigate('LessonPath', { classroom: recent, openNext: true })
                      : navigation.navigate('ClassroomDetail', { classroom: recent })
                  }
                  style={{ marginTop: space.lg }}
                  accessibilityLabel={
                    steps.length
                      ? `Continue ${steps[0].title} in ${recent.name}`
                      : `Open ${recent.name}`
                  }
                />
                {goal ? (
                  <Text style={styles.goalLine}>
                    {todayXp} of {goal} XP today
                  </Text>
                ) : null}
              </FadeIn>
            ) : (
              <View style={styles.emptyCard}>
                <KitStroll size={96} />
                <Text style={styles.emptyTitle}>Start with one subject</Text>
                <Text style={styles.emptySub}>
                  Add a subject and upload a handout. Kit turns it into short lessons.
                </Text>
              </View>
            )}

            {/* Every subject, full names, with how far along it is. */}
            <View style={styles.sectionRow}>
              <Text style={styles.sectionLabel}>Your {isPathfinder ? 'topics' : 'subjects'}</Text>
              <TouchableOpacity
                onPress={() => setShowForm((v) => !v)}
                style={styles.addBtn}
                accessibilityRole="button"
                accessibilityLabel={
                  showForm ? 'Close' : `Add a ${isPathfinder ? 'topic' : 'subject'}`
                }
              >
                <Ionicons name={showForm ? 'close' : 'add'} size={20} color={palette.primary} />
                <Text style={styles.addText}>{showForm ? 'Close' : 'Add'}</Text>
              </TouchableOpacity>
            </View>

            {showForm ? (
              <View style={styles.form}>
                <Text style={styles.formTitle}>New {isPathfinder ? 'topic' : 'subject'}</Text>
                <TextInput
                  style={[styles.input, styles.inputText]}
                  placeholder={
                    isPathfinder ? 'Topic name (e.g. Astrophysics)' : 'Subject name (e.g. Calculus)'
                  }
                  placeholderTextColor={palette.hint}
                  value={name}
                  onChangeText={setName}
                />
                <TextInput
                  style={styles.textArea}
                  placeholder="What's this about? (topics and scope)"
                  placeholderTextColor={palette.hint}
                  value={description}
                  onChangeText={setDescription}
                  multiline
                />
                <TextInput
                  style={styles.textArea}
                  placeholder="Your goal, e.g. ace the finals"
                  placeholderTextColor={palette.hint}
                  value={classGoal}
                  onChangeText={setClassGoal}
                  multiline
                />
                {!isPathfinder && (
                  <>
                    <Dropdown
                      placeholder="Select semester"
                      value={semester}
                      options={SEMESTERS.map((s) => ({ label: s, value: s }))}
                      onSelect={setSemester}
                    />
                    <Dropdown
                      placeholder="Select academic year"
                      value={startYear ? `AY ${startYear}-${startYear + 1}` : ''}
                      options={START_YEARS.map((y) => ({ label: `${y}-${y + 1}`, value: y }))}
                      onSelect={setStartYear}
                    />
                  </>
                )}
                <GradientButton
                  title={isPathfinder ? 'Save topic' : 'Save subject'}
                  onPress={addClassroom}
                  loading={loading}
                  style={{ marginTop: space.xs }}
                />
              </View>
            ) : null}

            {classrooms.map((c, i) => (
              <SubjectCard
                key={c.id}
                subject={c}
                stats={stats[c.id]}
                color={TAB_COLORS[i % TAB_COLORS.length]}
                onOpen={() => navigation.navigate('ClassroomDetail', { classroom: c })}
                onDelete={() => askDelete(c)}
              />
            ))}

            {/* Tools */}
            <View style={styles.shortcuts}>
              <PressScale
                scaleTo={0.98}
                style={styles.line}
                onPress={() => navigation.navigate('Flashcards')}
                accessibilityLabel={`Review cards, ${dueCount} due`}
              >
                <Ionicons name="albums-outline" size={22} color={palette.ink} />
                <Text style={styles.lineTitle}>Review cards</Text>
                <Text style={[styles.lineMeta, dueCount > 0 && styles.lineMetaOn]}>
                  {dueCount > 0 ? `${dueCount} due` : 'All caught up'}
                </Text>
              </PressScale>
              <PressScale
                scaleTo={0.98}
                style={styles.line}
                onPress={() => setTeachOpen(true)}
                accessibilityLabel="Learn a topic without handouts"
              >
                <Ionicons name="sparkles-outline" size={22} color={palette.ink} />
                <Text style={styles.lineTitle}>Learn a topic without handouts</Text>
              </PressScale>
            </View>
          </ScrollView>
        </KeyboardRoom>
      </SafeAreaView>

      {deleteDialog}

      {/* Phase 4: "teach me anything" topic sheet */}
      <Modal
        visible={teachOpen}
        transparent
        animationType="fade"
        onRequestClose={() => !building && setTeachOpen(false)}
      >
        <KeyboardRoom style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Learn something new</Text>
            <Text style={styles.teachHint}>
              What do you want to learn? I'll build a short course and teach it — no upload needed.
            </Text>
            <TextInput
              style={[styles.input, styles.inputText, { flex: 0 }]}
              placeholder="e.g. The water cycle, How neural nets work"
              placeholderTextColor={palette.hint}
              value={teachTopic}
              onChangeText={setTeachTopic}
              autoFocus
              editable={!building}
              returnKeyType="go"
              onSubmitEditing={buildCourse}
            />
            <GradientButton
              title={building ? 'Building your course…' : 'Build my course'}
              grad="mint"
              onPress={buildCourse}
              loading={building}
              style={{ marginTop: space.md }}
            />
            <TouchableOpacity
              onPress={() => !building && setTeachOpen(false)}
              style={{ marginTop: space.sm, alignItems: 'center', paddingVertical: space.xs }}
            >
              <Text style={styles.teachCancel}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </KeyboardRoom>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: space.sm,
  },
  hello: { fontFamily: fonts.display, fontSize: 20, color: palette.ink, flex: 1 },
  urgent: { fontFamily: fonts.ui, fontSize: 15, color: palette.redPen, marginTop: 2 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 44,
    paddingLeft: space.md,
  },
  chipText: { fontFamily: fonts.ui, fontSize: 16, color: palette.ink },

  heroBlock: { marginTop: space.lg, marginBottom: space.sm },
  heroLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', marginTop: 2 },
  hero: { ...type.hero, fontSize: 38, lineHeight: 44 },

  card: {
    marginTop: space.lg,
    backgroundColor: palette.bg,
    borderWidth: 2,
    borderColor: palette.ink,
    borderRadius: 14,
    padding: space.lg,
    shadowColor: palette.ink,
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 4, height: 4 },
    elevation: 0,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardLabel: { fontFamily: fonts.hand, fontSize: 24, color: palette.redPen, flex: 1 },
  cardKit: { marginTop: -28, marginRight: -10 },
  cardSubject: {
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 29,
    color: palette.ink,
    marginTop: 2,
  },
  cardMeta: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: palette.inkSoft,
    marginTop: 4,
    marginBottom: space.sm,
  },
  step: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1.5,
    borderTopColor: palette.rule,
    borderStyle: 'dashed',
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
    borderColor: palette.muted,
    marginTop: 5,
  },
  dotNow: { borderColor: palette.primary, backgroundColor: palette.primary },
  stepTitle: { fontFamily: fonts.body, fontSize: 17, lineHeight: 23, color: palette.inkSoft },
  stepTitleNow: { fontFamily: fonts.displayMedium, color: palette.ink },
  stepTopic: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 19,
    color: palette.hint,
    marginTop: 1,
  },
  emptyCard: { alignItems: 'center', marginTop: space.xxl, paddingHorizontal: space.lg },
  emptyTitle: { ...type.h2, marginTop: space.md, textAlign: 'center' },

  kitRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: space.sm,
    marginTop: -6,
    marginBottom: -10,
  },
  kitAside: { textAlign: 'right', transform: [{ rotate: '-4deg' }], marginTop: 36 },

  list: { marginTop: space.sm },
  li: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 54,
    borderBottomWidth: 1.5,
    borderBottomColor: palette.rule,
    borderStyle: 'dashed',
  },
  box: {
    width: 26,
    height: 26,
    borderRadius: 6,
    borderWidth: 2.5,
    borderColor: palette.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxDone: { borderColor: palette.primary },
  liText: { flex: 1, fontFamily: fonts.body, fontSize: 18, color: palette.ink },
  liDone: {
    color: palette.inkSoft,
    textDecorationLine: 'line-through',
    textDecorationColor: palette.primary,
  },
  goalLine: {
    fontFamily: fonts.hand,
    fontSize: 22,
    color: palette.inkSoft,
    marginTop: space.sm,
    textAlign: 'center',
  },

  tabsScroll: { marginTop: space.xxl, marginHorizontal: -space.xl },
  tabs: { paddingHorizontal: space.xl, gap: space.sm },
  tab: {
    minWidth: 96,
    minHeight: 52,
    paddingHorizontal: 14,
    justifyContent: 'center',
    backgroundColor: palette.bg,
    borderWidth: 2,
    borderColor: palette.ink,
    borderTopWidth: 8,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  tabAdd: {
    minWidth: 52,
    alignItems: 'center',
    borderTopColor: palette.ink,
    borderStyle: 'dashed',
  },
  tabText: { fontFamily: fonts.display, fontSize: 15, color: palette.ink },

  shortcuts: { marginTop: space.xl },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 54,
    borderBottomWidth: 1.5,
    borderBottomColor: palette.rule,
    borderStyle: 'dashed',
  },
  lineTitle: { flex: 1, fontFamily: fonts.body, fontSize: 17, color: palette.ink },
  lineMeta: { fontFamily: fonts.body, fontSize: 15, color: palette.inkSoft },
  lineMetaOn: { fontFamily: fonts.hand, fontSize: 22, paddingRight: 5, color: palette.redPen },

  learnNew: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 52,
    marginTop: space.md,
  },
  learnNewTitle: { fontFamily: fonts.ui, fontSize: 16, color: palette.primary },
  teachHint: { ...type.caption, marginBottom: space.md, lineHeight: 19 },
  teachCancel: { fontSize: 17, fontWeight: '500', color: palette.primary },

  // Add form
  form: {
    marginTop: space.lg,
    backgroundColor: palette.bg,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: palette.ink,
    padding: space.lg,
  },
  formTitle: { ...type.h3, marginBottom: space.md },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 10,
    backgroundColor: palette.bg,
    borderWidth: 2,
    borderColor: palette.ink,
    paddingHorizontal: space.lg,
    marginBottom: space.md,
    minHeight: 52,
  },
  inputText: { fontSize: 17, color: palette.ink, flex: 1 },
  placeholderText: { fontSize: 17, color: palette.hint, flex: 1 },
  textArea: {
    borderRadius: 10,
    backgroundColor: palette.bg,
    borderWidth: 2,
    borderColor: palette.ink,
    paddingHorizontal: space.lg,
    paddingVertical: 14,
    minHeight: 76,
    marginBottom: space.md,
    color: palette.ink,
    fontSize: 17,
    textAlignVertical: 'top',
  },

  // Subjects: a plain list on the page, no boxes
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.xxl,
    marginBottom: space.sm,
  },
  sectionLabel: { ...type.h2 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 44,
    paddingLeft: space.md,
  },
  addText: { fontSize: 16, fontWeight: '600', color: palette.primary },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  rowName: { fontSize: 17, fontWeight: '500', color: palette.ink },
  rowSub: { fontSize: 13, color: palette.inkSoft, marginTop: 2 },

  empty: { paddingVertical: space.lg },
  emptySub: {
    fontSize: 15,
    color: palette.inkSoft,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: space.xs,
  },

  // Sheets
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  sheet: {
    width: '100%',
    maxHeight: '60%',
    backgroundColor: palette.bg,
    borderRadius: radius.xl,
    padding: space.sm,
    ...shadow.lift,
  },
  sheetTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.inkSoft,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  option: {
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.line,
  },
  optionText: { fontSize: 17, color: palette.ink },
});
