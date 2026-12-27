import React from 'react';
import { Text, Pressable, ActivityIndicator, StyleSheet, View } from 'react-native';
import { gradient as g, radius, palette } from '../../lib/theme';

// The main call to action: a flat pen-colored button with an ink outline and a
// thick bottom edge that squashes when pressed, like a real key. The name is
// kept so existing screens don't change. `grad` is a color name or an array.
export default function GradientButton({
  title, children, onPress, grad = 'primary', disabled, loading,
  style, textStyle, icon, r = radius.md, height = 54,
}) {
  const color = disabled ? palette.lockedNode : (Array.isArray(grad) ? grad[0] : g(grad)[0]);
  return (
    <Pressable onPress={onPress} disabled={disabled || loading} style={style}>
      {({ pressed }) => (
        <View style={[
          styles.btn,
          { backgroundColor: color, borderRadius: r, minHeight: height },
          pressed && styles.pressed,
          disabled && styles.disabled,
        ]}>
          {loading ? (
            <ActivityIndicator color={palette.white} />
          ) : (
            <View style={styles.row}>
              {icon}
              {title ? <Text style={[styles.text, disabled && { color: palette.lockedText }, textStyle]}>{title}</Text> : children}
            </View>
          )}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, flexDirection: 'row',
    borderWidth: 2, borderColor: palette.ink, borderBottomWidth: 5,
  },
  pressed: { borderBottomWidth: 2, transform: [{ translateY: 3 }] },
  disabled: { borderColor: palette.lockedNodeDk },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { color: palette.white, fontSize: 17, fontWeight: '900' },
});
