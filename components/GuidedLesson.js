import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  answerText,
  isComplete,
  isRight,
  lessonSteps,
  lessonXp,
  nextQueue,
  prepare,
} from '../lib/guided';
import { saveRun } from '../lib/results';
import { fonts, palette, space } from '../lib/theme';
import { speak, stopSpeaking } from '../lib/voice';
import Exercise from './Exercise';
import RunResult from './RunResult';
import { AnimatedBar, FadeIn, GradientButton, KitPeek, RichText } from './ui';
import { Text } from './ui/AppText';

const HEADING = { try: 'Try it with Kit', alone: 'Now on your own' };

// Runs a lesson step by step: Kit explains, shows an example, the student tries with a
// hint, then works alone. `way` 'transcript' has only the exercises.
export default function GuidedLesson({ content, way, lesson, classroomId, onClose }) {
  const [queue, setQueue] = useState(() => fresh(way));
  const [shown, setShown] = useState(false); // the example of a card, or the hint of an exercise
  const [answer, setAnswer] = useState(null);
  const [checked, setChecked] = useState(false);
  const [score, setScore] = useState(0);
  const [award, setAward] = useState(null);
  const [awardErr, setAwardErr] = useState(null);
  const [peek, setPeek] = useState(null);
  const outcomes = useRef([]);
  const saved = useRef(false);
  const scroll = useRef(null);
  const total = lessonSteps(content, 'transcript').length;
  const step = queue[0];
  const ex = step?.exercise;
  const right = checked && isRight(ex, answer);

  // Exercises are shuffled once, when the run starts, so an answer never moves while thinking.
  function fresh(as) {
    return lessonSteps(content, as).map((s) =>
      s.exercise ? { ...s, exercise: prepare(s.exercise) } : s,
    );
  }

  useEffect(() => () => stopSpeaking(), []);

  useEffect(() => {
    if (step || saved.current) return;
    saved.current = true;
    saveRun({
      lessonId: lesson.id,
      classroomId,
      outcomes: outcomes.current,
      score,
      total,
      xp: lessonXp(score),
    }).then(
      ({ data, error }) => (error ? setAwardErr(error.message) : setAward(data)),
      (e) => setAwardErr(e.message),
    );
  }, [step]);

  function check() {
    const good = isRight(ex, answer);
    setChecked(true);
    // On a miss Kit stays away: the sticker would cover the explanation.
    if (good) setPeek({ kind: 'right', key: `${queue.length}-${Date.now()}` });
    if (step.again) return; // only the first try counts
    if (good) setScore((s) => s + 1);
    if (ex.concept_key) {
      outcomes.current.push({
        concept_key: ex.concept_key,
        label: ex.concept,
        topic_id: lesson.topic_id ?? null,
        outcome: good ? 1 : 0,
      });
    }
  }

  function next() {
    stopSpeaking();
    // A second try is shuffled again, so it can't be answered by position.
    const left = nextQueue(queue, !ex || right);
    if (ex && !right) left[left.length - 1].exercise = prepare(ex);
    setQueue(left);
    setShown(false);
    setAnswer(null);
    setChecked(false);
  }

  function again() {
    outcomes.current = [];
    saved.current = false;
    setScore(0);
    setAward(null);
    setAwardErr(null);
    setQueue(fresh('transcript'));
  }

  if (!step) {
    return (
      <RunResult
        score={score}
        total={total}
        award={award}
        awardErr={awardErr}
        onAgain={again}
        onDone={onClose}
      />
    );
  }

  const all = lessonSteps(content, way).length;
  const card = step.card;
  const example = card?.example;
  const hinted = ex && !checked && ex.hint && (step.kind === 'try' || step.again || shown);
  const read = card
    ? [card.title && `${card.title}.`, card.teach, shown && example?.text].filter(Boolean).join(' ')
    : ex.question.replace('____', 'blank');
  const button = card
    ? example && !shown
      ? { title: 'Show me an example', onPress: () => setShown(true) }
      : { title: queue[1]?.kind === 'try' ? 'Let me try' : 'Next', onPress: next }
    : checked
      ? { title: right && queue.length === 1 ? 'Finish' : 'Next', onPress: next }
      : { title: 'Check', onPress: check, disabled: !isComplete(ex, answer) };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={onClose}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close the lesson"
        >
          <Ionicons name="close" size={28} color={palette.hint} />
        </TouchableOpacity>
        <AnimatedBar
          progress={Math.max(0, all - queue.length) / all}
          color={palette.primary}
          track={palette.grid}
          height={8}
          style={{ flex: 1 }}
        />
        <TouchableOpacity
          onPress={() => speak(read)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Read it aloud"
        >
          <Ionicons name="volume-high-outline" size={26} color={palette.ink} />
        </TouchableOpacity>
      </View>

      <ScrollView
        key={`${all}-${queue.length}-${step.again}`}
        contentContainerStyle={styles.body}
        ref={scroll}
        onContentSizeChange={() =>
          (checked || shown) && scroll.current?.scrollToEnd({ animated: true })
        }
      >
        <FadeIn>
          {card ? (
            <>
              <Text style={styles.title} accessibilityRole="header">
                {card.title}
              </Text>
              <RichText text={card.teach} style={styles.teach} />
            </>
          ) : (
            <>
              <Text style={styles.heading}>{step.again ? 'One more try' : HEADING[step.kind]}</Text>
              <Exercise ex={ex} answer={answer} onAnswer={setAnswer} checked={checked} />
            </>
          )}
        </FadeIn>
        {card && example && shown ? (
          <FadeIn style={styles.note}>
            <Text style={styles.noteTitle}>{example.by_kit ? "Kit's example" : 'Example'}</Text>
            <Text style={styles.noteText}>{example.text}</Text>
          </FadeIn>
        ) : null}
        {hinted ? (
          <View style={styles.note}>
            <Text style={styles.noteTitle}>Kit's hint</Text>
            <Text style={styles.noteText}>{ex.hint}</Text>
          </View>
        ) : null}
        {ex?.hint && !checked && !hinted ? (
          <TouchableOpacity
            style={styles.ask}
            onPress={() => setShown(true)}
            accessibilityRole="button"
          >
            <Ionicons name="bulb-outline" size={20} color={palette.primary} />
            <Text style={styles.askText}>Give me a hint</Text>
          </TouchableOpacity>
        ) : null}
        {checked ? (
          <FadeIn style={[styles.note, right ? styles.good : styles.bad]}>
            <Text style={[styles.verdict, { color: right ? palette.greenDark : palette.redDark }]}>
              {right ? "That's right" : 'Not quite'}
            </Text>
            {right ? null : <Text style={styles.answer}>{answerText(ex)}</Text>}
            {ex.explanation ? <Text style={styles.noteText}>{ex.explanation}</Text> : null}
            {right ? null : <Text style={styles.later}>You'll get another go at the end.</Text>}
          </FadeIn>
        ) : null}
      </ScrollView>

      <KitPeek event={peek} />
      <View style={styles.footer}>
        <GradientButton {...button} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.sm,
  },
  body: { padding: space.xl },
  heading: { fontFamily: fonts.hand, fontSize: 26, color: palette.primary, marginBottom: space.sm },
  title: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.5,
    color: palette.ink,
    marginBottom: space.md,
  },
  teach: { fontFamily: fonts.body, fontSize: 19, lineHeight: 29, color: palette.ink },
  note: {
    marginTop: space.xl,
    padding: space.lg,
    backgroundColor: palette.note,
    borderLeftWidth: 4,
    borderLeftColor: palette.noteEdge,
  },
  good: { backgroundColor: palette.greenSoft, borderLeftColor: palette.green },
  bad: { backgroundColor: palette.redSoft, borderLeftColor: palette.redPen },
  noteTitle: { fontFamily: fonts.hand, fontSize: 24, lineHeight: 28, color: palette.ink },
  noteText: { fontFamily: fonts.body, fontSize: 17, lineHeight: 25, color: palette.ink },
  verdict: { fontFamily: fonts.display, fontSize: 19, marginBottom: space.xs },
  answer: {
    fontFamily: fonts.ui,
    fontSize: 17,
    lineHeight: 24,
    color: palette.ink,
    marginBottom: space.xs,
  },
  later: { fontFamily: fonts.body, fontSize: 14, color: palette.inkSoft, marginTop: space.sm },
  ask: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.sm,
    minHeight: 48,
    marginTop: space.md,
  },
  askText: { fontFamily: fonts.ui, fontSize: 16, color: palette.primary },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.lg },
});
