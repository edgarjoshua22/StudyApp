import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { palette, radius, space } from '../../lib/theme';

// Section title with an optional emoji chip and a right-aligned action.
export default function SectionHeader({ title, emoji, right, color = palette.primarySoft, style }) {
  return (
    <View style={[styles.row, style]}>
      {emoji ? (
        <View style={[styles.dot, { backgroundColor: color }]}>
          <Text style={{ fontSize: 16 }}>{emoji}</Text>
        </View>
      ) : null}
      {/* A highlighter swash under the title, as if marked in a handout */}
      <View>
        <View style={styles.swash} />
        <Text style={styles.title}>{title}</Text>
      </View>
      <View style={{ flex: 1 }} />
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.md },
  dot: { width: 34, height: 34, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: palette.ink },
  title: { fontSize: 20, fontWeight: '900', color: palette.ink, letterSpacing: -0.2 },
  swash: {
    position: 'absolute', left: -4, right: -6, bottom: 1, height: 11,
    backgroundColor: palette.highlight, borderRadius: 3, transform: [{ rotate: '-1deg' }],
  },
});
