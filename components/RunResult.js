import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fonts, palette, space } from '../lib/theme';
import { AnimatedBar, Fox, GradientButton } from './ui';
import { Text } from './ui/AppText';

// The last page of a quiz or a guided lesson: score, XP and streak.
export default function RunResult({ score, total, award, awardErr, onAgain, onDone }) {
  const pct = Math.round((score / total) * 100);
  const passed = pct >= 70;
  const ace = pct === 100;
  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.center}>
        <Fox size={120} mood={passed ? 'cheer' : 'sad'} style={{ marginBottom: space.md }} />
        <Text style={styles.resultTitle}>
          {ace ? 'Perfect score.' : passed ? 'You know this.' : 'Almost. Go again?'}
        </Text>

        <View style={styles.scoreCard}>
          <Text style={styles.resultScore}>
            {score} / {total}
          </Text>
          <AnimatedBar
            progress={pct / 100}
            color={passed ? palette.primary : palette.redPen}
            track={palette.grid}
            height={8}
            style={styles.resultBar}
          />
          <Text style={styles.resultPct}>{pct}% correct</Text>
        </View>

        {award && (
          <View style={styles.xpCard}>
            <Text style={styles.xpEarned}>+{award.awarded} XP</Text>
            <View style={styles.inlineRow}>
              <Ionicons name="flame" size={16} color={palette.orange} />
              <Text style={styles.streakLine}>
                {award.current_streak}-day streak
                {award.streak_increased ? ', one more than yesterday' : ''}
              </Text>
            </View>
            {award.daily_xp >= award.daily_goal ? (
              <Text style={styles.goalDone}>Daily goal reached</Text>
            ) : (
              <Text style={styles.goalProg}>
                {award.daily_xp} / {award.daily_goal} XP toward today's goal
              </Text>
            )}
          </View>
        )}

        {awardErr && <Text style={styles.awardErr}>XP didn't save: {awardErr}</Text>}

        <View style={styles.footerStretch}>
          <GradientButton title="Try again" onPress={onAgain} />
          <TouchableOpacity style={styles.secondaryBtn} onPress={onDone} activeOpacity={0.7}>
            <Text style={styles.secondaryBtnText}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },
  secondaryBtn: { paddingVertical: 16, alignItems: 'center', marginTop: space.sm },
  secondaryBtnText: { color: palette.primary, fontSize: 17, fontFamily: fonts.ui },

  resultTitle: {
    fontFamily: fonts.hand,
    fontSize: 40,
    color: palette.primary,
    marginBottom: space.md,
    transform: [{ rotate: '-3deg' }],
  },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.sm },
  scoreCard: {
    alignSelf: 'stretch',
    alignItems: 'center',
    paddingVertical: space.md,
    marginBottom: space.lg,
  },
  resultScore: {
    fontFamily: fonts.display,
    fontSize: 76,
    letterSpacing: -2,
    color: palette.ink,
    fontVariant: ['tabular-nums'],
  },
  resultBar: { width: '70%', marginTop: space.md },
  resultPct: { fontFamily: fonts.body, fontSize: 15, color: palette.inkSoft, marginTop: space.sm },
  xpCard: {
    alignSelf: 'stretch',
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 24,
    marginBottom: space.xl,
    borderTopWidth: 1.5,
    borderTopColor: palette.rule,
    borderStyle: 'dashed',
  },
  xpEarned: { fontFamily: fonts.display, fontSize: 32, color: palette.primary },
  streakLine: { fontFamily: fonts.body, fontSize: 15, color: palette.ink },
  goalDone: { fontFamily: fonts.ui, fontSize: 14, color: palette.primaryDark, marginTop: 6 },
  goalProg: { fontFamily: fonts.body, fontSize: 14, color: palette.inkSoft, marginTop: 6 },
  awardErr: {
    fontSize: 13,
    color: palette.redDark,
    textAlign: 'center',
    marginBottom: space.xl,
    paddingHorizontal: 20,
  },
  footerStretch: { alignSelf: 'stretch' },
});
