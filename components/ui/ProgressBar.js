import React from 'react';
import { View, StyleSheet } from 'react-native';
import { gradient as g, palette } from '../../lib/theme';

// Outlined track with a flat fill, like a bar drawn in with a marker. 0..1.
export default function ProgressBar({ progress = 0, grad = 'mint', height = 14, style }) {
  const p = Math.max(0, Math.min(1, progress));
  const color = Array.isArray(grad) ? grad[0] : g(grad)[0];
  return (
    <View style={[styles.track, { height, borderRadius: height }, style]}>
      <View style={{ width: `${p * 100}%`, height: '100%', backgroundColor: color, borderRadius: height }} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { backgroundColor: palette.bg, borderWidth: 2, borderColor: palette.ink, overflow: 'hidden', width: '100%' },
});
