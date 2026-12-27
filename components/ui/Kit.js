// Kit lives in the margins of your notebook as a sticker.
//   <KitStroll> slaps onto the page (a little tilt and bounce), wobbles now and then.
//   <KitPeek>   sticks itself to a screen edge to react during quizzes, then peels off.
//   <KitNote>   a handwritten aside from Kit.
// Native-driver animations only; Reduce Motion keeps Kit still.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { fonts, palette } from '../../lib/theme';
import { Text } from './AppText';
import Fox from './Fox';
import { EASE, useReducedMotion } from './motion';

export function KitStroll({ size = 110, mood = 'idle', tilt = -6, delay = 250, onPress, style }) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  const wob = useRef(new Animated.Value(0)).current;
  const [beat, setBeat] = useState(mood);

  useEffect(() => {
    if (reduced) {
      v.setValue(1);
      return;
    }
    Animated.spring(v, {
      toValue: 1,
      delay,
      friction: 5,
      tension: 70,
      useNativeDriver: true,
    }).start();
  }, [reduced]);

  // Every so often Kit wiggles on the page and grins, so it never feels pasted on.
  useEffect(() => {
    if (reduced) return;
    let t;
    const tick = () => {
      Animated.sequence([
        Animated.timing(wob, { toValue: 1, duration: 160, easing: EASE, useNativeDriver: true }),
        Animated.timing(wob, { toValue: -1, duration: 200, easing: EASE, useNativeDriver: true }),
        Animated.timing(wob, { toValue: 0, duration: 220, easing: EASE, useNativeDriver: true }),
      ]).start();
      setBeat('happy');
      setTimeout(() => setBeat(mood), 900);
      t = setTimeout(tick, 9000 + Math.random() * 6000);
    };
    t = setTimeout(tick, 6000);
    return () => clearTimeout(t);
  }, [reduced, mood]);
  useEffect(() => setBeat(mood), [mood]);

  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [1.35, 1] });
  const rotate = Animated.add(
    v.interpolate({ inputRange: [0, 1], outputRange: [tilt - 14, tilt] }),
    wob.interpolate({ inputRange: [-1, 1], outputRange: [-5, 5] }),
  ).interpolate({ inputRange: [-90, 90], outputRange: ['-90deg', '90deg'] });
  return (
    <Animated.View
      needsOffscreenAlphaCompositing
      style={[style, { opacity: v, transform: [{ scale }, { rotate }] }]}
    >
      <Fox size={size} mood={beat} onPress={onPress} />
    </Animated.View>
  );
}

// event: { kind: 'right' | 'wrong' | 'curious', key }. Never blocks touches.
export function KitPeek({ event, size = 132 }) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(null);

  useEffect(() => {
    if (!event) return;
    setShown(event);
    v.setValue(0);
    const a = Animated.sequence([
      reduced
        ? Animated.timing(v, { toValue: 1, duration: 0, useNativeDriver: true })
        : Animated.spring(v, { toValue: 1, friction: 6, tension: 80, useNativeDriver: true }),
      Animated.delay(event.kind === 'curious' ? 1400 : 1700),
      Animated.timing(v, {
        toValue: 0,
        duration: reduced ? 0 : 260,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
    ]);
    a.start(({ finished }) => finished && setShown(null));
    return () => a.stop();
  }, [event?.key]);

  if (!shown) return null;
  const left = shown.kind === 'wrong';
  const sign = left ? -1 : 1;
  const translateX = v.interpolate({
    inputRange: [0, 1],
    outputRange: [sign * size, sign * size * 0.28],
  });
  const rotate = v.interpolate({
    inputRange: [0, 1],
    outputRange: [`${-sign * 40}deg`, `${-sign * 14}deg`],
  });
  const mood = shown.kind === 'right' ? 'cheer' : shown.kind === 'wrong' ? 'sad' : 'idle';
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View
        needsOffscreenAlphaCompositing
        style={{
          position: 'absolute',
          top: shown.kind === 'curious' ? '12%' : '66%',
          [left ? 'left' : 'right']: 0,
          alignItems: left ? 'flex-end' : 'flex-start',
          transform: [{ translateX }, { rotate }],
        }}
      >
        <Fox size={size} mood={mood} interactive={false} />
      </Animated.View>
    </View>
  );
}

export function KitNote({ children, style }) {
  return <Text style={[styles.note, style]}>{children}</Text>;
}

const styles = StyleSheet.create({
  note: { fontFamily: fonts.hand, fontSize: 24, lineHeight: 25, color: palette.primary },
  peekNote: { fontFamily: fonts.hand, fontSize: 26, color: palette.primary },
});
