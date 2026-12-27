import { Ionicons as Icon, Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Animated, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { shuffle } from '../lib/guided';
import { saveRun } from '../lib/results';
import { supabase } from '../lib/supabase';
import { fonts, palette, radius, shadow, space, type } from '../lib/theme';
import { matchChoice, speak, stopSpeaking, useVoiceInput } from '../lib/voice';
import RunResult from './RunResult';
import {
  AnimatedBar,
  FadeIn,
  Fox,
  GradientButton,
  Highlight,
  KitPeek,
  Mascot,
  Paper,
  PressScale,
  useReducedMotion,
  useShake,
} from './ui';
import { Text } from './ui/AppText';

// A handwritten red X, scribbled over a wrong pick. The shape carries the
// meaning, so it reads without color too.
function PenX() {
  const reduced = useReducedMotion();
  const v = React.useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (!reduced)
      Animated.spring(v, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }).start();
  }, []);
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [1.6, 1] });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.penX, { opacity: v, transform: [{ scale }, { rotate: '-6deg' }] }]}
    >
      <Svg width={54} height={54} viewBox="0 0 54 54">
        <Path
          d="M10 9 C 20 20, 32 34, 45 46"
          stroke={palette.redPen}
          strokeWidth={4.5}
          strokeLinecap="round"
          fill="none"
        />
        <Path
          d="M44 8 C 34 18, 22 33, 9 45"
          stroke={palette.redPen}
          strokeWidth={4.5}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </Animated.View>
  );
}

// Draw a fresh set from the quiz's question bank: random questions, and the
// answers of each in a random order, so a retry is never the same quiz.
function drawQuiz(bank = [], show) {
  const picked = shuffle(bank).slice(0, show || bank.length);
  return picked.map((q) => {
    const order = shuffle(q.choices.map((_, i) => i));
    return {
      ...q,
      choices: order.map((i) => q.choices[i]),
      correct_index: order.indexOf(q.correct_index),
    };
  });
}

export default function QuizScreen({ route, navigation }) {
  const { quiz, lesson, classroomId } = route.params; // quiz: { quiz_id, title, questions, show? }; lesson: { id, topic_id } | undefined
  const [questions, setQuestions] = useState(() => drawQuiz(quiz.questions || [], quiz.show));

  // Phase 3: per-question concept outcomes, accumulated as the quiz is answered,
  // flushed once to the mastery engine when the quiz finishes.
  const outcomes = React.useRef([]);

  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState(null);
  const [checked, setChecked] = useState(false);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [award, setAward] = useState(null);
  const [awardErr, setAwardErr] = useState(null);
  const [shakeStyle, shake] = useShake();
  const [peek, setPeek] = useState(null); // Kit popping in from an edge
  const [voiceMode, setVoiceMode] = useState(false); // the student answered out loud
  const [voiceMsg, setVoiceMsg] = useState(null);
  const voice = useVoiceInput((said) => onSaidRef.current?.(said));
  const onSaidRef = React.useRef(null);

  // Now and then Kit sneaks a look at a new question.
  useEffect(() => {
    if (index % 2 !== 1 || finished) return;
    const t = setTimeout(() => setPeek({ kind: 'curious', key: `q${index}` }), 700);
    return () => clearTimeout(t);
  }, [index]);

  useEffect(() => {
    if (voiceMode && !finished && questions[index]) {
      const t = setTimeout(() => {
        const qq = questions[index];
        speak(`${qq.question} ${qq.choices.map((c, i) => `${'ABCD'[i]}: ${c}.`).join(' ')}`, {
          quiet: true,
        });
      }, 300);
      return () => clearTimeout(t);
    }
  }, [index, voiceMode]);
  useEffect(() => () => stopSpeaking(), []);

  // XP for this run: 10 per correct answer + a 5 XP completion bonus
  const xpEarned = score * 10 + 5;

  useEffect(() => {
    navigation.setOptions({ title: quiz.title || 'Quiz' });
  }, []);

  // Save the attempt + award XP/streak once, when the quiz finishes
  useEffect(() => {
    if (!finished) return;
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      await supabase.from('quiz_attempts').insert({
        quiz_id: quiz.quiz_id,
        user_id: user.id,
        score,
        total: questions.length,
      });
      const { data, error } = await saveRun({
        lessonId: lesson?.id,
        classroomId,
        outcomes: outcomes.current,
        score,
        total: questions.length,
        xp: xpEarned,
      });
      if (error) {
        console.warn('award/completion failed:', error);
        setAwardErr(error.message || 'Unknown error');
      } else if (data) {
        setAward(data);
      }
    })();
  }, [finished]);

  function restart() {
    setQuestions(drawQuiz(quiz.questions || [], quiz.show));
    setIndex(0);
    setSelected(null);
    setChecked(false);
    setScore(0);
    setFinished(false);
    setAward(null);
    setAwardErr(null);
    outcomes.current = [];
  }

  if (questions.length === 0) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.center}>
          <Mascot size={72} style={{ marginBottom: 16 }} />
          <Text style={styles.emptyText}>This quiz has no questions.</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ---------- Results screen ----------
  if (finished) {
    return (
      <RunResult
        score={score}
        total={questions.length}
        award={award}
        awardErr={awardErr}
        onAgain={restart}
        onDone={() => navigation.goBack()}
      />
    );
  }

  // ---------- Question screen ----------
  const q = questions[index];
  onSaidRef.current = onSaid;
  const isCorrect = selected === q.correct_index;
  const isLast = index + 1 >= questions.length;
  const progress = ((index + (checked ? 1 : 0)) / questions.length) * 100;

  function check(i) {
    setChecked(true);
    const right = i === q.correct_index;
    if (right) setScore((s) => s + 1);
    else shake();
    if (voiceMode)
      speak(right ? "That's right." : `Not quite. The answer is ${q.choices[q.correct_index]}.`, {
        quiet: true,
      });
    setPeek({ kind: right ? 'right' : 'wrong', key: `a${index}` });
    if (q.concept_key) {
      outcomes.current.push({
        concept_key: q.concept_key,
        label: q.concept_label,
        topic_id: lesson?.topic_id ?? null,
        outcome: right ? 1 : 0,
      });
    }
  }

  function onAction() {
    if (selected === null) return;
    if (!checked) {
      check(selected);
    } else if (isLast) {
      setFinished(true);
    } else {
      setIndex((i) => i + 1);
      setSelected(null);
      setChecked(false);
      setVoiceMsg(null);
    }
  }

  // Answering out loud: Kit reads the question, the student says the answer.
  function readAloud() {
    speak(`${q.question} ${q.choices.map((c, i) => `${'ABCD'[i]}: ${c}.`).join(' ')}`);
  }
  function onSaid(said) {
    const i = matchChoice(said, q.choices);
    if (i < 0) {
      setVoiceMsg(`Heard “${said}”. Say the answer or its letter, like “B”.`);
      return;
    }
    setVoiceMsg(`Heard “${said}”`);
    setSelected(i);
    setTimeout(() => check(i), 450);
  }

  // returns { box, txt, icon } style decisions per choice
  function choiceState(i) {
    if (!checked) {
      return i === selected
        ? { box: styles.choiceSelected, txt: styles.choiceTextSelected, icon: null }
        : { box: styles.choice, txt: styles.choiceText, icon: null };
    }
    if (i === q.correct_index)
      return {
        box: styles.choiceCorrect,
        txt: styles.choiceTextCorrect,
        icon: 'checkmark-circle',
        iconColor: palette.green,
      };
    if (i === selected)
      return {
        box: styles.choiceWrong,
        txt: styles.choiceTextWrong,
        icon: 'close-circle',
        iconColor: palette.red,
      };
    return { box: styles.choice, txt: styles.choiceText, icon: null };
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="close" size={28} color={palette.hint} />
        </TouchableOpacity>
        <AnimatedBar
          progress={progress / 100}
          color={palette.primary}
          track={palette.grid}
          height={6}
          style={{ flex: 1 }}
        />
        <Text style={styles.counter}>
          {index + 1} of {questions.length}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.askRow}>
          <Text style={styles.question}>{q.question}</Text>
          <TouchableOpacity
            onPress={readAloud}
            style={styles.speaker}
            accessibilityRole="button"
            accessibilityLabel="Read the question aloud"
          >
            <Ionicons name="volume-high-outline" size={24} color={palette.ink} />
          </TouchableOpacity>
        </View>
        {q.choices.map((choice, i) => {
          const right = checked && i === q.correct_index;
          const wrong = checked && i === selected && !isCorrect;
          const picked = !checked && i === selected;
          return (
            <Animated.View key={i} style={wrong ? shakeStyle : null}>
              <PressScale
                style={[styles.choice, picked && styles.choicePicked]}
                scaleTo={0.98}
                disabled={checked}
                onPress={() => setSelected(i)}
                accessibilityLabel={`${'abcd'[i] || i + 1}, ${choice}${right ? ', correct' : wrong ? ', wrong' : ''}`}
              >
                <View
                  style={[
                    styles.letter,
                    picked && styles.letterPicked,
                    right && styles.letterRight,
                    wrong && styles.letterWrong,
                  ]}
                >
                  <Text
                    style={[
                      styles.letterText,
                      (picked || right) && { color: palette.white },
                      wrong && { color: palette.redPen },
                    ]}
                  >
                    {'abcdefgh'[i]}
                  </Text>
                  {wrong ? <PenX /> : null}
                </View>
                {right ? (
                  // The right answer gets a pass of green highlighter, like marking a handout.
                  <Highlight
                    progress={1}
                    color={palette.highlightGreen}
                    delay={120}
                    thick
                    style={{ flexShrink: 1, alignSelf: 'center' }}
                  >
                    <Text style={[styles.choiceText, styles.choiceRight]}>{choice}</Text>
                  </Highlight>
                ) : (
                  <Text style={[styles.choiceText, wrong && styles.choiceWrong]}>{choice}</Text>
                )}
              </PressScale>
            </Animated.View>
          );
        })}
        {checked && q.explanation ? (
          <FadeIn key={`why${index}`} style={styles.why}>
            <Text style={styles.whyText}>{q.explanation}</Text>
          </FadeIn>
        ) : null}
      </ScrollView>

      <KitPeek event={peek} />

      <View style={styles.footer}>
        {voice.listening || voiceMsg ? (
          <Text style={styles.voiceMsg}>
            {voice.listening
              ? voice.heard
                ? `“${voice.heard}”`
                : 'Listening… say your answer'
              : voiceMsg}
          </Text>
        ) : null}
        <View style={styles.footerRow}>
          {!checked ? (
            <TouchableOpacity
              style={[styles.mic, voice.listening && styles.micOn]}
              onPress={() => {
                setVoiceMode(true);
                voice.listening ? voice.stop() : voice.start();
              }}
              accessibilityRole="button"
              accessibilityLabel={voice.listening ? 'Stop listening' : 'Answer by voice'}
            >
              <Ionicons
                name={voice.listening ? 'stop' : 'mic'}
                size={24}
                color={voice.listening ? palette.white : palette.ink}
              />
            </TouchableOpacity>
          ) : null}
          <GradientButton
            title={!checked ? 'Check' : isLast ? 'Finish' : 'Next'}
            onPress={onAction}
            disabled={selected === null}
            style={{ flex: 1 }}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },
  emptyText: { fontFamily: fonts.body, fontSize: 16, color: palette.inkSoft },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.sm,
  },
  counter: { fontFamily: fonts.hand, fontSize: 24, color: palette.primary },

  body: { padding: space.xl, paddingBottom: 120 },
  askRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    marginBottom: space.xl,
    marginTop: space.sm,
  },
  speaker: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginTop: -4 },
  question: {
    flex: 1,
    fontFamily: fonts.display,
    fontSize: 29,
    color: palette.ink,
    lineHeight: 35,
    letterSpacing: -0.5,
  },

  // Answers read like a handwritten multiple-choice sheet.
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 60,
    paddingVertical: 8,
    borderRadius: 12,
    paddingHorizontal: 6,
  },
  choicePicked: { backgroundColor: palette.primarySoft },
  letter: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2.5,
    borderColor: palette.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterPicked: { backgroundColor: palette.primary, borderColor: palette.primary },
  letterRight: { backgroundColor: palette.green, borderColor: palette.green },
  letterWrong: { borderColor: palette.redPen },
  letterText: { fontFamily: fonts.hand, fontSize: 26, lineHeight: 30, color: palette.ink },
  choiceText: { flex: 1, fontFamily: fonts.body, fontSize: 19, color: palette.ink },
  choiceWrong: { color: palette.red },
  choiceRight: { fontFamily: fonts.ui, color: palette.ink, paddingHorizontal: 4 },
  penX: { position: 'absolute', left: -9, top: -9 },

  why: {
    marginTop: space.lg,
    padding: space.lg,
    backgroundColor: palette.note,
    borderLeftWidth: 4,
    borderLeftColor: palette.noteEdge,
  },
  whyText: { fontFamily: fonts.body, fontSize: 17, lineHeight: 24, color: palette.ink },

  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.lg },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  mic: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: palette.ink,
    backgroundColor: palette.bg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  micOn: { backgroundColor: palette.redPen, borderColor: palette.redPen },
  voiceMsg: {
    fontFamily: fonts.hand,
    fontSize: 22,
    color: palette.primary,
    textAlign: 'center',
    marginBottom: space.sm,
  },
});
