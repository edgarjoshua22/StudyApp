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
import { palette, unitColor, subjectEmoji, space, radius, type, shadow, solid } from '../lib/theme';
import { GradientButton } from './ui';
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

function StatChip({ icon, value, label }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.chipValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={styles.chipLabel} numberOfLines={1}>{icon} {label}</Text>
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

  const Hero = (
    // A sheet of yellow pad paper: blue ruled lines, red margin, a bit of tape.
    <View style={styles.hero}>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <View key={i} style={[styles.padRule, { top: 46 + i * 28 }]} />
      ))}
      <View style={styles.padMargin} />
      <View style={styles.tape} />
      <Text style={styles.heroOverline}>{greetingWord()},</Text>
      <Text style={styles.heroName}>
        {firstName(profile?.full_name) || nameFromEmail(session.user.email)}
      </Text>
      <Text style={styles.heroSub}>{w.heroSub}</Text>
      <View style={styles.chipRow}>
        <StatChip icon="🔥" value={streak} label="streak" />
        <StatChip icon="⚡" value={xp} label="XP" />
        <StatChip icon="🎯" value={goal ? `${todayXp}/${goal}` : todayXp} label="today" />
      </View>
    </View>
  );

  // "Today" hub: one real action (jump back into your most recent path) plus
  // teasers for methods landing in later phases (Phase 2 review, Phase 4 learn-new).
  const recent = classrooms[0];
  const Today = recent ? (
    <View style={styles.today}>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => navigation.navigate('LessonPath', { classroom: recent })}
      >
        <View style={styles.continue}>
          <View style={styles.continueIcon}><Text style={{ fontSize: 26 }}>{subjectEmoji(recent.name)}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.continueOverline}>Pick up where you left off</Text>
            <Text style={styles.continueTitle} numberOfLines={1}>{recent.name}</Text>
          </View>
          <View style={styles.continueGo}><Ionicons name="play" size={20} color={palette.ink} /></View>
        </View>
      </TouchableOpacity>

      <View style={styles.teaserRow}>
        {dueCount > 0 ? (
          <TouchableOpacity style={[styles.teaser, styles.teaserLive]} activeOpacity={0.85}
            onPress={() => navigation.navigate('Flashcards')}>
            <Text style={styles.teaserEmoji}>🔁</Text>
            <Text style={styles.teaserTitle}>Review</Text>
            <View style={styles.duePill}><Text style={styles.dueText}>{dueCount} due</Text></View>
          </TouchableOpacity>
        ) : (
          <View style={styles.teaser}>
            <Text style={styles.teaserEmoji}>🔁</Text>
            <Text style={styles.teaserTitle}>Review</Text>
            <View style={styles.soonPill}><Text style={styles.soonText}>All done</Text></View>
          </View>
        )}
        <TouchableOpacity style={[styles.teaser, styles.teaserMap]} activeOpacity={0.85}
          onPress={() => navigation.navigate('KnowledgeMap', { classroom: recent })}>
          <Text style={styles.teaserEmoji}>🗺️</Text>
          <Text style={styles.teaserTitle}>Knowledge map</Text>
          <View style={styles.mapPill}><Text style={styles.mapText}>What you know</Text></View>
        </TouchableOpacity>
      </View>
    </View>
  ) : null;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <FlatList
        data={classrooms}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: space.xl, paddingBottom: 140 }}
        ListHeaderComponent={
          <View>
            {Hero}
            <TouchableOpacity activeOpacity={0.9} onPress={() => setTeachOpen(true)}>
              <View style={styles.learnNew}>
                <Text style={styles.learnNewEmoji}>✨</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.learnNewTitle}>Learn something new</Text>
                  <Text style={styles.learnNewSub}>Type any topic and get a mini-course. No upload needed.</Text>
                </View>
                <Ionicons name="chevron-forward" size={22} color={palette.ink} />
              </View>
            </TouchableOpacity>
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
                  title={isPathfinder ? 'Save Topic' : 'Save Subject'}
                  onPress={addClassroom}
                  loading={loading}
                  style={{ marginTop: space.xs }}
                />
              </View>
            ) : null}
            {classrooms.length > 0 ? (
              <View style={styles.sectionRow}>
                <View>
                  <View style={styles.swash} />
                  <Text style={styles.sectionLabel}>Your {w.units}</Text>
                </View>
                <Text style={styles.sectionCount}>{classrooms.length}</Text>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyEmoji}>📚</Text>
            <Text style={styles.emptyText}>No {w.units} yet</Text>
            <Text style={styles.emptySub}>{w.addFirst}</Text>
          </View>
        }
        renderItem={({ item, index }) => {
          const c = unitColor(index);
          return (
            <TouchableOpacity style={styles.card} activeOpacity={0.85}
              onPress={() => navigation.navigate('ClassroomDetail', { classroom: item })}>
              <View style={[styles.cardIcon, { backgroundColor: c.soft }]}>
                <Text style={styles.cardEmoji}>{subjectEmoji(item.name)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardName} numberOfLines={1}>{item.name}</Text>
                <Text style={styles.cardSemester} numberOfLines={1}>{item.semester}</Text>
              </View>
              <View style={styles.cardArrow}>
                <Ionicons name="chevron-forward" size={20} color={palette.ink} />
              </View>
            </TouchableOpacity>
          );
        }}
      />
      <TouchableOpacity style={styles.fab} onPress={() => setShowForm((v) => !v)} activeOpacity={0.85}>
        <Ionicons name={showForm ? 'close' : 'add'} size={32} color={palette.ink} />
      </TouchableOpacity>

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

  // Hero: yellow pad page
  hero: {
    backgroundColor: palette.pad, borderRadius: radius.md, padding: space.xl, paddingLeft: 40,
    marginBottom: space.xl, marginTop: space.sm, overflow: 'hidden', ...shadow.card,
    transform: [{ rotate: '-0.6deg' }],
  },
  padRule: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: palette.padLine, opacity: 0.7 },
  padMargin: { position: 'absolute', top: 0, bottom: 0, left: 26, width: 2, backgroundColor: palette.padMargin },
  tape: {
    position: 'absolute', top: -6, right: 34, width: 70, height: 22,
    backgroundColor: 'rgba(214,196,150,0.55)', transform: [{ rotate: '4deg' }],
  },
  heroOverline: { color: palette.inkSoft, fontSize: 16, fontWeight: '700' },
  heroName: { color: palette.ink, fontSize: 34, fontWeight: '900', letterSpacing: -0.8, marginTop: 0 },
  heroSub: { color: palette.ink, fontSize: 15, fontWeight: '600', marginTop: 2, marginBottom: space.lg },

  // "Learn something new" card + topic sheet
  learnNew: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: palette.greenSoft,
    borderRadius: radius.lg, padding: space.lg, marginBottom: space.xl, ...shadow.card,
  },
  learnNewEmoji: { fontSize: 28 },
  learnNewTitle: { color: palette.ink, fontSize: 17, fontWeight: '900' },
  learnNewSub: { color: palette.inkSoft, fontSize: 13, fontWeight: '600', marginTop: 2 },
  teachHint: { ...type.caption, marginBottom: space.md, lineHeight: 19 },
  teachCancel: { ...type.label, color: palette.inkSoft },
  chipRow: { flexDirection: 'row', gap: space.sm },
  chip: {
    flex: 1, backgroundColor: palette.bg, borderRadius: radius.sm, borderWidth: 2, borderColor: palette.ink,
    paddingVertical: 6, paddingHorizontal: 8,
  },
  chipValue: { color: palette.ink, fontSize: 20, fontWeight: '900' },
  chipLabel: { color: palette.inkSoft, fontSize: 11, fontWeight: '700' },

  // Today hub
  today: { marginBottom: space.xl },
  continue: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: palette.primary,
    borderRadius: radius.lg, padding: space.lg, ...shadow.card,
  },
  continueIcon: {
    width: 48, height: 48, borderRadius: radius.sm, backgroundColor: palette.bg,
    borderWidth: 2, borderColor: palette.ink, justifyContent: 'center', alignItems: 'center',
  },
  continueOverline: { color: palette.primarySoft, fontSize: 13, fontWeight: '700' },
  continueTitle: { color: palette.white, fontSize: 19, fontWeight: '900', marginTop: 1 },
  continueGo: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: palette.highlight,
    borderWidth: 2, borderColor: palette.ink, alignItems: 'center', justifyContent: 'center',
  },
  teaserRow: { flexDirection: 'row', gap: space.md, marginTop: space.md },
  teaser: {
    flex: 1, backgroundColor: palette.bg, borderRadius: radius.lg, padding: space.md,
    alignItems: 'center', gap: 4, ...shadow.card,
  },
  teaserEmoji: { fontSize: 26 },
  teaserTitle: { fontSize: 14, fontWeight: '900', color: palette.ink },
  soonPill: { backgroundColor: palette.lineSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, marginTop: 2 },
  soonText: { fontSize: 11, fontWeight: '700', color: palette.inkSoft },
  teaserLive: { backgroundColor: palette.greenSoft },
  teaserMap: { backgroundColor: palette.blueSoft },
  mapPill: { backgroundColor: palette.bg, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, marginTop: 2 },
  mapText: { fontSize: 11, fontWeight: '700', color: palette.ink },
  duePill: { backgroundColor: palette.bg, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, marginTop: 2 },
  dueText: { fontSize: 11, fontWeight: '800', color: palette.greenDark },

  // Add form
  form: { marginBottom: space.lg, backgroundColor: palette.bg, borderRadius: radius.lg, padding: space.lg, ...shadow.card },
  formTitle: { ...type.h3, marginBottom: space.md },
  input: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderWidth: 2, borderColor: palette.ink, borderRadius: radius.md,
    paddingHorizontal: space.lg, marginBottom: space.md, minHeight: 56, backgroundColor: palette.bg,
  },
  inputText: { fontSize: 16, color: palette.ink, flex: 1 },
  placeholderText: { fontSize: 16, color: palette.hint, flex: 1 },
  textArea: {
    borderWidth: 2, borderColor: palette.ink, borderRadius: radius.md,
    paddingHorizontal: space.lg, paddingVertical: 14, minHeight: 76, marginBottom: space.md,
    backgroundColor: palette.bg, color: palette.ink, fontSize: 16, textAlignVertical: 'top',
  },
  saveButton: { ...solid(palette.green, palette.greenDark, radius.md), paddingVertical: 16, marginTop: space.xs },
  saveButtonText: { color: palette.white, fontSize: 16, fontWeight: '800', textAlign: 'center', letterSpacing: 0.5 },

  // Section label
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md, marginLeft: space.xs },
  sectionLabel: { fontSize: 20, fontWeight: '900', color: palette.ink, letterSpacing: -0.2 },
  sectionCount: { fontSize: 15, fontWeight: '800', color: palette.inkSoft },
  swash: {
    position: 'absolute', left: -4, right: -6, bottom: 1, height: 11,
    backgroundColor: palette.highlight, borderRadius: 3, transform: [{ rotate: '-1deg' }],
  },

  // Classroom card
  card: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: palette.bg,
    borderRadius: radius.lg, padding: space.md, paddingRight: space.lg, marginBottom: space.md,
    overflow: 'hidden', ...shadow.card,
  },
  cardIcon: {
    width: 54, height: 54, borderRadius: radius.sm, borderWidth: 2, borderColor: palette.ink,
    justifyContent: 'center', alignItems: 'center', marginRight: space.md,
  },
  cardEmoji: { fontSize: 28 },
  cardName: { fontSize: 18, fontWeight: '900', color: palette.ink },
  cardSemester: { fontSize: 13, color: palette.inkSoft, marginTop: 3, fontWeight: '600' },
  cardArrow: { width: 34, height: 34, borderRadius: radius.sm, justifyContent: 'center', alignItems: 'center', marginLeft: space.sm },

  // Empty
  empty: { alignItems: 'center', marginTop: 40, paddingHorizontal: 30 },
  emptyEmoji: { fontSize: 56, marginBottom: space.lg },
  emptyText: { fontSize: 20, fontWeight: '800', color: palette.ink },
  emptySub: { fontSize: 15, color: palette.inkSoft, textAlign: 'center', marginTop: space.sm, lineHeight: 22 },

  // FAB
  fab: {
    position: 'absolute', right: 24, bottom: 24, width: 64, height: 64, borderRadius: 32,
    backgroundColor: palette.highlight,
    justifyContent: 'center', alignItems: 'center', ...shadow.lift,
  },

  // Dropdown sheet
  backdrop: { flex: 1, backgroundColor: 'rgba(27,37,89,0.45)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  sheet: { width: '100%', maxHeight: '60%', backgroundColor: palette.bg, borderRadius: radius.lg, paddingVertical: space.sm, ...shadow.lift },
  sheetTitle: { fontSize: 13, fontWeight: '700', color: palette.inkSoft, paddingHorizontal: 18, paddingVertical: 10 },
  option: { paddingVertical: 16, paddingHorizontal: 18, borderTopWidth: 1, borderTopColor: palette.lineSoft },
  optionText: { fontSize: 17, color: palette.ink },
});
