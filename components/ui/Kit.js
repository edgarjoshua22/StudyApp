// Kit, in 3D. Kit is modelled and lit in 3D, then baked into short animated
// WebP clips (assets/kit), so a phone only plays images: no 3D engine, no jank.
//   <Kit3D>     Kit standing, idling; tap for a wave.
//   <KitStroll> walks in from an edge, settles, waves now and then.
//   <KitPeek>   leans out of the screen toward you to react, then ducks away.
// Reduce Motion: Kit stands still (a single frame) and never moves across.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, View, StyleSheet, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { EASE, useReducedMotion } from './motion';

const SRC = {
  idle: require('../../assets/kit/kit-idle.webp'),
  cheer: require('../../assets/kit/kit-cheer.webp'),
  sad: require('../../assets/kit/kit-sad.webp'),
  wave: require('../../assets/kit/kit-wave.webp'),
  walk: require('../../assets/kit/kit-walk.webp'),
  peek: require('../../assets/kit/kit-peek.webp'),
  still: require('../../assets/kit/kit-idle-still.png'),
};
const LEN = { cheer: 1000, sad: 1714, wave: 1200, walk: 800, peek: 2000, idle: 2000 };
const RATIO = 420 / 360;   // clip height / width

// size = width in dp. `anim` is the resting move; `play` runs a move once.
export function Kit3D({ size = 160, anim = 'idle', mirror = false, interactive = true, onPress, style, shadow = true }) {
  const reduced = useReducedMotion();
  const [once, setOnce] = useState(null);
  const n = useRef(0);
  const play = (a) => { n.current += 1; setOnce({ a, k: n.current }); };
  useEffect(() => {
    if (!once) return;
    const t = setTimeout(() => setOnce(null), LEN[once.a] * (once.a === 'wave' ? 2 : 1));
    return () => clearTimeout(t);
  }, [once?.k]);

  const showing = reduced ? 'still' : (once ? once.a : anim);
  const body = (
    <View style={[{ width: size, height: size * RATIO }, style]}>
      {shadow ? <View pointerEvents="none" style={[styles.shadow, { width: size * 0.42, height: size * 0.06, left: size * 0.25, bottom: size * 0.17 }]} /> : null}
      <Image
        key={`${showing}-${once?.k || 0}`}
        source={SRC[showing]}
        style={{ width: size, height: size * RATIO, transform: mirror ? [{ scaleX: -1 }] : undefined }}
        contentFit="contain" autoplay={!reduced} cachePolicy="memory"
        accessible={false}
      />
    </View>
  );
  if (!interactive) return body;
  return (
    <Pressable onPress={() => { play('wave'); onPress?.(); }} accessibilityRole="button" accessibilityLabel="Kit the fox, your study buddy">{body}</Pressable>
  );
}

// Walks in from `from` ('right' | 'left') to its spot, then idles and waves now and then.
export function KitStroll({ size = 160, from = 'right', distance, delay = 250, anim = 'idle', onPress, style }) {
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const start = (distance ?? width) * (from === 'left' ? -1 : 1);
  const x = useRef(new Animated.Value(reduced ? 0 : start)).current;
  const [walking, setWalking] = useState(!reduced);
  const [beat, setBeat] = useState(anim);

  useEffect(() => {
    if (reduced) { x.setValue(0); setWalking(false); return; }
    const a = Animated.timing(x, { toValue: 0, duration: 1700, delay, easing: Easing.out(Easing.quad), useNativeDriver: true });
    a.start(() => { setWalking(false); setBeat('wave'); setTimeout(() => setBeat(anim), 2400); });
    return () => a.stop();
  }, [reduced]);

  useEffect(() => {
    if (reduced || walking) return;
    let t;
    const tick = () => { setBeat('wave'); setTimeout(() => setBeat(anim), 2400); t = setTimeout(tick, 11000 + Math.random() * 7000); };
    t = setTimeout(tick, 9000);
    return () => clearTimeout(t);
  }, [walking, reduced, anim]);
  useEffect(() => setBeat(anim), [anim]);

  // The walk clip faces right; mirror it when walking toward the left.
  return (
    <Animated.View style={[style, { transform: [{ translateX: x }] }]}>
      <Kit3D size={size} anim={walking ? 'walk' : beat} mirror={walking && from === 'right'} onPress={onPress} />
    </Animated.View>
  );
}

// Leans out from a side edge, big, over the content, then ducks away.
// event: { kind: 'right' | 'wrong' | 'curious', key }. Never blocks touches.
export function KitPeek({ event, size = 220 }) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(null);

  useEffect(() => {
    if (!event) return;
    setShown(event);
    v.setValue(0);
    const hold = event.kind === 'curious' ? 1500 : 1700;
    const a = Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: reduced ? 0 : 420, easing: EASE, useNativeDriver: true }),
      Animated.delay(hold),
      Animated.timing(v, { toValue: 0, duration: reduced ? 0 : 340, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]);
    a.start(({ finished }) => finished && setShown(null));
    return () => a.stop();
  }, [event?.key]);

  if (!shown) return null;
  const left = shown.kind === 'wrong';
  const sign = left ? -1 : 1;
  const translateX = v.interpolate({ inputRange: [0, 1], outputRange: [sign * size, sign * size * 0.3] });
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });
  const anim = shown.kind === 'right' ? 'cheer' : shown.kind === 'wrong' ? 'sad' : 'peek';
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={{
        position: 'absolute', top: shown.kind === 'curious' ? '10%' : '24%', [left ? 'left' : 'right']: 0,
        transform: [{ translateX }, { scale }, { rotate: `${-sign * 12}deg` }],
      }}>
        <Kit3D size={size} anim={anim} interactive={false} shadow={false} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(10,20,60,0.28)', transform: [{ scaleY: 0.8 }] },
});
