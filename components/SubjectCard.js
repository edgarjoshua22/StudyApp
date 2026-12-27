import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, TouchableOpacity, View } from 'react-native';
import { fonts, palette, space } from '../lib/theme';
import { PressScale } from './ui';
import { Text } from './ui/AppText';

const HOLD_MS = 2000;
const TAP_MS = 450; // let go before this: a tap, and no red shows. After it: a hold, which can still be cancelled

// A subject on the home screen. Tap opens it. Holding it for two seconds
// fills it with red, then shows a Delete button; tapping the card puts it back.
export default function SubjectCard({ subject, stats, color, onOpen, onDelete }) {
  const [armed, setArmed] = useState(false);
  const fill = useRef(new Animated.Value(0)).current;
  const pressedAt = useRef(0);
  const full = useRef(false);
  const redLater = useRef(null);
  useEffect(() => () => clearTimeout(redLater.current), []);

  const fillTo = (toValue, duration) =>
    Animated.timing(fill, {
      toValue,
      duration,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start();
  const reset = () => {
    full.current = false;
    setArmed(false);
    fillTo(0, 200);
  };

  const pct = stats?.total ? stats.done / stats.total : 0;
  const white = armed && { color: palette.bg };
  return (
    <View>
      <PressScale
        scaleTo={0.98}
        style={[styles.card, { borderLeftColor: armed ? palette.redPen : color }]}
        delayLongPress={HOLD_MS}
        onPressIn={() => {
          pressedAt.current = Date.now();
          clearTimeout(redLater.current);
          if (!full.current)
            redLater.current = setTimeout(() => fillTo(1, HOLD_MS - TAP_MS), TAP_MS);
        }}
        onPressOut={() => {
          clearTimeout(redLater.current);
          if (!full.current) fillTo(0, 200);
        }}
        onLongPress={() => {
          full.current = true;
          setArmed(true);
        }}
        onPress={() => {
          if (full.current) reset();
          else if (Date.now() - pressedAt.current < TAP_MS) onOpen();
        }}
        accessibilityLabel={`${subject.name}${stats?.total ? `, ${stats.done} of ${stats.total} lessons done` : ''}`}
        accessibilityActions={[{ name: 'activate' }, { name: 'delete', label: 'Delete subject' }]}
        onAccessibilityAction={(e) =>
          e.nativeEvent.actionName === 'delete' ? onDelete() : onOpen()
        }
      >
        <Animated.View
          pointerEvents="none"
          style={[styles.red, { opacity: armed ? 1 : 0.45, transform: [{ scaleX: fill }] }]}
        />
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, white]}>{subject.name}</Text>
          <Text style={[styles.meta, white]}>
            {stats?.total
              ? `${stats.done} of ${stats.total} lessons`
              : subject.origin === 'ai_course'
                ? 'Course by Kit'
                : 'No lessons yet'}
          </Text>
          {stats?.total ? (
            <View style={styles.track}>
              <View style={[styles.done, { width: `${Math.round(pct * 100)}%` }]} />
            </View>
          ) : null}
        </View>
        {armed ? (
          <View style={styles.deleteSpace} />
        ) : (
          <Ionicons name="chevron-forward" size={20} color={palette.inkSoft} />
        )}
      </PressScale>
      {armed ? (
        <View style={styles.deleteWrap} pointerEvents="box-none">
          <TouchableOpacity
            style={styles.delete}
            onPress={() => {
              reset();
              onDelete();
            }}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${subject.name}`}
          >
            <Ionicons name="trash-outline" size={18} color={palette.redPen} />
            <Text style={styles.deleteText}>Delete</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: palette.bg,
    borderWidth: 2,
    borderColor: palette.ink,
    borderLeftWidth: 8,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: space.lg,
    marginBottom: space.md,
    minHeight: 64,
    overflow: 'hidden',
  },
  red: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    transformOrigin: 'left',
    backgroundColor: palette.redPen,
  },
  name: { fontFamily: fonts.displayMedium, fontSize: 18, lineHeight: 23, color: palette.ink },
  meta: { fontFamily: fonts.body, fontSize: 14, color: palette.inkSoft, marginTop: 2 },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: palette.grid,
    marginTop: 8,
    overflow: 'hidden',
  },
  done: { height: 6, borderRadius: 3, backgroundColor: palette.highlightGreen },
  deleteSpace: { width: 104 },
  deleteWrap: {
    position: 'absolute',
    right: space.lg,
    top: 0,
    bottom: space.md,
    justifyContent: 'center',
  },
  delete: {
    height: 44,
    width: 104,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    backgroundColor: palette.bg,
  },
  deleteText: { fontFamily: fonts.ui, fontSize: 16, color: palette.redPen },
});
