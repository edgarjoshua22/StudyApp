import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { expo } from '../app.json';
import { apiFetch } from '../lib/api';
import { DELETE_ACCOUNT_URL, PRIVACY_POLICY_URL } from '../lib/legal';
import { supabase } from '../lib/supabase';
import { fonts, palette, space, type } from '../lib/theme';
import { ScreenHeader } from './ui';
import { Text } from './ui/AppText';

const { version } = expo;

export default function SettingsScreen({ session, navigation }) {
  const insets = useSafeAreaInsets();
  const email = session?.user?.email || '';
  const [busy, setBusy] = useState(null); // 'logout' | 'delete' | null

  function confirmLogout() {
    Alert.alert('Log out?', 'You can log back in anytime.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          setBusy('logout');
          await supabase.auth.signOut();
        },
      },
    ]);
  }

  // Google Play rule: people must be able to delete their account in the app.
  // Two steps so nobody does it by accident.
  function confirmDelete() {
    Alert.alert(
      'Delete your account?',
      'This removes your account, classrooms, handouts, lessons, scores and chat history for good. It cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          style: 'destructive',
          onPress: () =>
            Alert.alert('Last check', `Delete ${email} and everything in it?`, [
              { text: 'Keep my account', style: 'cancel' },
              { text: 'Delete for good', style: 'destructive', onPress: deleteAccount },
            ]),
        },
      ],
    );
  }

  async function deleteAccount() {
    setBusy('delete');
    try {
      const res = await apiFetch('/delete-account', { method: 'POST' });
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      await supabase.auth.signOut();
    } catch (e) {
      setBusy(null);
      Alert.alert(
        'Your account was not deleted',
        `${e.message || 'Something went wrong'}. Try again in a minute.`,
      );
    }
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Settings" onBack={() => navigation.goBack()} />

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: insets.bottom + 32 }}
      >
        <Text style={styles.email} numberOfLines={1}>
          {email}
        </Text>

        <Row
          icon="notifications-outline"
          label="Notifications"
          onPress={() => Linking.openSettings()}
        />
        <Row
          icon="footsteps-outline"
          label="Make a subject with Kit"
          onPress={() => navigation.navigate('Home', { screen: 'FirstSubject', initial: false })}
        />
        <Row
          icon="shield-checkmark-outline"
          label="Privacy policy"
          onPress={() => Linking.openURL(PRIVACY_POLICY_URL)}
        />
        <Row
          icon="log-out-outline"
          label="Log out"
          onPress={confirmLogout}
          busy={busy === 'logout'}
        />
        <Row
          icon="trash-outline"
          label="Delete account"
          danger
          onPress={confirmDelete}
          busy={busy === 'delete'}
        />

        <Text style={styles.note}>
          Deleting your account removes everything right away. You can also ask for it on the web at{' '}
          {DELETE_ACCOUNT_URL}
        </Text>
        <Text style={styles.version}>StudyApp v{version}</Text>
      </ScrollView>
    </View>
  );
}

function Row({ icon, label, onPress, danger, busy }) {
  const color = danger ? palette.red : palette.ink;
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      disabled={!!busy}
      activeOpacity={0.6}
      accessibilityRole="button"
    >
      <Ionicons name={icon} size={22} color={color} />
      <Text style={[styles.rowText, { color }]}>{label}</Text>
      {busy ? (
        <ActivityIndicator color={color} />
      ) : (
        <Ionicons name="chevron-forward" size={18} color={palette.hint} />
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: space.sm },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { ...type.hero },
  email: {
    fontFamily: fonts.hand,
    fontSize: 24,
    color: palette.primary,
    marginTop: space.sm,
    marginBottom: space.xl,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    borderBottomWidth: 1.5,
    borderBottomColor: palette.rule,
    borderStyle: 'dashed',
  },
  rowText: { flex: 1, fontFamily: fonts.body, fontSize: 17 },
  note: { fontSize: 14, lineHeight: 20, color: palette.inkSoft, marginTop: space.xl },
  version: { color: palette.hint, fontSize: 13, marginTop: space.lg },
});
