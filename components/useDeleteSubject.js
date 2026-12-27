import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import { apiFetch } from '../lib/api';
import { clearExamReminders } from '../lib/reminders';
import { supabase } from '../lib/supabase';
import { fonts, palette, radius, shadow, space } from '../lib/theme';
import { Text } from './ui/AppText';

const SKIP = 'deleteSubject.skipConfirm';

// Asks "are you sure?", then deletes the subject and everything in it.
// ask(subject, { always: true }) hides the "don't show again" box and ignores
// it: for places where one tap would otherwise delete.
export function useDeleteSubject(onDeleted) {
  const [asking, setAsking] = useState(null); // { subject, always }
  const [skip, setSkip] = useState(false);
  const [busy, setBusy] = useState(false);

  async function ask(subject, { always = false } = {}) {
    const skipped = !always && (await AsyncStorage.getItem(SKIP).catch(() => null)) === '1';
    setSkip(false);
    setAsking({ subject, always });
    if (skipped) remove(subject);
  }

  async function remove(subject) {
    setBusy(true);
    try {
      // The reminders live on this phone, so read the exam ids before they are gone.
      const { data: exams } = await supabase
        .from('exams')
        .select('id')
        .eq('classroom_id', subject.id);
      const res = await apiFetch(
        `/delete-classroom?classroom_id=${encodeURIComponent(subject.id)}`,
        { method: 'POST', timeout: 90000 },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Server error ${res.status}`);
      if (skip) await AsyncStorage.setItem(SKIP, '1').catch(() => {});
      await Promise.all((exams || []).map((x) => clearExamReminders(x.id).catch(() => {})));
      setAsking(null);
      onDeleted(subject);
    } catch (e) {
      setAsking(null);
      Alert.alert(
        'Could not delete',
        e.name === 'AbortError'
          ? 'The server took too long. Check your subjects, then try again.'
          : e.message,
      );
    } finally {
      setBusy(false);
    }
  }

  const dialog = (
    <Modal
      visible={!!asking}
      transparent
      animationType="fade"
      onRequestClose={() => !busy && setAsking(null)}
    >
      <View style={styles.backdrop}>
        {busy ? (
          <View style={[styles.box, styles.busy]}>
            <ActivityIndicator color={palette.redPen} />
            <Text style={styles.busyText}>Deleting {asking?.subject.name}…</Text>
          </View>
        ) : (
          <View style={styles.box}>
            <Text style={styles.title}>Delete {asking?.subject.name}?</Text>
            <Text style={styles.body}>
              All its handouts, lessons, quizzes, flashcards, exams, chats and progress will be
              deleted. You can't get them back.
            </Text>
            {asking?.always ? null : (
              <TouchableOpacity
                style={styles.check}
                onPress={() => setSkip(!skip)}
                activeOpacity={0.7}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: skip }}
              >
                <Ionicons
                  name={skip ? 'checkbox' : 'square-outline'}
                  size={24}
                  color={palette.ink}
                />
                <Text style={styles.checkText}>Don't show this again</Text>
              </TouchableOpacity>
            )}
            <View style={styles.row}>
              <TouchableOpacity
                style={styles.btn}
                onPress={() => setAsking(null)}
                accessibilityRole="button"
              >
                <Text style={styles.btnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, styles.danger]}
                onPress={() => remove(asking.subject)}
                accessibilityRole="button"
              >
                <Text style={[styles.btnText, { color: palette.bg }]}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
  return [ask, dialog];
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: space.xl,
  },
  box: { backgroundColor: palette.bg, borderRadius: radius.xl, padding: space.xl, ...shadow.lift },
  busy: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  busyText: { flex: 1, fontFamily: fonts.body, fontSize: 17, color: palette.ink },
  title: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, color: palette.ink },
  body: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 23,
    color: palette.inkSoft,
    marginTop: space.sm,
  },
  check: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 48,
    marginTop: space.sm,
  },
  checkText: { fontFamily: fonts.body, fontSize: 16, color: palette.ink },
  row: { flexDirection: 'row', gap: space.md, marginTop: space.md },
  btn: {
    flex: 1,
    minHeight: 50,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: palette.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  danger: { backgroundColor: palette.redPen, borderColor: palette.redPen },
  btnText: { fontFamily: fonts.ui, fontSize: 16, color: palette.ink },
});
