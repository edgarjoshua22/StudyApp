import React from 'react';
import { StyleSheet, View } from 'react-native';
import { palette, radius, shadow, space } from '../../lib/theme';
import { PressScale } from './motion';

// A white card floating on a soft shadow. Pass onPress to make it springy.
export default function Card({ children, onPress, style, padded = true, tint, ...rest }) {
  const look = [
    styles.card,
    tint && { backgroundColor: tint },
    padded && { padding: space.lg },
    style,
  ];
  if (!onPress) return <View style={look}>{children}</View>;
  return (
    <PressScale onPress={onPress} style={look} {...rest}>
      {children}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: palette.bg, borderRadius: radius.lg, ...shadow.card },
});
