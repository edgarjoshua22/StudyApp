// Kit's whole body, and the two ways Kit lives in the app:
//   <KitStroll>  walks in from the edge, sits down, wags, hops now and then.
//   <KitPeek>    pops in from a screen edge to react (quizzes), then ducks out.
// Plain Animated + SVG, native driver only, so it stays smooth on a phone.
// With Reduce Motion on, Kit just sits still where it would end up.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Path, Ellipse } from 'react-native-svg';
import Fox from './Fox';
import { EASE, useReducedMotion } from './motion';

const FUR = '#e8692c', FUR_DARK = '#c4521c', CREAM = '#fff4e6';
const loop = (v, ms) => Animated.loop(Animated.sequence([
  Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
  Animated.timing(v, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
]));

// size = head width. The whole fox is about 1.5x wide and 1.55x tall.
export function FoxBody({ size = 64, mood = 'idle', walking = false, onPress, style }) {
  const reduced = useReducedMotion();
  const step = useRef(new Animated.Value(0)).current;   // leg cycle while walking
  const wag = useRef(new Animated.Value(0)).current;    // tail, always a little
  const hop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduced) return;
    const w = loop(wag, walking ? 220 : 700); w.start();
    const s = walking ? loop(step, 190) : null; s?.start();
    if (!walking) step.setValue(0);
    return () => { w.stop(); s?.stop(); };
  }, [walking, reduced]);

  const jump = (h = 0.3) => {
    if (reduced) return;
    Animated.sequence([
      Animated.timing(hop, { toValue: -size * h, duration: 180, easing: EASE, useNativeDriver: true }),
      Animated.timing(hop, { toValue: 0, duration: 300, easing: Easing.bounce, useNativeDriver: true }),
    ]).start();
  };
  useEffect(() => { if (mood === 'happy') jump(0.25); if (mood === 'cheer') jump(0.4); }, [mood]);

  const S = size;
  const bob = step.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -S * 0.04, 0] });
  const pawA = step.interpolate({ inputRange: [0, 1], outputRange: [0, -S * 0.09] });
  const pawB = step.interpolate({ inputRange: [0, 1], outputRange: [-S * 0.09, 0] });
  const tail = wag.interpolate({ inputRange: [0, 1], outputRange: walking ? ['-14deg', '14deg'] : ['-7deg', '9deg'] });
  const paw = { position: 'absolute', top: S * 1.36, width: S * 0.2, height: S * 0.17, borderRadius: S * 0.09, backgroundColor: FUR_DARK };

  return (
    <Animated.View style={[{ width: S * 1.5, height: S * 1.55 }, style, { transform: [{ translateY: hop }] }]}>
      <Animated.View style={{ position: 'absolute', left: S * 0.62, top: S * 0.5, width: S * 0.9, height: S * 0.9, transform: [{ rotate: tail }] }}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100">
          <Path d="M50 52 Q86 52 90 14 Q102 40 92 58 Q80 76 50 62 Z" fill={FUR} />
          <Path d="M90 14 Q100 30 96 44 Q88 34 84 26 Z" fill={CREAM} />
        </Svg>
      </Animated.View>
      <Animated.View style={{ position: 'absolute', left: S * 0.36, top: S * 0.7, width: S * 0.78, height: S * 0.74, transform: [{ translateY: bob }] }}>
        <Svg width="100%" height="100%" viewBox="0 0 80 76">
          <Ellipse cx="40" cy="40" rx="30" ry="35" fill={FUR} />
          <Ellipse cx="40" cy="48" rx="16" ry="24" fill={CREAM} />
        </Svg>
      </Animated.View>
      <Animated.View style={[paw, { left: S * 0.48, transform: [{ translateY: pawA }] }]} />
      <Animated.View style={[paw, { left: S * 0.82, transform: [{ translateY: pawB }] }]} />
      <Animated.View style={{ position: 'absolute', left: S * 0.25, top: 0, transform: [{ translateY: bob }] }}>
        <Fox size={S} mood={mood} onPress={() => { jump(); onPress?.(); }} />
      </Animated.View>
    </Animated.View>
  );
}

// Walks in from `from` ('right' | 'left'), sits, and hops on its own now and then.
export function KitStroll({ size = 64, mood, from = 'right', distance, delay = 250, onPress, style }) {
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const start = (distance ?? width) * (from === 'left' ? -1 : 1);
  const x = useRef(new Animated.Value(reduced ? 0 : start)).current;
  const [walking, setWalking] = useState(!reduced);
  const [beat, setBeat] = useState(mood);

  useEffect(() => {
    if (reduced) { x.setValue(0); setWalking(false); return; }
    const a = Animated.timing(x, { toValue: 0, duration: 1500, delay, easing: Easing.out(Easing.quad), useNativeDriver: true });
    a.start(() => setWalking(false));
    return () => a.stop();
  }, [reduced]);

  // Every so often: a small happy hop, so Kit never looks like a sticker.
  useEffect(() => {
    if (reduced || walking) return;
    let t;
    const tick = () => { setBeat('happy'); setTimeout(() => setBeat(mood), 900); t = setTimeout(tick, 9000 + Math.random() * 6000); };
    t = setTimeout(tick, 5000);
    return () => clearTimeout(t);
  }, [walking, reduced, mood]);
  useEffect(() => setBeat(mood), [mood]);

  return (
    <Animated.View style={[style, { transform: [{ translateX: x }] }]}>
      <FoxBody size={size} mood={beat} walking={walking} onPress={onPress} />
    </Animated.View>
  );
}

// Pops in from a side edge, reacts, ducks back out. Change `event` ({ kind, key })
// to trigger: kind 'right' (cheers from the right), 'wrong' (peeks from the left,
// sad), 'curious' (shy look from the right, higher up). Never blocks touches.
export function KitPeek({ event, size = 84 }) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(null);

  useEffect(() => {
    if (!event) return;
    setShown(event);
    v.setValue(0);
    const hold = event.kind === 'curious' ? 1300 : 1700;
    const a = Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: reduced ? 0 : 380, easing: EASE, useNativeDriver: true }),
      Animated.delay(hold),
      Animated.timing(v, { toValue: 0, duration: reduced ? 0 : 320, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]);
    a.start(({ finished }) => finished && setShown(null));
    return () => a.stop();
  }, [event?.key]);

  if (!shown) return null;
  const left = shown.kind === 'wrong';
  const sign = left ? -1 : 1;
  const out = sign * size * 1.2, peek = sign * size * 0.5;
  const translateX = v.interpolate({ inputRange: [0, 1], outputRange: [out, peek] });
  const mood = shown.kind === 'right' ? 'cheer' : shown.kind === 'wrong' ? 'sad' : 'idle';
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={{
        position: 'absolute', top: shown.kind === 'curious' ? '16%' : '38%',
        [left ? 'left' : 'right']: 0,
        transform: [{ translateX }, { rotate: `${-sign * 22}deg` }],
      }}>
        <Fox size={size} mood={mood} interactive={false} />
        <View style={{ position: 'absolute', bottom: size * 0.02, [left ? 'right' : 'left']: size * 0.08,
          width: size * 0.24, height: size * 0.2, borderRadius: size * 0.1, backgroundColor: FUR_DARK }} />
      </Animated.View>
    </View>
  );
}
