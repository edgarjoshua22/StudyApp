import React from 'react';
import { Text, ActivityIndicator, StyleSheet, View } from 'react-native';
import { gradient as g, radius, palette } from '../../lib/theme';
import { PressScale } from './motion';

// The main call to action: a filled capsule that springs when pressed.
// The name is kept so existing screens don't change. `grad` is a color name or array.
export default function GradientButton({
  title, children, onPress, grad = 'primary', disabled, loading,
  style, textStyle, icon, r = radius.md, height = 52, ...rest
}) {
  const color = disabled ? palette.lockedNode : (Array.isArray(grad) ? grad[0] : g(grad)[0]);
  return (
    <PressScale onPress={onPress} disabled={disabled || loading} style={style} accessibilityLabel={rest.accessibilityLabel || title}>
      <View style={[styles.btn, { backgroundColor: color, borderRadius: r, minHeight: height }]}>
        {loading ? <ActivityIndicator color={palette.white} /> : (
          <View style={styles.row}>
            {icon}
            {title ? <Text style={[styles.text, disabled && { color: palette.lockedText }, textStyle]}>{title}</Text> : children}
          </View>
        )}
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22, flexDirection: 'row' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { color: palette.white, fontSize: 17, fontWeight: '600', letterSpacing: -0.2 },
});
