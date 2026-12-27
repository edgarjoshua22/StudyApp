// Small motion kit, built on React Native's Animated (no extra packages).
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, View, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

const spring = (v, toValue) =>
  Animated.spring(v, { toValue, useNativeDriver: true, speed: 40, bounciness: 8 });

// Anything tappable: shrinks a touch while held and springs back on release.
export function PressScale({ children, onPress, disabled, style, scaleTo = 0.96, ...rest }) {
  const s = useRef(new Animated.Value(1)).current;
  const { flex, alignSelf } = StyleSheet.flatten(style) || {};  // layout the wrapper too
  return (
    <Pressable
      style={{ flex, alignSelf }}
      onPress={onPress}
      disabled={disabled}
      onPressIn={() => spring(s, scaleTo).start()}
      onPressOut={() => spring(s, 1).start()}
      {...rest}
    >
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

// Rises into place once, on mount. Stagger siblings with `delay`.
export function FadeIn({ children, delay = 0, style }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: 1, delay, useNativeDriver: true, speed: 14, bounciness: 6 }).start();
  }, []);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

// A progress bar whose fill glides to its new value.
export function AnimatedBar({ progress = 0, color, track, height = 8, style }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: Math.max(0, Math.min(1, progress)), duration: 700,
      easing: Easing.out(Easing.cubic), useNativeDriver: false,
    }).start();
  }, [progress]);
  const width = v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  return (
    <View style={[{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }, style]}>
      <Animated.View style={{ width, height: '100%', borderRadius: height, backgroundColor: color }} />
    </View>
  );
}

const ACircle = Animated.createAnimatedComponent(Circle);

// Concentric rings that draw themselves in, like an activity summary.
// rings: [{ progress: 0..1, color, track }], outermost first.
export function Rings({ rings, size = 96, stroke = 11, gap = 3 }) {
  return (
    <Svg width={size} height={size}>
      {rings.map((r, i) => (
        <Ring key={i} {...r} size={size} stroke={stroke} inset={i * (stroke + gap)} delay={i * 120} />
      ))}
    </Svg>
  );
}
function Ring({ progress, color, track, size, stroke, inset, delay }) {
  const radius = size / 2 - stroke / 2 - inset;
  const c = 2 * Math.PI * radius;
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: Math.max(0, Math.min(1, progress)), duration: 1100, delay,
      easing: Easing.out(Easing.cubic), useNativeDriver: false,
    }).start();
  }, [progress]);
  const dash = v.interpolate({ inputRange: [0, 1], outputRange: [c, 0] });
  const mid = size / 2;
  return (
    <>
      <Circle cx={mid} cy={mid} r={radius} stroke={track} strokeWidth={stroke} fill="none" />
      <ACircle
        cx={mid} cy={mid} r={radius} stroke={color} strokeWidth={stroke} fill="none"
        strokeLinecap="round" strokeDasharray={`${c} ${c}`} strokeDashoffset={dash}
        transform={`rotate(-90 ${mid} ${mid})`}
      />
    </>
  );
}

// A soft breathing halo, for "you are here" markers.
export function Halo({ color, size }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, {
      toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true,
    }));
    loop.start();
    return () => loop.stop();
  }, []);
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] });
  const opacity = v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] });
  return (
    <Animated.View pointerEvents="none" style={{
      position: 'absolute', width: size, height: size, borderRadius: size / 2,
      backgroundColor: color, opacity, transform: [{ scale }],
    }} />
  );
}

// A quick horizontal shake, for a wrong answer. Returns [style, shake()].
export function useShake() {
  const v = useRef(new Animated.Value(0)).current;
  const shake = () => Animated.sequence([
    Animated.timing(v, { toValue: 1, duration: 60, useNativeDriver: true }),
    Animated.timing(v, { toValue: -1, duration: 60, useNativeDriver: true }),
    Animated.timing(v, { toValue: 1, duration: 60, useNativeDriver: true }),
    Animated.timing(v, { toValue: 0, duration: 60, useNativeDriver: true }),
  ]).start();
  return [{ transform: [{ translateX: v.interpolate({ inputRange: [-1, 1], outputRange: [-8, 8] }) }] }, shake];
}
