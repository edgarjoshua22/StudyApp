import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { planFirstSubject } from '../lib/firstSubject';
import { LEGAL_VERSION, PRIVACY_POLICY_URL, TERMS_URL } from '../lib/legal';
import { supabase } from '../lib/supabase';
import { palette, radius, shadow, solid, space, type } from '../lib/theme';
import { downloadVoice, useVoiceModel, VOICE_MB } from '../lib/voiceModel';
import { GradientButton, Mascot } from './ui';
import { Text, TextInput } from './ui/AppText';
import KeyboardRoom from './ui/KeyboardRoom';

const MIN_AGE = 13;
const LEVELS = [
  { id: 'junior_high', emoji: '📗', title: 'Junior high school' },
  { id: 'senior_high', emoji: '📘', title: 'Senior high school' },
  { id: 'university', emoji: '🎓', title: 'College or university' },
];

function ageFrom(date) {
  const now = new Date();
  let age = now.getFullYear() - date.getFullYear();
  const m = now.getMonth() - date.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < date.getDate())) age--;
  return age;
}
function isoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// First-launch gate: legal consent -> name + birthdate (13+) -> learner type -> school level
// (students only). Kit's voice starts loading behind it as soon as the student agrees.
// On finish, upserts the profile with onboarding_completed=true and calls onDone.
export default function Onboarding({ session, onDone }) {
  const [step, setStep] = useState(0);
  const [fullName, setFullName] = useState('');
  const [birthdate, setBirthdate] = useState(null);
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const voice = useVoiceModel();

  function agree() {
    setStep(1);
    // A failure is shown, with a way to retry, on the loading page that follows.
    if (voice.status === 'missing') downloadVoice().catch(() => {});
  }

  function onPickDate(event, date) {
    setShowPicker(Platform.OS === 'ios');
    if (event.type === 'set' && date) setBirthdate(date);
  }

  function nextFromProfile() {
    if (!fullName.trim())
      return Alert.alert('Your name?', 'Please enter your name so we can personalize things.');
    if (!birthdate) return Alert.alert('Birthdate?', 'Please select your birthdate.');
    if (ageFrom(birthdate) < MIN_AGE) {
      Alert.alert(
        'Sorry — you must be 13 or older',
        'StudyApp is only available to users aged 13 and up. You’ll be signed out.',
        [{ text: 'OK', onPress: () => supabase.auth.signOut() }],
      );
      return;
    }
    setStep(2);
  }

  async function finish(type, level = null) {
    setSaving(true);
    const { error } = await supabase.from('profiles').upsert(
      {
        id: session.user.id,
        full_name: fullName.trim(),
        birthdate: isoDate(birthdate),
        user_type: type,
        onboarding_completed: true,
        privacy_accepted_at: new Date().toISOString(),
        legal_version: LEGAL_VERSION,
      },
      { onConflict: 'id' },
    );
    setSaving(false);
    if (error) {
      Alert.alert('Could not save', error.message);
      return;
    }
    // Saved apart from the rest, so a problem here never keeps a new student out.
    if (level) {
      const { error: levelErr } = await supabase
        .from('profiles')
        .update({ school_level: level })
        .eq('id', session.user.id);
      if (levelErr) console.warn('school level not saved:', levelErr.message);
    }
    await planFirstSubject(session.user.id);
    onDone?.();
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <KeyboardRoom style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Mascot size={76} style={{ alignSelf: 'center', marginBottom: space.md }} />

          {step === 0 && (
            <>
              <Text style={styles.title}>Welcome to StudyApp</Text>
              <Text style={styles.sub}>
                Turn your handouts into a fun, bite-sized learning path — with an AI tutor that
                learns from your own materials.
              </Text>
              <View style={styles.legalCard}>
                <Text style={styles.legalText}>
                  Before we start, please review how we handle your data. By continuing you agree to
                  our Privacy Policy and Terms.
                </Text>
                <View style={styles.legalLinks}>
                  <TouchableOpacity onPress={() => Linking.openURL(PRIVACY_POLICY_URL)}>
                    <Text style={styles.link}>Privacy Policy</Text>
                  </TouchableOpacity>
                  <Text style={styles.dot}>•</Text>
                  <TouchableOpacity onPress={() => Linking.openURL(TERMS_URL)}>
                    <Text style={styles.link}>Terms of Service</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <GradientButton
                title="I Agree & Continue"
                onPress={agree}
                style={{ marginTop: space.sm }}
              />
              {voice.status === 'missing' ? (
                <Text style={styles.size}>
                  Setup also downloads Kit's voice once ({VOICE_MB} MB). Wi-Fi is best.
                </Text>
              ) : null}
            </>
          )}

          {step === 1 && (
            <>
              <Text style={styles.title}>Tell us about you</Text>
              <Text style={styles.sub}>
                StudyApp is for ages {MIN_AGE}+. We use your birthdate to confirm this and to fit
                lessons to your age.
              </Text>

              <Text style={styles.label}>YOUR NAME</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Alex"
                placeholderTextColor={palette.hint}
                value={fullName}
                onChangeText={setFullName}
              />

              <Text style={styles.label}>BIRTHDATE</Text>
              <TouchableOpacity
                style={styles.input}
                onPress={() => setShowPicker(true)}
                activeOpacity={0.7}
              >
                <Text style={birthdate ? styles.inputText : styles.placeholder}>
                  {birthdate ? isoDate(birthdate) : 'Select your birthdate'}
                </Text>
                <Ionicons name="calendar-outline" size={20} color={palette.hint} />
              </TouchableOpacity>
              {showPicker && (
                <DateTimePicker
                  value={birthdate || new Date(2005, 0, 1)}
                  mode="date"
                  display="spinner"
                  maximumDate={new Date()}
                  onChange={onPickDate}
                />
              )}

              <GradientButton
                title="Continue"
                onPress={nextFromProfile}
                style={{ marginTop: space.sm }}
              />
            </>
          )}

          {step === 2 && (
            <>
              <Text style={styles.title}>How will you use StudyApp?</Text>
              <Text style={styles.sub}>
                This helps us tailor your experience. You can change it later.
              </Text>

              {saving ? (
                <ActivityIndicator style={{ marginTop: 30 }} color={palette.green} />
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.choiceCard}
                    activeOpacity={0.85}
                    onPress={() => setStep(3)}
                  >
                    <Text style={styles.choiceEmoji}>🎓</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.choiceTitle}>I'm a student</Text>
                      <Text style={styles.choiceSub}>
                        Studying subjects for school, with semesters and exams.
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={22} color={palette.hint} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.choiceCard}
                    activeOpacity={0.85}
                    onPress={() => finish('pathfinder')}
                  >
                    <Text style={styles.choiceEmoji}>🧭</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.choiceTitle}>I'm pathfinding</Text>
                      <Text style={styles.choiceSub}>
                        Learning new things for myself, at my own pace.
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={22} color={palette.hint} />
                  </TouchableOpacity>
                </>
              )}
            </>
          )}

          {step === 3 && (
            <>
              <Text style={styles.title}>What level are you in?</Text>
              <Text style={styles.sub}>Kit writes your lessons to fit.</Text>
              {saving ? (
                <ActivityIndicator style={{ marginTop: 30 }} color={palette.green} />
              ) : (
                LEVELS.map((l) => (
                  <TouchableOpacity
                    key={l.id}
                    style={styles.choiceCard}
                    activeOpacity={0.85}
                    onPress={() => finish('student', l.id)}
                    accessibilityRole="button"
                  >
                    <Text style={styles.choiceEmoji}>{l.emoji}</Text>
                    <Text style={[styles.choiceTitle, { flex: 1 }]}>{l.title}</Text>
                    <Ionicons name="chevron-forward" size={22} color={palette.hint} />
                  </TouchableOpacity>
                ))
              )}
            </>
          )}
        </ScrollView>
      </KeyboardRoom>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bgSoft },
  body: { padding: space.xl, flexGrow: 1, justifyContent: 'center' },
  mascot: { fontSize: 64, textAlign: 'center', marginBottom: space.md },
  title: { ...type.h1, textAlign: 'center' },
  sub: {
    fontSize: 15,
    color: palette.inkSoft,
    textAlign: 'center',
    marginTop: space.sm,
    marginBottom: space.xl,
    lineHeight: 21,
    fontWeight: '500',
  },

  size: { ...type.caption, textAlign: 'center', marginTop: space.md },

  legalCard: {
    backgroundColor: palette.bg,
    borderRadius: radius.lg,
    padding: space.lg,
    marginBottom: space.xl,
    ...shadow.card,
  },
  legalText: { fontSize: 14, color: palette.ink, lineHeight: 20, fontWeight: '500' },
  legalLinks: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: space.md },
  link: { fontSize: 14, color: palette.blue, fontWeight: '800' },
  dot: { color: palette.hint },

  label: { ...type.tiny, letterSpacing: 1, marginBottom: space.sm, marginLeft: space.xs },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 2,
    borderColor: palette.line,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    minHeight: 56,
    marginBottom: space.lg,
    backgroundColor: palette.bg,
  },
  inputText: { fontSize: 16, color: palette.ink, flex: 1 },
  placeholder: { fontSize: 16, color: palette.hint, flex: 1 },

  primary: {
    ...solid(palette.green, palette.greenDark, radius.lg),
    paddingVertical: 16,
    marginTop: space.sm,
  },
  primaryText: {
    color: palette.white,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 0.5,
  },

  choiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: palette.bg,
    borderRadius: radius.lg,
    padding: space.lg,
    marginBottom: space.md,
    borderWidth: 2,
    borderColor: palette.line,
  },
  choiceEmoji: { fontSize: 34 },
  choiceTitle: { fontSize: 17, fontWeight: '800', color: palette.ink },
  choiceSub: {
    fontSize: 13,
    color: palette.inkSoft,
    marginTop: 3,
    fontWeight: '500',
    lineHeight: 18,
  },
});
