import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiFetch } from '../lib/api';
import { doneFirstSubject } from '../lib/firstSubject';
import { supabase } from '../lib/supabase';
import { fonts, palette, radius, space } from '../lib/theme';
import { GradientButton, KitStroll } from './ui';
import { Text, TextInput } from './ui/AppText';
import KeyboardRoom from './ui/KeyboardRoom';

const WAYS = [
  {
    id: 'handout',
    icon: 'document-text-outline',
    title: 'I have a handout',
    about: 'A PDF from class. Kit teaches what is in it.',
    ask: 'What subject is it for?',
    example: 'e.g. Philippine History',
    button: 'Make my subject',
  },
  {
    id: 'topic',
    icon: 'sparkles-outline',
    title: 'I want to learn a topic',
    about: 'No handout needed. Kit builds a short course.',
    ask: 'What do you want to learn?',
    example: 'e.g. The water cycle',
    button: 'Build my course',
  },
];

// Kit helps a new student make a real first subject. Opened by Home for a new account and
// from Settings after that; it can be skipped at any time.
export default function FirstSubject({ navigation, session }) {
  const [way, setWay] = useState(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  function skip() {
    doneFirstSubject();
    navigation.goBack();
  }

  async function make() {
    const text = name.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      if (way.id === 'topic') {
        // Several AI steps in a row, so it may take longer than the usual limit.
        const res = await apiFetch(`/teach-me?topic=${encodeURIComponent(text)}`, {
          method: 'POST',
          timeout: 90000,
        });
        const data = await res.json();
        if (!res.ok || data.error) throw new Error(data.error || `Server error ${res.status}`);
        doneFirstSubject();
        navigation.replace('LessonPath', {
          classroom: { id: data.classroom_id, name: data.name, origin: 'ai_course' },
          openNext: true,
        });
      } else {
        const { data, error } = await supabase
          .from('classrooms')
          .insert({ name: text, user_id: session.user.id })
          .select()
          .single();
        if (error) throw error;
        doneFirstSubject();
        navigation.replace('ClassroomDetail', { classroom: data, guide: true });
      }
    } catch (e) {
      Alert.alert('That did not work', e.message || 'Please try again in a moment.');
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <TouchableOpacity
          onPress={() => setWay(null)}
          disabled={!way || busy}
          style={[styles.topBtn, !way && { opacity: 0 }]}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="chevron-back" size={26} color={palette.ink} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={skip}
          disabled={busy}
          style={styles.topBtn}
          accessibilityRole="button"
        >
          <Text style={styles.skip}>Skip</Text>
        </TouchableOpacity>
      </View>
      <KeyboardRoom style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <KitStroll size={104} mood="happy" style={{ alignSelf: 'center' }} />
          <Text style={styles.title} accessibilityRole="header">
            {way ? way.ask : "Let's make your first subject"}
          </Text>
          {way ? (
            <>
              <TextInput
                style={styles.input}
                placeholder={way.example}
                placeholderTextColor={palette.hint}
                value={name}
                onChangeText={setName}
                maxLength={80}
                editable={!busy}
                autoFocus
                returnKeyType="go"
                onSubmitEditing={make}
                accessibilityLabel={way.ask}
              />
              <GradientButton
                title={way.button}
                onPress={make}
                loading={busy}
                disabled={!name.trim()}
              />
              {busy && way.id === 'topic' ? (
                <Text style={styles.wait}>
                  Kit is planning your lessons. This can take a minute.
                </Text>
              ) : null}
            </>
          ) : (
            <>
              <Text style={styles.sub}>Kit helps you get from here to your first lesson.</Text>
              {WAYS.map((w) => (
                <TouchableOpacity
                  key={w.id}
                  style={styles.way}
                  onPress={() => setWay(w)}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                >
                  <Ionicons name={w.icon} size={28} color={palette.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.wayTitle}>{w.title}</Text>
                    <Text style={styles.wayAbout}>{w.about}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={palette.hint} />
                </TouchableOpacity>
              ))}
            </>
          )}
        </ScrollView>
      </KeyboardRoom>
    </SafeAreaView>
  );
}

// What is left to do once the subject exists, on top of its page.
export function FirstSteps() {
  return (
    <View style={styles.steps}>
      <Text style={styles.stepsTitle}>Two steps to your first lesson</Text>
      <Text style={styles.step}>
        1. Under Handouts below, add your PDF and wait until Kit has read it.
      </Text>
      <Text style={styles.step}>
        2. Come back up here, open your learning path and tap Build my path.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  steps: {
    padding: space.lg,
    marginBottom: space.lg,
    backgroundColor: palette.note,
    borderLeftWidth: 4,
    borderLeftColor: palette.noteEdge,
  },
  stepsTitle: { fontFamily: fonts.hand, fontSize: 26, lineHeight: 30, color: palette.ink },
  step: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 23,
    color: palette.ink,
    marginTop: space.xs,
  },
  container: { flex: 1 },
  top: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.md },
  topBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  skip: { fontFamily: fonts.ui, fontSize: 17, color: palette.primary },
  body: { padding: space.xl, flexGrow: 1 },
  title: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.5,
    color: palette.ink,
    textAlign: 'center',
    marginTop: space.lg,
    marginBottom: space.lg,
  },
  sub: {
    fontFamily: fonts.body,
    fontSize: 17,
    lineHeight: 24,
    color: palette.inkSoft,
    textAlign: 'center',
    marginTop: -space.sm,
    marginBottom: space.xl,
  },
  input: {
    minHeight: 58,
    paddingHorizontal: space.lg,
    marginBottom: space.lg,
    borderWidth: 2,
    borderColor: palette.ink,
    borderRadius: radius.md,
    backgroundColor: palette.bg,
    fontSize: 18,
    color: palette.ink,
  },
  wait: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: palette.inkSoft,
    textAlign: 'center',
    marginTop: space.md,
  },
  way: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    marginBottom: space.md,
    borderWidth: 2,
    borderColor: palette.ink,
    borderRadius: radius.lg,
    backgroundColor: palette.bg,
  },
  wayTitle: { fontFamily: fonts.display, fontSize: 18, color: palette.ink },
  wayAbout: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 20,
    color: palette.inkSoft,
    marginTop: 2,
  },
});
