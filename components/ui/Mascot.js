import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { palette } from '../../lib/theme';

// The study buddy, as a round sticker on highlighter yellow. Emoji placeholder
// until custom art; swap it app-wide by changing MASCOT.
export const MASCOT = '🦊';

export default function Mascot({ size = 56, glyph = MASCOT, style }) {
  return (
    <View style={[styles.wrap, { width: size, height: size, borderRadius: size / 2 }, style]}>
      <Text style={{ fontSize: size * 0.52 }}>{glyph}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center', justifyContent: 'center', backgroundColor: palette.highlight,
    borderWidth: 2, borderColor: palette.ink,
  },
});
