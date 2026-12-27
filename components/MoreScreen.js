import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, palette, radius } from '../lib/theme';
import { Fox } from './ui';
import { Text } from './ui/AppText';

export default function MoreScreen({ session, navigation }) {
  const insets = useSafeAreaInsets();
  const email = session?.user?.email || '';

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Fox size={84} sticker />
        <Text style={styles.name} numberOfLines={1}>
          {email.split('@')[0] || 'You'}
        </Text>
        <Text style={styles.email} numberOfLines={1}>
          {email}
        </Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}>
        <View style={styles.card}>
          <MenuRow
            icon="stats-chart-outline"
            label="Your progress"
            meta="XP, streak and what you've studied"
            onPress={() => navigation.navigate('Profile')}
          />
          <View style={styles.divider} />
          <MenuRow
            icon="settings-outline"
            label="Settings"
            meta="Reminders, privacy, log out"
            onPress={() => navigation.navigate('Settings')}
          />
        </View>
      </ScrollView>
    </View>
  );
}

function MenuRow({ icon, label, meta, onPress }) {
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={24} color={palette.ink} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowMeta}>{meta}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={palette.hint} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { alignItems: 'center', paddingBottom: 16, paddingHorizontal: 20 },
  name: { fontFamily: fonts.display, fontSize: 22, color: palette.ink, marginTop: 8 },
  email: { fontFamily: fonts.body, fontSize: 14, color: palette.inkSoft, marginTop: 2 },

  card: {
    backgroundColor: palette.bg,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: palette.ink,
    overflow: 'hidden',
    marginTop: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 64,
  },
  rowLabel: { fontFamily: fonts.displayMedium, fontSize: 17, color: palette.ink },
  rowMeta: { fontFamily: fonts.body, fontSize: 14, color: palette.inkSoft, marginTop: 1 },
  divider: {
    borderBottomWidth: 1.5,
    borderBottomColor: palette.rule,
    borderStyle: 'dashed',
    marginLeft: 54,
  },
});
