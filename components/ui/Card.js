import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { palette, radius, shadow, space } from '../../lib/theme';

// A white sheet with an ink outline. Pass onPress to make it a pressable
// sticker; `tint` swaps in a highlighter color.
export default function Card({ children, onPress, style, padded = true, tint }) {
  const look = [styles.card, tint && { backgroundColor: tint }, padded && { padding: space.lg }, style];
  if (!onPress) return <View style={look}>{children}</View>;
  return (
    <Pressable onPress={onPress}>
      {({ pressed }) => <View style={[look, pressed && styles.pressed]}>{children}</View>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: palette.bg, borderRadius: radius.lg, ...shadow.card },
  pressed: { borderBottomWidth: 2, transform: [{ translateY: 2 }] },
});
