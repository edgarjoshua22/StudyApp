// Small motion kit on React Native's Animated (no extra packages).
// One ease-out curve everywhere; everything is skipped when the phone's
// Reduce Motion setting is on.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

export const EASE = Easing.bezier(0.16, 1, 0.3, 1);

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then(setReduced)
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduced);
    return () => sub?.remove?.();
  }, []);
  return reduced;
}

// Anything tappable: dips slightly while held, settles back on release.
export function PressScale({
  children,
  onPress,
  disabled,
  style,
  scaleTo = 0.97,
  accessibilityLabel,
  ...rest
}) {
  const s = useRef(new Animated.Value(1)).current;
  const to = (v) =>
    Animated.timing(s, { toValue: v, duration: 120, easing: EASE, useNativeDriver: true }).start();
  const { flex, alignSelf } = StyleSheet.flatten(style) || {}; // lay out the wrapper too
  return (
    <Pressable
      style={{ flex, alignSelf }}
      onPress={onPress}
      disabled={disabled}
      onPressIn={() => to(scaleTo)}
      onPressOut={() => to(1)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      {...rest}
    >
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

// Fades and rises into place once, on mount. Stagger siblings with `delay`.
export function FadeIn({ children, delay = 0, style }) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: 420,
      delay: reduced ? 0 : delay,
      easing: EASE,
      useNativeDriver: true,
    }).start();
  }, []);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [reduced ? 0 : 10, 0] });
  return (
    <Animated.View
      needsOffscreenAlphaCompositing
      style={[style, { opacity: v, transform: [{ translateY }] }]}
    >
      {children}
    </Animated.View>
  );
}

// A progress bar whose fill glides to its value.
export function AnimatedBar({ progress = 0, color, track, height = 8, style }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: Math.max(0, Math.min(1, progress)),
      duration: 600,
      easing: EASE,
      useNativeDriver: false,
    }).start();
  }, [progress]);
  const width = v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  return (
    <View
      style={[{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }, style]}
    >
      <Animated.View
        style={{ width, height: '100%', borderRadius: height, backgroundColor: color }}
      />
    </View>
  );
}

// The signature: a highlighter stroke drawn behind text, as far as `progress`
// (0..1) reaches. It sweeps in once, like marking a handout.
export function Highlight({ children, progress = 1, color, delay = 200, thick = false, style }) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(reduced ? progress : 0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: Math.max(0, Math.min(1, progress)),
      duration: reduced ? 0 : 520,
      delay,
      easing: EASE,
      useNativeDriver: true,
    }).start();
  }, [progress, reduced]);
  // The stroke runs a little past both ends of the words, like a real highlighter.
  return (
    <View style={[{ alignSelf: 'flex-start' }, style]}>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: -7,
          right: -7,
          bottom: thick ? '-6%' : '8%',
          height: thick ? '112%' : '46%',
          backgroundColor: color,
          borderRadius: thick ? 5 : 3,
          transformOrigin: 'left center',
          transform: [{ scaleX: v }, { rotate: '-1deg' }],
        }}
      />
      {children}
    </View>
  );
}

// A quick horizontal shake, for a wrong answer. Returns [style, shake()].
export function useShake() {
  const v = useRef(new Animated.Value(0)).current;
  const shake = () =>
    Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 50, useNativeDriver: true }),
      Animated.timing(v, { toValue: -1, duration: 50, useNativeDriver: true }),
      Animated.timing(v, { toValue: 1, duration: 50, useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
  return [
    { transform: [{ translateX: v.interpolate({ inputRange: [-1, 1], outputRange: [-6, 6] }) }] },
    shake,
  ];
}
