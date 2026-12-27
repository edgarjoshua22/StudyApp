// Kit, the study buddy: a hand-drawn fox that's alive. It breathes and blinks
// while idle, hops and winks when tapped, beams on a right answer, droops on a
// wrong one and cheers for streaks. Drawn in SVG so it stays crisp at any size.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import { EASE, useReducedMotion } from './motion';

const FUR = '#e8692c',
  FUR_DARK = '#c4521c',
  CREAM = '#fff4e6',
  INK = '#1f2430',
  BLUSH = '#ff8a8a';

// mood: 'idle' | 'happy' | 'sad' | 'cheer'. Change it to make the fox react.
export default function Fox({
  size = 56,
  mood = 'idle',
  interactive = true,
  sticker = true,
  onPress,
  style,
}) {
  const reduced = useReducedMotion();
  const breathe = useRef(new Animated.Value(0)).current;
  const hop = useRef(new Animated.Value(0)).current;
  const tilt = useRef(new Animated.Value(0)).current;
  const blink = useRef(new Animated.Value(1)).current;
  const [face, setFace] = useState(mood);

  // Idle life: a slow breath and a blink every few seconds.
  useEffect(() => {
    if (reduced) return;
    const b = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathe, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    b.start();
    let alive = true,
      t;
    const doBlink = () => {
      Animated.sequence([
        Animated.timing(blink, { toValue: 0.1, duration: 70, useNativeDriver: true }),
        Animated.timing(blink, { toValue: 1, duration: 110, useNativeDriver: true }),
      ]).start();
      if (alive) t = setTimeout(doBlink, 2800 + Math.random() * 2600);
    };
    t = setTimeout(doBlink, 1500);
    return () => {
      alive = false;
      clearTimeout(t);
      b.stop();
    };
  }, [reduced]);

  const jump = (times = 1, height = 0.2) => {
    if (reduced) return;
    const one = [
      Animated.timing(hop, {
        toValue: -size * height,
        duration: 170,
        easing: EASE,
        useNativeDriver: true,
      }),
      Animated.timing(hop, {
        toValue: 0,
        duration: 260,
        easing: Easing.bounce,
        useNativeDriver: true,
      }),
    ];
    Animated.sequence(Array.from({ length: times }, () => one).flat()).start();
  };
  const wiggle = (deg) => {
    if (reduced) return;
    Animated.sequence([
      Animated.timing(tilt, { toValue: deg, duration: 140, easing: EASE, useNativeDriver: true }),
      Animated.timing(tilt, {
        toValue: -deg * 0.6,
        duration: 140,
        easing: EASE,
        useNativeDriver: true,
      }),
      Animated.timing(tilt, { toValue: 0, duration: 180, easing: EASE, useNativeDriver: true }),
    ]).start();
  };

  // React to mood changes from the screen.
  useEffect(() => {
    setFace(mood);
    if (mood === 'happy') {
      jump(1);
      wiggle(6);
    }
    if (mood === 'cheer') {
      jump(2, 0.28);
      wiggle(10);
    }
    if (mood === 'sad')
      Animated.timing(tilt, {
        toValue: -9,
        duration: 300,
        easing: EASE,
        useNativeDriver: true,
      }).start();
    if (mood === 'idle')
      Animated.timing(tilt, {
        toValue: 0,
        duration: 300,
        easing: EASE,
        useNativeDriver: true,
      }).start();
  }, [mood]);

  // Tap: a hop, a wiggle and a wink, then back to whatever it was feeling.
  const poke = () => {
    jump(1, 0.16);
    wiggle(8);
    setFace('wink');
    setTimeout(() => setFace(mood), 700);
    onPress?.();
  };

  const scale = breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] });
  const rotate = tilt.interpolate({ inputRange: [-30, 30], outputRange: ['-30deg', '30deg'] });

  const body = (
    <Animated.View
      style={[
        { width: size, height: size },
        style,
        {
          transform: [{ translateY: hop }, { rotate }, { scale }],
        },
      ]}
    >
      <Svg width={size} height={size} viewBox="-6 -6 112 112">
        {/* sticker: a soft shadow, then a white die-cut edge around the head */}
        {sticker && (
          <G transform="translate(2 3)" opacity={0.16}>
            {SILHOUETTE('#1D2433', 9)}
          </G>
        )}
        {sticker && SILHOUETTE('#ffffff', 9)}
        {/* ears */}
        <Path d="M17 46 L26 7 L46 31 Z" fill={FUR} />
        <Path d="M83 46 L74 7 L54 31 Z" fill={FUR} />
        <Path d="M24 38 L28 17 L39 31 Z" fill={FUR_DARK} />
        <Path d="M76 38 L72 17 L61 31 Z" fill={FUR_DARK} />
        {/* head and muzzle */}
        <Ellipse cx="50" cy="57" rx="39" ry="33" fill={FUR} />
        <Path d="M14 60 Q26 92 50 90 Q74 92 86 60 Q70 72 50 66 Q30 72 14 60 Z" fill={CREAM} />
        <Circle cx="27" cy="66" r="5" fill={BLUSH} opacity={face === 'sad' ? 0 : 0.45} />
        <Circle cx="73" cy="66" r="5" fill={BLUSH} opacity={face === 'sad' ? 0 : 0.45} />
        <Ellipse cx="50" cy="68" rx="5.5" ry="4" fill={INK} />
        <Path
          d={MOUTH[face] || MOUTH.idle}
          stroke={INK}
          strokeWidth="2.6"
          strokeLinecap="round"
          fill="none"
        />
        {(face === 'happy' || face === 'cheer') && (
          <>
            <Path
              d="M31 53 Q37 46 43 53"
              stroke={INK}
              strokeWidth="3.4"
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d="M57 53 Q63 46 69 53"
              stroke={INK}
              strokeWidth="3.4"
              strokeLinecap="round"
              fill="none"
            />
          </>
        )}
        {face === 'wink' && (
          <Path
            d="M57 53 Q63 47 69 53"
            stroke={INK}
            strokeWidth="3.4"
            strokeLinecap="round"
            fill="none"
          />
        )}
      </Svg>
      {/* open eyes are Views so they can blink */}
      {(face === 'idle' || face === 'sad' || face === 'wink') && (
        <Eye size={size} x={0.37} sad={face === 'sad'} blink={blink} />
      )}
      {(face === 'idle' || face === 'sad') && (
        <Eye size={size} x={0.63} sad={face === 'sad'} blink={blink} />
      )}
    </Animated.View>
  );

  if (!interactive) return body;
  return (
    <Pressable
      onPress={poke}
      accessibilityRole="button"
      accessibilityLabel="Kit the fox, your study buddy"
      hitSlop={8}
    >
      {body}
    </Pressable>
  );
}

function Eye({ size, x, sad, blink }) {
  // Eye positions are in head units (0..1 of the 100-unit drawing); the drawing
  // sits inside a 112-unit box to leave room for the sticker edge.
  const k = 100 / 112,
    at = (v) => (v * 100 + 6) / 112;
  const w = size * 0.085 * k,
    h = size * (sad ? 0.075 : 0.11) * k;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: size * at(x) - w / 2,
        top: size * at(0.53) - h / 2,
        width: w,
        height: h,
        borderRadius: w,
        backgroundColor: INK,
        transform: [{ scaleY: blink }],
      }}
    >
      <View
        style={{
          position: 'absolute',
          top: h * 0.18,
          left: w * 0.22,
          width: w * 0.34,
          height: w * 0.34,
          borderRadius: w,
          backgroundColor: '#fff',
        }}
      />
    </Animated.View>
  );
}

// The head's outline, stroked fat, for the sticker edge and its shadow.
function SILHOUETTE(color, w) {
  const p = { fill: color, stroke: color, strokeWidth: w, strokeLinejoin: 'round' };
  return (
    <>
      <Path d="M17 46 L26 7 L46 31 Z" {...p} />
      <Path d="M83 46 L74 7 L54 31 Z" {...p} />
      <Ellipse cx="50" cy="57" rx="39" ry="33" {...p} />
      <Path d="M14 60 Q26 92 50 90 Q74 92 86 60 Z" {...p} />
    </>
  );
}

const MOUTH = {
  idle: 'M44 75 Q50 79 56 75',
  wink: 'M42 74 Q50 82 58 74',
  happy: 'M41 74 Q50 84 59 74',
  cheer: 'M41 74 Q50 86 59 74',
  sad: 'M44 79 Q50 74 56 79',
};
