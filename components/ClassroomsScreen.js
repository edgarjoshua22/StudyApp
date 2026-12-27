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
import { palette, fonts, unitColor, subjectIcon, space, radius, type, shadow } from '../lib/theme';
import { GradientButton, Card, IconTile, Mascot, PressScale, FadeIn, Highlight } from './ui';
import { words } from '../lib/copy';

const SEMESTERS = ['1st Semester', '2nd Semester', 'Mid Year'];
const CURRENT_YEAR = new Date().getFullYear();
const START_YEARS = Array.from({ length: 7 }, (_, i) => CURRENT_YEAR - 1 + i);

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function greetingWord() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}
function nameFromEmail(email = '') {
  const local = (email.split('@')[0] || '').split(/[._\-+0-9]/)[0] || '';
  return local ? local.charAt(0).toUpperCase() + local.slice(1) : 'there';
}
// First word of a full name, e.g. "Edgar Joshua Hernandez" -> "Edgar".
function firstName(full = '') {
  const f = (full || '').trim().split(/\s+/)[0];
  return f ? f.charAt(0).toUpperCase() + f.slice(1) : '';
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

  useFocusEffect(useCallback(() => { fetchClassrooms(); fetchProfile(); fetchDue(); }, []));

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

  // Large title for the page, the date under it, and Kit the fox beside it.
  const today = new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' });
  const goalPct = goal ? Math.min(todayXp / goal, 1) : 0;
  const Header = (
    <FadeIn style={styles.header}>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>Today</Text>
        <Text style={styles.dateLine}>{today}</Text>
      </View>
      <Mascot size={60} mood={goal && todayXp >= goal ? 'cheer' : 'idle'} />
    </FadeIn>
  );

  // Today's goal, marked with the highlighter as far as you've got.
  const TodayCard = (
    <FadeIn delay={60}>
      <View style={styles.todayCard}>
        <Highlight progress={goal ? Math.max(goalPct, 0.06) : 1} color={palette.highlight} delay={350}>
          <Text style={styles.goalText}>
            {goal ? `${todayXp} of ${goal} XP` : `${todayXp} XP`}
          </Text>
        </Highlight>
        <Text style={styles.goalSub}>
          {!goal ? 'earned today'
            : todayXp >= goal ? `Daily goal done, ${firstName(profile?.full_name) || 'nice work'}`
            : `${goal - todayXp} XP to go for today's goal`}
        </Text>
        <View style={styles.statRow}>
          <View style={styles.stat}>
            <Ionicons name="flame" size={18} color={palette.orange} />
            <Text style={styles.statValue}>{streak}</Text>
            <Text style={styles.statLabel}>{streak === 1 ? 'day streak' : 'day streak'}</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.stat}>
            <Ionicons name="star" size={17} color={palette.primary} />
            <Text style={styles.statValue}>{xp.toLocaleString('en-PH')}</Text>
            <Text style={styles.statLabel}>XP in total</Text>
          </View>
        </View>
      </View>
    </FadeIn>
  );

  const recent = classrooms[0];
  const Today = recent ? (
    <FadeIn delay={120} style={styles.todayBlock}>
      <Card onPress={() => navigation.navigate('LessonPath', { classroom: recent })} style={styles.continue}
        accessibilityLabel={`Continue ${recent.name}`}>
        <IconTile name={subjectIcon(recent.name)} color={palette.white} tint={unitColor(0).main} size={48} />
        <View style={{ flex: 1 }}>
          <Text style={styles.continueTitle} numberOfLines={1}>{recent.name}</Text>
          <Text style={styles.continueSub}>Continue your path</Text>
        </View>
        <View style={styles.playBtn}><Ionicons name="play" size={18} color={palette.white} style={{ marginLeft: 2 }} /></View>
      </Card>

      <View style={styles.teaserRow}>
        <Card style={styles.teaser} onPress={dueCount > 0 ? () => navigation.navigate('Flashcards') : undefined}>
          <IconTile name="albums-outline" size={36} />
          <Text style={styles.teaserTitle}>Review cards</Text>
          <Text style={styles.teaserSub}>{dueCount > 0 ? `${dueCount} due now` : 'Nothing due'}</Text>
        </Card>
        <Card style={styles.teaser} onPress={() => navigation.navigate('KnowledgeMap', { classroom: recent })}>
          <IconTile name="git-network-outline" size={36} />
          <Text style={styles.teaserTitle}>Knowledge map</Text>
          <Text style={styles.teaserSub}>What you know so far</Text>
        </Card>
      </View>
    </FadeIn>
  ) : null;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <FlatList
        data={classrooms}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: space.xl, paddingBottom: 140 }}
        ListHeaderComponent={
          <View>
            {Header}
            {TodayCard}
            {!showForm ? Today : null}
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
                  placeholder="Your goal — e.g. ace the finals, build intuition" placeholderTextColor={palette.hint}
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
                <GradientButton
                  title={isPathfinder ? 'Save topic' : 'Save subject'}
                  onPress={addClassroom}
                  loading={loading}
                  style={{ marginTop: space.xs }}
                />
              </View>
            ) : null}
            {classrooms.length > 0 ? (
              <View style={styles.sectionRow}>
                <Text style={styles.sectionLabel}>Your {w.units}</Text>
                <Text style={styles.sectionCount}>{classrooms.length}</Text>
              </View>
            ) : null}
          </View>
        }
        ListFooterComponent={
          <FadeIn delay={240}>
              <Card onPress={() => setTeachOpen(true)} style={styles.learnNew}>
                <IconTile name="add" size={36} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.learnNewTitle}>Learn a topic without handouts</Text>
                  <Text style={styles.learnNewSub}>Type any topic and get a short course</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={palette.hint} />
              </Card>
            </FadeIn>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Mascot size={72} />
            <Text style={styles.emptyText}>No {w.units} yet</Text>
            <Text style={styles.emptySub}>{w.addFirst}</Text>
          </View>
        }
        renderItem={({ item, index }) => {
          const c = unitColor(index);
          const first = index === 0, last = index === classrooms.length - 1;
          return (
            <PressScale scaleTo={0.98}
              onPress={() => navigation.navigate('ClassroomDetail', { classroom: item })}
              style={[styles.row, first && styles.rowFirst, last && styles.rowLast]}>
              <IconTile name={subjectIcon(item.name)} color={c.dark} tint={c.soft} size={40} />
              <View style={[styles.rowBody, !last && styles.rowDivider]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName} numberOfLines={1}>{item.name}</Text>
                  {item.semester ? <Text style={styles.rowSub} numberOfLines={1}>{item.semester}</Text> : null}
                </View>
                <Ionicons name="chevron-forward" size={18} color={palette.hint} />
              </View>
            </PressScale>
          );
        }}
      />
      <PressScale style={styles.fab} onPress={() => setShowForm((v) => !v)} scaleTo={0.9}>
        <Ionicons name={showForm ? 'close' : 'add'} size={30} color={palette.white} />
      </PressScale>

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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bgSoft },

  header: { flexDirection: 'row', alignItems: 'flex-end', marginTop: space.md, marginBottom: space.xl },
  title: { ...type.display, fontSize: 36 },
  dateLine: { fontSize: 15, color: palette.inkSoft, marginTop: 2 },

  todayCard: { backgroundColor: palette.bg, borderRadius: radius.lg, padding: space.xl, marginBottom: space.lg, ...shadow.card },
  goalText: { fontFamily: fonts.display, fontSize: 30, color: palette.ink, paddingHorizontal: 2 },
  goalSub: { fontSize: 15, color: palette.inkSoft, marginTop: 6 },
  statRow: { flexDirection: 'row', alignItems: 'center', marginTop: space.xl, paddingTop: space.lg,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.lockedNodeDk },
  stat: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  statDivider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: palette.lockedNodeDk, marginHorizontal: space.md },
  statValue: { fontFamily: fonts.display, fontSize: 20, color: palette.ink },
  statLabel: { fontSize: 13, color: palette.inkSoft },

  todayBlock: { marginBottom: space.xxl },
  continue: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg },
  continueTitle: { fontSize: 17, fontWeight: '600', color: palette.ink },
  continueSub: { fontSize: 14, color: palette.inkSoft, marginTop: 2 },
  playBtn: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: palette.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  teaserRow: { flexDirection: 'row', gap: space.md, marginTop: space.md },
  teaser: { flex: 1, padding: space.lg, gap: 2 },
  teaserTitle: { fontSize: 16, fontWeight: '600', color: palette.ink, marginTop: space.md },
  teaserSub: { fontSize: 13, color: palette.inkSoft },

  learnNew: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, marginTop: space.md },
  learnNewTitle: { fontSize: 16, fontWeight: '600', color: palette.ink },
  learnNewSub: { fontSize: 13, color: palette.inkSoft, marginTop: 2 },
  teachHint: { ...type.caption, marginBottom: space.md, lineHeight: 19 },
  teachCancel: { fontSize: 17, fontWeight: '500', color: palette.primary },

  // Add form
  form: { marginBottom: space.lg, backgroundColor: palette.bg, borderRadius: radius.lg, padding: space.lg, ...shadow.card },
  formTitle: { ...type.h3, marginBottom: space.md },
  input: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderRadius: radius.md, backgroundColor: palette.lineSoft,
    paddingHorizontal: space.lg, marginBottom: space.md, minHeight: 52,
  },
  inputText: { fontSize: 17, color: palette.ink, flex: 1 },
  placeholderText: { fontSize: 17, color: palette.hint, flex: 1 },
  textArea: {
    borderRadius: radius.md, backgroundColor: palette.lineSoft,
    paddingHorizontal: space.lg, paddingVertical: 14, minHeight: 76, marginBottom: space.md,
    color: palette.ink, fontSize: 17, textAlignVertical: 'top',
  },

  // Subjects: one grouped list, like iOS Settings
  sectionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: space.md, paddingHorizontal: space.xs },
  sectionLabel: { ...type.h2 },
  sectionCount: { fontSize: 15, fontWeight: '600', color: palette.inkSoft },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: palette.bg, paddingLeft: space.lg },
  rowFirst: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, marginTop: space.sm },
  rowLast: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingRight: space.lg },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  rowName: { fontSize: 17, fontWeight: '500', color: palette.ink },
  rowSub: { fontSize: 13, color: palette.inkSoft, marginTop: 2 },

  empty: { alignItems: 'center', marginTop: 40, paddingHorizontal: 30, gap: space.sm },
  emptyText: { ...type.h2, marginTop: space.md },
  emptySub: { fontSize: 15, color: palette.inkSoft, textAlign: 'center', lineHeight: 22 },

  fab: {
    position: 'absolute', right: 22, bottom: 22, width: 60, height: 60, borderRadius: 30,
    backgroundColor: palette.primary, justifyContent: 'center', alignItems: 'center', ...shadow.lift,
  },

  // Sheets
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  sheet: { width: '100%', maxHeight: '60%', backgroundColor: palette.bg, borderRadius: radius.xl, padding: space.sm, ...shadow.lift },
  sheetTitle: { fontSize: 13, fontWeight: '600', color: palette.inkSoft, paddingHorizontal: 18, paddingVertical: 10 },
  option: { paddingVertical: 16, paddingHorizontal: 18, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line },
  optionText: { fontSize: 17, color: palette.ink },
});
