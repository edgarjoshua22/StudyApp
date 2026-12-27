import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { fonts, gradient as g, palette, radius } from '../../lib/theme';
import { Text } from './AppText';
import { PressScale } from './motion';

// The main call to action: ballpen blue with a hard ink shadow, like a
// stamped label. The name is kept so existing screens don't change.
export default function GradientButton({
  title,
  children,
  onPress,
  grad = 'primary',
  disabled,
  loading,
  style,
  textStyle,
  icon,
  r = 14,
  height = 56,
  ...rest
}) {
  const color = disabled ? palette.lockedNode : Array.isArray(grad) ? grad[0] : g(grad)[0];
  // The stamped shadow is a darker shade of the button, never plain grey.
  const darkKey = Object.keys(palette).find((k) => palette[k] === color && palette[k + 'Dark']);
  const shade = darkKey ? palette[darkKey + 'Dark'] : palette.ink;
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled || loading}
      style={[styles.wrap, style]}
      accessibilityLabel={rest.accessibilityLabel || title}
    >
      {!disabled ? (
        <View style={[styles.ink, { borderRadius: r, backgroundColor: shade }]} />
      ) : null}
      <View style={[styles.btn, { backgroundColor: color, borderRadius: r, minHeight: height }]}>
        {loading ? (
          <ActivityIndicator color={palette.white} />
        ) : (
          <View style={styles.row}>
            {icon}
            {title ? (
              <Text
                style={[styles.text, disabled && { color: palette.lockedText }, textStyle]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
              >
                {title}
              </Text>
            ) : (
              children
            )}
          </View>
        )}
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingRight: 4, paddingBottom: 4 },
  ink: { position: 'absolute', left: 4, top: 4, right: 0, bottom: 0, backgroundColor: palette.ink },
  btn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
    flexDirection: 'row',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { color: palette.white, fontSize: 18, fontFamily: fonts.display, letterSpacing: -0.2 },
});
