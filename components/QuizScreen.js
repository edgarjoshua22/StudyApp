import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Animated } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { palette, space, radius, type, shadow, fonts } from '../lib/theme';
import { Mascot, FoxBody, KitPeek, PressScale, FadeIn, AnimatedBar, useShake } from './ui';
import { Ionicons as Icon } from '@expo/vector-icons';

export default function QuizScreen({ route, navigation }) {
  const { quiz, lesson, classroomId } = route.params;    // quiz: { quiz_id, title, questions }; lesson: { id, topic_id } | undefined
  const questions = quiz.questions || [];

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
  const [peek, setPeek] = useState(null);   // Kit popping in from an edge

  // Now and then Kit sneaks a look at a new question.
  useEffect(() => {
    if (index % 2 !== 1 || finished) return;
    const t = setTimeout(() => setPeek({ kind: 'curious', key: `q${index}` }), 700);
    return () => clearTimeout(t);
  }, [index]);

  // XP for this run: 10 per correct answer + a 5 XP completion bonus
  const xpEarned = score * 10 + 5;

  useEffect(() => {
    navigation.setOptions({ title: quiz.title || 'Quiz' });
  }, []);

  // Save the attempt + award XP/streak once, when the quiz finishes
  useEffect(() => {
    if (!finished) return;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      await supabase.from('quiz_attempts').insert({
        quiz_id: quiz.quiz_id,
        user_id: user.id,
        score,
        total: questions.length,
      });
      // Phase 3: feed the concept-mastery engine (best-effort; needs a classroom
      // and tagged questions — untagged/older quizzes simply contribute nothing).
      if (classroomId && outcomes.current.length) {
        const { error: mErr } = await supabase.rpc('record_concept_results', {
          p_classroom_id: classroomId,
          p_results: outcomes.current,
        });
        if (mErr) console.warn('mastery rpc failed:', mErr.message);
      }
      // Award XP (+ mark the path node complete, if this came from a lesson).
      // For a path lesson we use one atomic RPC so completion and XP either both
      // land or neither does — no more "lesson done but no XP" drift. Both paths
      // return the same award shape (awarded / streak / daily_xp / daily_goal).
      const { data, error } = lesson?.id
        ? await supabase.rpc('complete_lesson_and_award_xp', {
            p_lesson_id: lesson.id,
            p_score: score,
            p_total: questions.length,
            p_amount: xpEarned,
          })
        : await supabase.rpc('award_xp', { amount: xpEarned });
      if (error) {
        console.warn('award/completion failed:', error);
        setAwardErr(error.message || 'Unknown error');
      } else if (data) {
        setAward(data);
      }
    })();
  }, [finished]);

  function restart() {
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
    const pct = Math.round((score / questions.length) * 100);
    const passed = pct >= 70;
    const ace = pct === 100;
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.center}>
          <FoxBody size={84} mood={passed ? 'cheer' : 'sad'} style={{ marginBottom: space.md }} />
          <Text style={styles.resultTitle}>{ace ? 'Perfect score.' : passed ? 'You know this.' : 'Almost. Go again?'}</Text>

          <View style={styles.scoreCard}>
            <Text style={styles.resultScore}>{score} / {questions.length}</Text>
            <AnimatedBar progress={pct / 100} color={passed ? palette.green : palette.orange} track={palette.track} height={10} style={styles.resultBar} />
            <Text style={styles.resultPct}>{pct}% correct</Text>
          </View>

          {award && (
            <View style={styles.xpCard}>
              <Text style={styles.xpEarned}>+{award.awarded} XP</Text>
              <View style={styles.inlineRow}>
                <Icon name="flame" size={16} color={palette.orange} />
                <Text style={styles.streakLine}>
                  {award.current_streak}-day streak{award.streak_increased ? ', one more than yesterday' : ''}
                </Text>
              </View>
              {award.daily_xp >= award.daily_goal ? (
                <Text style={styles.goalDone}>Daily goal reached</Text>
              ) : (
                <Text style={styles.goalProg}>{award.daily_xp} / {award.daily_goal} XP toward today's goal</Text>
              )}
            </View>
          )}

          {awardErr && (
            <Text style={styles.awardErr}>XP didn't save: {awardErr}</Text>
          )}

          <View style={styles.footerStretch}>
            <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: palette.primary }]} onPress={restart} activeOpacity={0.85}>
              <Text style={styles.primaryBtnText}>Try again</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.secondaryBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
              <Text style={styles.secondaryBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // ---------- Question screen ----------
  const q = questions[index];
  const isCorrect = selected === q.correct_index;
  const isLast = index + 1 >= questions.length;
  const progress = ((index + (checked ? 1 : 0)) / questions.length) * 100;

  function onAction() {
    if (selected === null) return;
    if (!checked) {
      setChecked(true);
      const right = selected === q.correct_index;
      if (right) setScore((s) => s + 1); else shake();
      setPeek({ kind: right ? 'right' : 'wrong', key: `a${index}` });
      if (q.concept_key) {
        outcomes.current.push({
          concept_key: q.concept_key,
          label: q.concept_label,
          topic_id: lesson?.topic_id ?? null,
          outcome: right ? 1 : 0,
        });
      }
    } else if (isLast) {
      setFinished(true);
    } else {
      setIndex((i) => i + 1);
      setSelected(null);
      setChecked(false);
    }
  }

  // returns { box, txt, icon } style decisions per choice
  function choiceState(i) {
    if (!checked) {
      return i === selected
        ? { box: styles.choiceSelected, txt: styles.choiceTextSelected, icon: null }
        : { box: styles.choice, txt: styles.choiceText, icon: null };
    }
    if (i === q.correct_index) return { box: styles.choiceCorrect, txt: styles.choiceTextCorrect, icon: 'checkmark-circle', iconColor: palette.green };
    if (i === selected) return { box: styles.choiceWrong, txt: styles.choiceTextWrong, icon: 'close-circle', iconColor: palette.red };
    return { box: styles.choice, txt: styles.choiceText, icon: null };
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Ionicons name="close" size={28} color={palette.hint} />
        </TouchableOpacity>
        <AnimatedBar progress={progress / 100} color={palette.green} track={palette.track} height={8} style={{ flex: 1 }} />
        <Text style={styles.counter}>{index + 1} / {questions.length}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.askRow}>
          <Text style={styles.question}>{q.question}</Text>
        </View>
        {q.choices.map((choice, i) => {
          const st = choiceState(i);
          return (
            <Animated.View key={i} style={checked && i === selected && !isCorrect ? shakeStyle : null}>
              <PressScale style={st.box} scaleTo={0.97} disabled={checked} onPress={() => setSelected(i)}>
                <Text style={[st.txt, { flex: 1 }]}>{choice}</Text>
                {st.icon ? <Ionicons name={st.icon} size={22} color={st.iconColor} /> : null}
              </PressScale>
            </Animated.View>
          );
        })}
      </ScrollView>

      {checked && (
        <FadeIn key={index} style={[styles.feedback, isCorrect ? styles.feedbackGood : styles.feedbackBad]}>
          <View style={styles.feedbackHead}>
            <Ionicons name={isCorrect ? 'checkmark-circle' : 'close-circle'} size={24} color={isCorrect ? palette.green : palette.red} />
            <Text style={[styles.feedbackTitle, isCorrect ? styles.feedbackTitleGood : styles.feedbackTitleBad]}>
              {isCorrect ? 'Right.' : 'Not quite.'}
            </Text>
          </View>
          {q.explanation ? <Text style={styles.feedbackText}>{q.explanation}</Text> : null}
        </FadeIn>
      )}

      <KitPeek event={peek} />

      <View style={styles.footer}>
        <TouchableOpacity
          style={[
            styles.primaryBtn,
            selected === null
              ? styles.btnDisabled
              : { backgroundColor: checked ? (isCorrect ? palette.green : palette.orange) : palette.primary },
          ]}
          onPress={onAction}
          disabled={selected === null}
          activeOpacity={0.85}
        >
          <Text style={[styles.primaryBtnText, selected === null && styles.btnTextDisabled]}>
            {!checked ? 'Check' : isLast ? 'Finish' : 'Continue'}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },

  askRow: { gap: space.lg, marginBottom: space.xxl, marginTop: space.sm },
  emptyText: { fontSize: 16, color: palette.inkSoft, fontWeight: '500' },

  topBar: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.sm },
  counter: { fontSize: 13, color: palette.inkSoft, fontWeight: '600' },

  body: { padding: space.xl },
  question: { fontFamily: fonts.displayBold, fontSize: 28, color: palette.ink, lineHeight: 34, letterSpacing: -0.4 },

  choice: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, padding: 18, minHeight: 60, marginBottom: space.md, backgroundColor: palette.bgSoft, borderWidth: 2, borderColor: palette.bgSoft },
  choiceSelected: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, padding: 18, marginBottom: space.md, backgroundColor: palette.bg, borderWidth: 2, borderColor: palette.primary, backgroundColor: palette.primarySoft },
  choiceCorrect: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, padding: 18, marginBottom: space.md, backgroundColor: palette.bg, borderWidth: 2, borderColor: palette.green, backgroundColor: palette.greenSoft },
  choiceWrong: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, padding: 18, marginBottom: space.md, backgroundColor: palette.bg, borderWidth: 2, borderColor: palette.red, backgroundColor: palette.redSoft },
  choiceText: { fontSize: 17, color: palette.ink, fontWeight: '500' },
  choiceTextSelected: { fontSize: 17, color: palette.primaryDark, fontWeight: '600' },
  choiceTextCorrect: { fontSize: 17, color: palette.greenDark, fontWeight: '600' },
  choiceTextWrong: { fontSize: 17, color: palette.redDark, fontWeight: '600' },

  feedback: { marginHorizontal: space.lg, marginBottom: space.sm, padding: space.lg, borderRadius: radius.lg },
  feedbackGood: { backgroundColor: palette.greenSoft },
  feedbackBad: { backgroundColor: palette.redSoft },
  feedbackHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  feedbackTitle: { fontFamily: fonts.display, fontSize: 20 },
  feedbackTitleGood: { color: palette.greenDark },
  feedbackTitleBad: { color: palette.redDark },
  feedbackText: { fontSize: 15, color: palette.ink, lineHeight: 21 },

  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.lg },
  primaryBtn: { minHeight: 58, justifyContent: 'center', borderRadius: radius.pill, alignItems: 'center' },
  primaryBtnText: { color: palette.white, fontSize: 18, fontWeight: '700' },
  btnDisabled: { backgroundColor: palette.lockedNode },
  btnTextDisabled: { color: palette.lockedText },
  secondaryBtn: { paddingVertical: 16, borderRadius: radius.pill, alignItems: 'center', marginTop: space.sm },
  secondaryBtnText: { color: palette.primary, fontSize: 17, fontWeight: '600' },

  resultEmoji: { fontSize: 72, marginBottom: space.md },
  resultTitle: { ...type.h1, marginBottom: space.xl },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.sm },
  scoreCard: { alignSelf: 'stretch', alignItems: 'center', paddingVertical: space.md, marginBottom: space.lg },
  resultScore: { fontFamily: fonts.displayBold, fontSize: 72, letterSpacing: -1.5, color: palette.ink },
  resultBar: { width: '70%', marginTop: space.md },
  resultPct: { fontSize: 15, color: palette.inkSoft, marginTop: space.sm, fontWeight: '500' },

  xpCard: { alignSelf: 'stretch', alignItems: 'center', paddingVertical: 18, paddingHorizontal: 24, marginBottom: space.xl, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line },
  xpEarned: { fontFamily: fonts.displayBold, fontSize: 32, color: palette.primary },
  streakLine: { fontSize: 15, color: palette.ink },
  goalDone: { fontSize: 14, color: palette.greenDark, fontWeight: '600', marginTop: 6 },
  goalProg: { fontSize: 14, color: palette.inkSoft, marginTop: 6, fontWeight: '500' },
  awardErr: { fontSize: 13, color: palette.redDark, textAlign: 'center', marginBottom: space.xl, paddingHorizontal: 20 },

  footerStretch: { alignSelf: 'stretch' },
});
