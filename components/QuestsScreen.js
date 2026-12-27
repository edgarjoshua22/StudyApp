import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { fonts, palette, shadow, type } from '../lib/theme';
import { AnimatedBar, FadeIn, IconTile, Mascot, Paper } from './ui';
import { Text } from './ui/AppText';

function ymd(d) {
  return d.toLocaleDateString('en-CA');
}

export default function QuestsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      load();
    }, []),
  );

  async function load() {
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { data } = await supabase
      .from('profiles')
      .select('xp,daily_xp,daily_xp_date,daily_goal,current_streak,last_active_date')
      .eq('id', user?.id)
      .maybeSingle();
    setProfile(data || null);
    setLoading(false);
  }

  const todayStr = ymd(new Date());
  const yStr = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return ymd(d);
  })();
  const alive = profile?.last_active_date === todayStr || profile?.last_active_date === yStr;
  const streak = alive ? (profile?.current_streak ?? 0) : 0;
  const dailyGoal = profile?.daily_goal ?? 50;
  const dailyXp = profile?.daily_xp_date === todayStr ? (profile?.daily_xp ?? 0) : 0;

  const weekend = { have: Math.min(streak, 3), need: 3 };
  const daily = { have: Math.min(dailyXp, dailyGoal), need: dailyGoal };

  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color={palette.purple} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={[styles.hero, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity
          style={styles.heroClose}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="close" size={26} color={palette.primary} />
        </TouchableOpacity>
        <View style={styles.heroBody}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Quests</Text>
            <Text style={styles.heroSub}>Two goals. Hit both, open the gift.</Text>
          </View>
          <Mascot size={64} />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: insets.bottom + 32,
        }}
      >
        <FadeIn delay={0}>
          <QuestCard
            tag="Weekend quest"
            timer="2 days left"
            banner={palette.orange}
            icon="flame"
            title="Practice 3 days in a row"
            have={weekend.have}
            need={weekend.need}
          />
        </FadeIn>
        <FadeIn delay={90}>
          <QuestCard
            tag="Daily quest"
            timer="Ends today"
            banner={palette.primary}
            icon="star"
            title={`Earn ${dailyGoal} XP`}
            have={daily.have}
            need={daily.need}
            reward
          />
        </FadeIn>
      </ScrollView>
    </View>
  );
}

function QuestCard({ tag, timer, banner, icon, title, have, need, reward }) {
  const pct = need > 0 ? Math.min(have / need, 1) : 0;
  const done = have >= need;
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.timerPill}>
          <Ionicons name="time-outline" size={14} color={palette.inkSoft} />
          <Text style={styles.timerText}>{timer}</Text>
        </View>
      </View>

      <View style={styles.cardMain}>
        <IconTile name={icon} color={banner} tint={palette.primarySoft} size={48} />
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{title}</Text>
          <Text style={styles.progLabel}>
            {have} of {need}
          </Text>
        </View>
      </View>

      <View style={styles.progressRow}>
        <AnimatedBar
          progress={pct}
          color={done ? palette.green : palette.primary}
          track={palette.track}
          height={8}
          style={{ flex: 1 }}
        />
        {reward && (
          <Ionicons
            name={done ? 'gift' : 'gift-outline'}
            size={30}
            color={done ? palette.goldDark : palette.hint}
          />
        )}
        {!reward && done && <Ionicons name="checkmark-circle" size={28} color={palette.green} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },

  hero: { paddingHorizontal: 20, paddingBottom: 12 },
  heroClose: { alignSelf: 'flex-start' },
  heroBody: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  heroTitle: { ...type.hero },
  heroSub: { fontFamily: fonts.hand, fontSize: 24, color: palette.primary, marginTop: 4 },

  card: {
    paddingVertical: 20,
    borderTopWidth: 1.5,
    borderTopColor: palette.rule,
    borderStyle: 'dashed',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: 6,
  },
  cardTag: { fontSize: 13, fontWeight: '600', color: palette.inkSoft },
  timerPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  timerText: { fontSize: 13, fontWeight: '500', color: palette.inkSoft },
  cardMain: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 },
  cardTitle: { fontFamily: fonts.display, fontSize: 21, color: palette.ink },
  progLabel: { fontSize: 13, fontWeight: '500', color: palette.inkSoft, marginTop: 2 },

  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
