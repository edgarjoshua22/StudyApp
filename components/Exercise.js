import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fonts, palette, radius, space } from '../lib/theme';
import { PressScale } from './ui';
import { Text } from './ui/AppText';

// One exercise of a guided lesson, in any of the five types (see backend/guided.py).
// `ex` comes from prepare(). The parent holds the answer and says when it is checked.
export default function Exercise({ ex, answer, onAnswer, checked }) {
  const Body = { match: Match, order: Order }[ex.type] || Pick;
  return <Body ex={ex} answer={answer} onAnswer={onAnswer} checked={checked} />;
}

// One tappable option. After checking it says right or wrong with an icon, not only with color.
function Option({ label, tag, on, right, wrong, checked, onPress, small, style }) {
  return (
    <PressScale
      style={[
        styles.option,
        small && styles.small,
        on && styles.on,
        right && styles.right,
        wrong && styles.wrong,
        style,
      ]}
      scaleTo={0.98}
      disabled={checked}
      onPress={onPress}
      accessibilityLabel={`${label}${tag ? `, ${tag}` : ''}${right ? ', correct' : wrong ? ', wrong' : ''}`}
      accessibilityState={{ selected: !!on, disabled: !!checked }}
    >
      {tag ? (
        <View style={styles.tag}>
          <Text style={styles.tagText}>{tag}</Text>
        </View>
      ) : null}
      <Text style={[styles.optionText, small && styles.smallText]}>{label}</Text>
      {right || wrong ? (
        <Ionicons
          name={right ? 'checkmark-circle' : 'close-circle'}
          size={22}
          color={right ? palette.green : palette.redPen}
        />
      ) : null}
    </PressScale>
  );
}

// Multiple choice, true or false, and the missing word: one answer out of a few.
function Pick({ ex, answer, onAnswer, checked }) {
  const truth = ex.type === 'truefalse';
  const blank = ex.type === 'blank';
  const options = truth
    ? [
        { label: 'True', value: true },
        { label: 'False', value: false },
      ]
    : ex.choices.map((label, value) => ({ label, value }));
  const correct = truth ? ex.answer : ex.correct_index;
  const [before, after] = blank ? ex.question.split('____') : [ex.question];
  return (
    <View>
      <Text style={styles.question}>
        {before}
        {blank ? (
          <Text style={styles.gap}>{answer == null ? '\u2002____\u2002' : ex.choices[answer]}</Text>
        ) : null}
        {after?.replace(/^\s+(?=[.,;:!?])/, '')}
      </Text>
      <View style={blank ? styles.words : styles.list}>
        {options.map(({ label, value }) => (
          <Option
            key={label}
            label={label}
            small={blank}
            on={answer === value}
            right={checked && value === correct}
            wrong={checked && answer === value && value !== correct}
            checked={checked}
            onPress={() => onAnswer(value)}
          />
        ))}
      </View>
    </View>
  );
}

// Tap one on the left, then its partner on the right. Pairs share a number.
function Match({ ex, answer, onAnswer, checked }) {
  const [held, setHeld] = useState(null);
  const links = answer || ex.left.map(() => null);
  function tapLeft(i) {
    if (links[i] != null) onAnswer(links.map((x, k) => (k === i ? null : x)));
    setHeld(held === i ? null : i);
  }
  function tapRight(j) {
    const to = held ?? links.indexOf(null);
    const taken = links.indexOf(j);
    if (taken >= 0) return onAnswer(links.map((x) => (x === j ? null : x)));
    if (to < 0) return;
    onAnswer(links.map((x, k) => (k === to ? j : x)));
    setHeld(null);
  }
  const good = (i) => ex.right[links[i]] === ex.pairs[i][1];
  return (
    <View>
      <Text style={styles.question}>{ex.question}</Text>
      <Text style={styles.how}>Tap one on the left, then its match on the right.</Text>
      <View style={styles.columns}>
        <View style={styles.column}>
          {ex.left.map((label, i) => (
            <Option
              key={label}
              small
              label={label}
              tag={links[i] != null ? i + 1 : null}
              on={held === i || links[i] != null}
              right={checked && good(i)}
              wrong={checked && !good(i)}
              checked={checked}
              onPress={() => tapLeft(i)}
              style={styles.fill}
            />
          ))}
        </View>
        <View style={styles.column}>
          {ex.right.map((label, j) => {
            const i = links.indexOf(j);
            return (
              <Option
                key={label}
                small
                label={label}
                tag={i >= 0 ? i + 1 : null}
                on={i >= 0}
                checked={checked}
                onPress={() => tapRight(j)}
                style={styles.fill}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

// Tap the items from first to last; tap one again to take it back.
function Order({ ex, answer, onAnswer, checked }) {
  const picked = answer || [];
  return (
    <View>
      <Text style={styles.question}>{ex.question}</Text>
      <Text style={styles.how}>Tap them in order, from first to last.</Text>
      <View style={styles.list}>
        {ex.shown.map((label, i) => {
          const at = picked.indexOf(i);
          const good = ex.items[at] === label;
          return (
            <Option
              key={label}
              label={label}
              tag={at >= 0 ? at + 1 : null}
              on={at >= 0}
              right={checked && good}
              wrong={checked && !good}
              checked={checked}
              onPress={() => onAnswer(at >= 0 ? picked.filter((x) => x !== i) : [...picked, i])}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  question: {
    fontFamily: fonts.display,
    fontSize: 25,
    lineHeight: 32,
    letterSpacing: -0.4,
    color: palette.ink,
    marginBottom: space.lg,
  },
  gap: { color: palette.primary, textDecorationLine: 'underline' },
  how: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: palette.inkSoft,
    marginTop: -space.sm,
    marginBottom: space.lg,
  },
  list: { gap: space.md },
  words: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  columns: { flexDirection: 'row', gap: space.md },
  column: { flex: 1, gap: space.md },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 58,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderWidth: 2,
    borderColor: palette.line,
    borderRadius: radius.lg,
    backgroundColor: palette.bg,
  },
  small: { minHeight: 50, paddingHorizontal: space.md, gap: space.sm },
  // Room for three lines, so both columns line up.
  fill: { minHeight: 92 },
  on: { borderColor: palette.primary, backgroundColor: palette.primarySoft },
  right: { borderColor: palette.green, backgroundColor: palette.greenSoft },
  wrong: { borderColor: palette.redPen, backgroundColor: palette.redSoft },
  optionText: {
    flexShrink: 1,
    flexGrow: 1,
    fontFamily: fonts.body,
    fontSize: 18,
    color: palette.ink,
  },
  smallText: { fontSize: 16, lineHeight: 21, flexGrow: 0 },
  tag: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.primary,
  },
  tagText: { fontFamily: fonts.ui, fontSize: 14, color: palette.white },
});
