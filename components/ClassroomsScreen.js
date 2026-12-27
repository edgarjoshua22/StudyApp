import React, { useState, useCallback } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList, StyleSheet,
  Alert, ActivityIndicator, Modal, ScrollView,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { apiFetch } from '../lib/api';
import { palette, fonts, subjectIcon, space, radius, type, shadow } from '../lib/theme';
import { GradientButton, KitStroll, KitNote, Paper, Circled, PressScale, FadeIn, Highlight } from './ui';
import { words } from '../lib/copy';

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
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((new Date(y, m - 1, d) - t) / 86400000);
}
// "EE 155: Signals and Systems" -> "EE 155"; long plain names get trimmed.
function shortName(n = '') {
  const head = n.split(':')[0].trim();
  return head.length > 22 ? head.slice(0, 20).trim() + '…' : head;
}

function Dropdown({ placeholder, value, options, onSelect }) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <TouchableOpacity style={styles.input} onPress={() => setOpen(true)} activeOpacity={0.7}>
        <Text style={value ? styles.inputText : styles.placeholderText}>{value || placeholder}</Text>
        <Ionicons name="chevron-down" size={20} color={palette.hint} />
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={() => setOpen(false)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{placeholder}</Text>
            <ScrollView>
              {options.map((opt) => (
                <TouchableOpacity key={opt.value} style={styles.option}
                  onPress={() => { onSelect(opt.value); setOpen(false); }}>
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
  const [steps, setSteps] = useState([]);   // today's page: last done + next two
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);

  // Phase 4: "teach me anything" — build a zero-content AI course from a typed topic.
  const [teachOpen, setTeachOpen] = useState(false);
  const [teachTopic, setTeachTopic] = useState('');
  const [building, setBuilding] = useState(false);

  const isPathfinder = profile?.user_type === 'pathfinder';
  const w = words(profile?.user_type);

  async function buildCourse() {
    const topic = teachTopic.trim();
    if (!topic || building) return;
    setBuilding(true);
    try {
      const res = await apiFetch(`/teach-me?topic=${encodeURIComponent(topic)}`, { method: 'POST' });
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

  useFocusEffect(useCallback(() => { fetchClassrooms(); fetchProfile(); fetchDue(); fetchExam(); }, []));

  // The nearest exam from today on, across all subjects (RLS: own rows only).
  async function fetchExam() {
    const { data } = await supabase
      .from('exams').select('id,name,exam_date,classroom_id')
      .gte('exam_date', localToday()).order('exam_date', { ascending: true }).limit(1);
    setNextExam((data && data[0]) || null);
  }

  // The last stop done and the next two on this subject's path.
  async function fetchSteps(cid) {
    const { data: lessons } = await supabase.from('lessons').select('id,title,kind,topic_id')
      .eq('classroom_id', cid).order('unit_order', { ascending: true }).order('lesson_order', { ascending: true });
    const stops = (lessons || []).filter((l) => l.kind === 'lesson' || l.kind === 'review');
    if (!stops.length) { setSteps([]); return; }
    const { data: prog } = await supabase.from('lesson_progress').select('lesson_id').eq('user_id', session.user.id);
    const done = new Set((prog || []).map((p) => p.lesson_id));
    const tids = [...new Set(stops.map((l) => l.topic_id).filter(Boolean))];
    const { data: tps } = tids.length ? await supabase.from('topics').select('id,name').in('id', tids) : { data: [] };
    const tname = Object.fromEntries((tps || []).map((t) => [t.id, t.name]));
    let i = stops.findIndex((l) => !done.has(l.id));
    if (i < 0) i = stops.length;
    const pick = stops.slice(Math.max(0, i - 1), i + 2);
    setSteps(pick.map((l) => ({
      id: l.id, done: done.has(l.id),
      label: l.kind === 'review' ? `${tname[l.topic_id] || 'Topic'} quiz` : `${tname[l.topic_id] || l.title}${tname[l.topic_id] ? `, ${l.title.toLowerCase()}` : ''}`,
    })));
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
      .from('classrooms').select('*').order('created_at', { ascending: false });
    if (error) Alert.alert('Could not load classrooms', error.message);
    else setClassrooms(data);
  }

  async function fetchProfile() {
    const { data } = await supabase
      .from('profiles')
      .select('xp,daily_xp,daily_xp_date,daily_goal,current_streak,user_type,full_name')
      .eq('id', session.user.id).maybeSingle();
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
    const fullSemester = (!isPathfinder && semester && startYear)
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
      setName(''); setDescription(''); setClassGoal(''); setSemester(''); setStartYear(null);
      setShowForm(false); fetchClassrooms();
    }
    setLoading(false);
  }

  const streak = profile?.current_streak || 0;
  const xp = profile?.xp || 0;
  const goal = profile?.daily_goal || 0;
  const todayXp = profile?.daily_xp_date === localToday() ? (profile?.daily_xp || 0) : 0;
  const goalDone = goal > 0 && todayXp >= goal;
  const name1 = firstName(profile?.full_name);

  // The one thing that matters today, said plainly: the next exam if there is
  // one, otherwise today's goal. This is the only loud line on the screen.
  const examClass = nextExam && classrooms.find((c) => c.id === nextExam.classroom_id);
  const recent = examClass || classrooms[0];
  React.useEffect(() => { if (recent?.id) fetchSteps(recent.id); }, [recent?.id]);
  const days = nextExam ? daysUntil(nextExam.exam_date) : null;
  const headline = nextExam
    ? (days <= 0 ? `${nextExam.name} is today.` : days === 1 ? `${nextExam.name} is tomorrow.` : `${nextExam.name} in\u00a0${days}\u00a0days.`)
    : goalDone ? `Goal done${name1 ? `, ${name1}` : ''}.`
    : recent ? 'Pick up where you left off.' : 'Start with one subject.';
  const subline = nextExam
    ? (days <= 1 ? 'A quick review now beats a long night later.' : `A short lesson today keeps ${shortName(recent?.name).replace(/ /g, '\u00a0')} on track.`)
    : goalDone ? 'Anything more today is a bonus.'
    : recent ? `${goal ? goal - todayXp : 10} XP to today's goal.` : 'Add a subject and your first handout. Kit does the rest.';

  const examWords = nextExam ? (days <= 0 ? 'is today.' : days === 1 ? 'is tomorrow.' : null) : null;
  const kitAside = nextExam ? 'one a day\nand you\'re set' : steps.length ? 'start here' : 'add a subject\nto begin';

  return (
    <View style={styles.container}>
      <Paper />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: 80 }}>
          <View style={styles.topBar}>
            <Text style={styles.topSubject} numberOfLines={1}>{recent ? shortName(recent.name) : 'StudyApp'}</Text>
            <PressScale style={styles.chip} onPress={() => navigation.navigate('Streak')} accessibilityLabel={`${streak} day streak`}>
              <Ionicons name="flame" size={17} color={palette.orange} />
              <Text style={styles.chipText}>{streak} {streak === 1 ? 'day' : 'days'}</Text>
            </PressScale>
          </View>

          {/* The headline: the exam circled in red pen, the time left highlighted. */}
          <FadeIn style={styles.heroBlock}>
            {nextExam ? (
              <>
                <Circled><Text style={styles.hero} accessibilityRole="header">{nextExam.name}</Text></Circled>
                <View style={styles.heroLine}>
                  {examWords ? <Text style={styles.hero}>{examWords}</Text> : (
                    <>
                      <Text style={styles.hero}>in </Text>
                      <Highlight progress={1} color={palette.highlight} delay={500}>
                        <Text style={styles.hero}>{days} days</Text>
                      </Highlight>
                      <Text style={styles.hero}>.</Text>
                    </>
                  )}
                </View>
              </>
            ) : <Text style={styles.hero} accessibilityRole="header">{headline}</Text>}
          </FadeIn>

          <View style={styles.kitRow}>
            <KitNote style={styles.kitAside}>{kitAside} →</KitNote>
            <KitStroll size={112} tilt={-6} mood={goalDone ? 'cheer' : 'idle'} />
          </View>

          {/* Today's page: last thing done, then what's next. */}
          {steps.length ? (
            <View style={styles.list}>
              {steps.map((st) => (
                <View key={st.id} style={styles.li} accessible accessibilityLabel={`${st.label}${st.done ? ', done' : ''}`}>
                  <View style={[styles.box, st.done && styles.boxDone]}>
                    {st.done ? <Ionicons name="checkmark" size={20} color={palette.primary} style={{ marginTop: -2 }} /> : null}
                  </View>
                  <Text style={[styles.liText, st.done && styles.liDone]} numberOfLines={1}>{st.label}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {recent ? (
            <GradientButton
              title={steps.some((x) => !x.done) ? 'Start lesson' : `Open ${shortName(recent.name)}`}
              onPress={() => navigation.navigate('LessonPath', { classroom: recent })}
              style={{ marginTop: space.xl }}
              accessibilityLabel={`Start the next lesson in ${recent.name}`}
            />
          ) : null}
          {recent && goal ? (
            <Text style={styles.goalLine}>{todayXp} of {goal} XP today</Text>
          ) : null}

          {/* Subjects are index-card tabs. */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll} contentContainerStyle={styles.tabs}>
            {classrooms.map((c, i) => (
              <PressScale key={c.id} scaleTo={0.96} onPress={() => navigation.navigate('ClassroomDetail', { classroom: c })}
                style={[styles.tab, { borderTopColor: TAB_COLORS[i % TAB_COLORS.length] }]} accessibilityLabel={c.name}>
                <Text style={styles.tabText} numberOfLines={1}>{shortName(c.name)}</Text>
              </PressScale>
            ))}
            <PressScale scaleTo={0.96} onPress={() => setShowForm((v) => !v)} style={[styles.tab, styles.tabAdd]}
              accessibilityLabel={showForm ? 'Close' : `Add a ${isPathfinder ? 'topic' : 'subject'}`}>
              <Ionicons name={showForm ? 'close' : 'add'} size={20} color={palette.primary} />
            </PressScale>
          </ScrollView>

          {showForm ? (
            <View style={styles.form}>
              <Text style={styles.formTitle}>New {isPathfinder ? 'topic' : 'subject'}</Text>
              <TextInput style={[styles.input, styles.inputText]}
                placeholder={isPathfinder ? 'Topic name (e.g. Astrophysics)' : 'Subject name (e.g. Calculus)'}
                placeholderTextColor={palette.hint}
                value={name} onChangeText={setName} />
              <TextInput style={styles.textArea}
                placeholder="What's this about? (topics & scope)" placeholderTextColor={palette.hint}
                value={description} onChangeText={setDescription} multiline />
              <TextInput style={styles.textArea}
                placeholder="Your goal, e.g. ace the finals" placeholderTextColor={palette.hint}
                value={classGoal} onChangeText={setClassGoal} multiline />
              {!isPathfinder && (
                <>
                  <Dropdown placeholder="Select semester" value={semester}
                    options={SEMESTERS.map((s) => ({ label: s, value: s }))} onSelect={setSemester} />
                  <Dropdown placeholder="Select academic year"
                    value={startYear ? `AY ${startYear}-${startYear + 1}` : ''}
                    options={START_YEARS.map((y) => ({ label: `${y}-${y + 1}`, value: y }))}
                    onSelect={setStartYear} />
                </>
              )}
              <GradientButton title={isPathfinder ? 'Save topic' : 'Save subject'} onPress={addClassroom} loading={loading} style={{ marginTop: space.xs }} />
            </View>
          ) : null}

          {recent ? (
            <View style={styles.shortcuts}>
              <PressScale scaleTo={0.98} style={styles.line}
                onPress={dueCount > 0 ? () => navigation.navigate('Flashcards') : undefined}
                accessibilityLabel={`Review cards, ${dueCount} due`}>
                <Ionicons name="albums-outline" size={22} color={palette.ink} />
                <Text style={styles.lineTitle}>Review cards</Text>
                <Text style={[styles.lineMeta, dueCount > 0 && styles.lineMetaOn]}>{dueCount > 0 ? `${dueCount} due` : 'All caught up'}</Text>
              </PressScale>
              <PressScale scaleTo={0.98} style={styles.line}
                onPress={() => navigation.navigate('KnowledgeMap', { classroom: recent })}>
                <Ionicons name="git-network-outline" size={22} color={palette.ink} />
                <Text style={styles.lineTitle}>What you know</Text>
                <Text style={styles.lineMeta}>Map</Text>
              </PressScale>
            </View>
          ) : null}

          <TouchableOpacity onPress={() => setTeachOpen(true)} style={styles.learnNew} accessibilityRole="button">
            <Ionicons name="sparkles-outline" size={20} color={palette.primary} />
            <Text style={styles.learnNewTitle}>Learn a topic without handouts</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>

      {/* Phase 4: "teach me anything" topic sheet */}
      <Modal visible={teachOpen} transparent animationType="fade" onRequestClose={() => !building && setTeachOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Learn something new</Text>
            <Text style={styles.teachHint}>What do you want to learn? I'll build a short course and teach it — no upload needed.</Text>
            <TextInput
              style={[styles.input, styles.inputText]}
              placeholder="e.g. The water cycle, How neural nets work"
              placeholderTextColor={palette.hint}
              value={teachTopic} onChangeText={setTeachTopic}
              autoFocus editable={!building} returnKeyType="go" onSubmitEditing={buildCourse}
            />
            <GradientButton
              title={building ? 'Building your course…' : 'Build my course'}
              grad="mint" onPress={buildCourse} loading={building}
              style={{ marginTop: space.md }}
            />
            <TouchableOpacity onPress={() => !building && setTeachOpen(false)}
              style={{ marginTop: space.sm, alignItems: 'center', paddingVertical: space.xs }}>
              <Text style={styles.teachCancel}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bg },

  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: space.sm },
  topSubject: { fontFamily: fonts.display, fontSize: 17, color: palette.ink, flex: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44, paddingLeft: space.md },
  chipText: { fontFamily: fonts.ui, fontSize: 16, color: palette.ink },

  heroBlock: { marginTop: space.xl },
  heroLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', marginTop: 2 },
  hero: { ...type.hero, fontSize: 44, lineHeight: 50 },

  kitRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: space.sm, marginTop: -6, marginBottom: -10 },
  kitAside: { textAlign: 'right', transform: [{ rotate: '-4deg' }], marginTop: 36 },

  list: { marginTop: space.sm },
  li: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54,
    borderBottomWidth: 1.5, borderBottomColor: '#C9D3EA', borderStyle: 'dashed' },
  box: { width: 26, height: 26, borderRadius: 6, borderWidth: 2.5, borderColor: palette.ink, alignItems: 'center', justifyContent: 'center' },
  boxDone: { borderColor: palette.primary },
  liText: { flex: 1, fontFamily: fonts.body, fontSize: 18, color: palette.ink },
  liDone: { color: palette.inkSoft, textDecorationLine: 'line-through', textDecorationColor: palette.primary },
  goalLine: { fontFamily: fonts.hand, fontSize: 22, color: palette.inkSoft, marginTop: space.md, textAlign: 'center' },

  tabsScroll: { marginTop: space.xxl, marginHorizontal: -space.xl },
  tabs: { paddingHorizontal: space.xl, gap: space.sm },
  tab: { minWidth: 96, minHeight: 52, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: palette.bg,
    borderWidth: 2, borderColor: palette.ink, borderTopWidth: 8, borderTopLeftRadius: 12, borderTopRightRadius: 12, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 },
  tabAdd: { minWidth: 52, alignItems: 'center', borderTopColor: palette.ink, borderStyle: 'dashed' },
  tabText: { fontFamily: fonts.display, fontSize: 15, color: palette.ink },

  shortcuts: { marginTop: space.xl },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 54, borderBottomWidth: 1.5, borderBottomColor: '#C9D3EA', borderStyle: 'dashed' },
  lineTitle: { flex: 1, fontFamily: fonts.body, fontSize: 17, color: palette.ink },
  lineMeta: { fontFamily: fonts.body, fontSize: 15, color: palette.inkSoft },
  lineMetaOn: { fontFamily: fonts.hand, fontSize: 22, color: palette.redPen },

  learnNew: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 52, marginTop: space.md },
  learnNewTitle: { fontFamily: fonts.ui, fontSize: 16, color: palette.primary },
  teachHint: { ...type.caption, marginBottom: space.md, lineHeight: 19 },
  teachCancel: { fontSize: 17, fontWeight: '500', color: palette.primary },

  // Add form
  form: { marginTop: space.lg, backgroundColor: palette.bg, borderRadius: 12, borderWidth: 2, borderColor: palette.ink, padding: space.lg },
  formTitle: { ...type.h3, marginBottom: space.md },
  input: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderRadius: 10, backgroundColor: palette.bgSoft,
    paddingHorizontal: space.lg, marginBottom: space.md, minHeight: 52,
  },
  inputText: { fontSize: 17, color: palette.ink, flex: 1 },
  placeholderText: { fontSize: 17, color: palette.hint, flex: 1 },
  textArea: {
    borderRadius: 10, backgroundColor: palette.bgSoft,
    paddingHorizontal: space.lg, paddingVertical: 14, minHeight: 76, marginBottom: space.md,
    color: palette.ink, fontSize: 17, textAlignVertical: 'top',
  },

  // Subjects: a plain list on the page, no boxes
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xxxl, marginBottom: space.xs },
  sectionLabel: { ...type.h2 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 44, paddingLeft: space.md },
  addText: { fontSize: 16, fontWeight: '600', color: palette.primary },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  rowName: { fontSize: 17, fontWeight: '500', color: palette.ink },
  rowSub: { fontSize: 13, color: palette.inkSoft, marginTop: 2 },

  empty: { paddingVertical: space.lg },
  emptySub: { fontSize: 15, color: palette.inkSoft, lineHeight: 22 },

  // Sheets
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  sheet: { width: '100%', maxHeight: '60%', backgroundColor: palette.bg, borderRadius: radius.xl, padding: space.sm, ...shadow.lift },
  sheetTitle: { fontSize: 13, fontWeight: '600', color: palette.inkSoft, paddingHorizontal: 18, paddingVertical: 10 },
  option: { paddingVertical: 16, paddingHorizontal: 18, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line },
  optionText: { fontSize: 17, color: palette.ink },
});
