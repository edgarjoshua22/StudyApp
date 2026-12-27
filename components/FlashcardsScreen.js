import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  PanResponder,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiFetch } from '../lib/api';
import { keepsInSession, previewInterval, schedule } from '../lib/srs';
import { supabase } from '../lib/supabase';
import { fonts, palette, radius, shadow, space, type } from '../lib/theme';
import { speak, stopSpeaking } from '../lib/voice';
import PracticeSheet from './PracticeSheet';
import { Fox } from './ui';
import { Text, TextInput } from './ui/AppText';
import KeyboardRoom from './ui/KeyboardRoom';

const SWIPE = 110; // how far a card must travel to count as a swipe

// Review a due-flashcard queue with SM-2 scheduling. Cards can be scoped to one
// classroom (route.params.classroom) or the whole account (the Today "Review"
// tile). RLS restricts every query to the signed-in user's own cards, so we
// never filter by user_id ourselves.
// Three self-grade buttons, left-to-right, mapped onto SM-2 grades.
// Traffic-light colours so the difficulty is obvious at a glance.
const GRADE_BUTTONS = [
  { label: 'Easy', grade: 'easy', color: palette.green, soft: palette.greenSoft },
  { label: 'Medium', grade: 'good', color: palette.orange, soft: palette.orangeSoft },
  { label: 'Hard', grade: 'hard', color: palette.red, soft: palette.redSoft },
];
// Active-recall verdicts map onto the SM-2 grades.
const VERDICT_GRADE = { incorrect: 'again', partial: 'hard', correct: 'good', excellent: 'easy' };
// SM-2 grade -> Phase 3 concept-mastery outcome in [0,1] (EMA target).
const GRADE_OUTCOME = { again: 0, hard: 0.4, good: 0.8, easy: 1 };
const VERDICT_META = {
  incorrect: { label: 'Keep practising', color: palette.red },
  partial: { label: 'Almost', color: palette.orange },
  correct: { label: 'Correct', color: palette.green },
  excellent: { label: 'Excellent!', color: palette.blue },
};

export default function FlashcardsScreen({ route, navigation }) {
  const classroom = route.params?.classroom || null;

  const [mode, setMode] = useState('flip'); // 'flip' (self-grade) | 'recall' (AI-graded)
  const [loading, setLoading] = useState(true);
  const [queue, setQueue] = useState([]); // remaining cards this session
  const [flipped, setFlipped] = useState(false);
  const [reviewed, setReviewed] = useState(0); // distinct grades applied
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [genMsg, setGenMsg] = useState('');

  const [pickerOpen, setPickerOpen] = useState(false);
  const [cardIds, setCardIds] = useState(route.params?.cardIds || null); // a set just made
  const [talking, setTalking] = useState('idle'); // 'idle' | 'loading' | 'playing'

  // Recall-mode state
  const [answer, setAnswer] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null); // {verdict,feedback} | {fallback:true} | null

  const card = queue[0] || null;

  function resetCardState() {
    stopSpeaking();
    setTalking('idle');
    setFlipped(false);
    setAnswer('');
    setResult(null);
  }

  useEffect(() => {
    load();
  }, [cardIds]);
  useEffect(() => () => stopSpeaking(), []);

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from('flashcards')
      .select('id,front,back,ease,interval_days,repetitions,classroom_id,concept_key,concept_label')
      .order('due_at', { ascending: true })
      .limit(60);
    // A set the student just made shows all its cards; otherwise only what's due.
    if (cardIds?.length) q = q.in('id', cardIds);
    else q = q.lte('due_at', new Date().toISOString());
    if (classroom) q = q.eq('classroom_id', classroom.id);
    const { data } = await q;
    setQueue(data || []);
    resetCardState();
    setLoading(false);
  }, [classroom, cardIds]);

  async function grade(g) {
    if (!card || saving) return;
    setSaving(true);
    const next = schedule(card, g);
    // Persist SM-2 state. RLS ensures we can only touch our own card.
    await supabase.from('flashcards').update(next).eq('id', card.id);
    // Phase 3: feed the concept-mastery engine (best-effort; untagged cards skip).
    if (card.concept_key && card.classroom_id) {
      supabase
        .rpc('record_concept_results', {
          p_classroom_id: card.classroom_id,
          p_results: [
            {
              concept_key: card.concept_key,
              label: card.concept_label,
              outcome: GRADE_OUTCOME[g] ?? 0,
            },
          ],
        })
        .then(({ error }) => {
          if (error) console.warn('mastery rpc failed:', error.message);
        });
    }
    setReviewed((n) => n + 1);

    setQueue((prev) => {
      const [first, ...rest] = prev;
      // 'Again' keeps the card in this session (relearning) — send it to the back
      // with its freshly-lowered state so the preview stays honest.
      return keepsInSession(g) ? [...rest, { ...first, ...next }] : rest;
    });
    resetCardState();
    setSaving(false);
  }

  // Recall mode: grade the typed answer with the AI, then map its verdict to SM-2.
  // If grading is unavailable, degrade to manual self-grade so the session never
  // dead-ends on a failed LLM call.
  async function checkAnswer() {
    if (!card || checking || !answer.trim()) return;
    setChecking(true);
    try {
      const res = await apiFetch('/grade-answer', {
        method: 'POST',
        body: JSON.stringify({ prompt: card.front, reference: card.back, answer: answer.trim() }),
      });
      const data = await res.json();
      if (data.error || !data.verdict) setResult({ fallback: true });
      else setResult({ verdict: data.verdict, feedback: data.feedback });
    } catch (_) {
      setResult({ fallback: true });
    } finally {
      setChecking(false);
    }
  }

  function switchMode(m) {
    if (m === mode) return;
    setMode(m);
    resetCardState();
  }

  function openPicker() {
    if (classroom) setPickerOpen(true);
  }

  function readAloud() {
    if (!card) return;
    if (talking !== 'idle') {
      stopSpeaking();
      setTalking('idle');
      return;
    }
    speak(flipped ? card.back : card.front, { onState: setTalking });
  }
  function stopTalk() {
    stopSpeaking();
    setTalking('idle');
  }

  const done = !loading && queue.length === 0;

  // Award a little XP the first time a session clears (reinforces the daily habit).
  useEffect(() => {
    if (!done || reviewed === 0) return;
    (async () => {
      try {
        await supabase.rpc('award_xp', { amount: Math.min(reviewed * 2, 40) });
      } catch (_) {}
    })();
  }, [done]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Top bar */}
      <View style={styles.topbar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} hitSlop={10}>
          <Ionicons name="chevron-back" size={26} color={palette.ink} />
        </TouchableOpacity>
        <Text style={styles.topTitle} numberOfLines={3}>
          {classroom ? classroom.name : 'Daily review'}
        </Text>
        <Text style={styles.counter}>{loading || done ? '' : queue.length}</Text>
      </View>

      {!loading && !done ? (
        <View style={styles.segment}>
          {['flip', 'recall'].map((m) => (
            <TouchableOpacity
              key={m}
              style={[styles.segBtn, mode === m && styles.segBtnOn]}
              onPress={() => switchMode(m)}
              activeOpacity={0.85}
            >
              <Text style={[styles.segText, mode === m && styles.segTextOn]}>
                {m === 'flip' ? 'Flip cards' : 'Type the answer'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={palette.primary} size="large" />
        </View>
      ) : done ? (
        <View style={styles.center}>
          <Fox size={110} mood={reviewed ? 'cheer' : 'happy'} sticker />
          <Text style={styles.doneTitle}>{reviewed ? 'Review complete!' : 'Nothing due'}</Text>
          <Text style={styles.doneSub}>
            {reviewed
              ? `You reviewed ${reviewed} card${reviewed === 1 ? '' : 's'}. Come back when more are due.`
              : classroom
                ? 'No cards are due right now. Make some from any lessons or handouts, finished or not.'
                : 'No cards are due right now. Check back later.'}
          </Text>
          {genMsg ? <Text style={styles.genMsg}>{genMsg}</Text> : null}
          {classroom ? (
            <TouchableOpacity style={styles.doneBtn} onPress={openPicker} activeOpacity={0.85}>
              <Text style={styles.doneBtnText}>Make new cards</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.doneBtn}
              onPress={() => navigation.goBack()}
              activeOpacity={0.85}
            >
              <Text style={styles.doneBtnText}>Done</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : mode === 'recall' ? (
        <KeyboardRoom style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.cardWrap} keyboardShouldPersistTaps="handled">
            <View style={styles.promptCard}>
              <Text style={styles.promptTag}>Write it from memory</Text>
              <Text style={styles.promptText}>{card.front}</Text>
            </View>

            {!result ? (
              <TextInput
                style={styles.answerInput}
                placeholder="Type what you remember…"
                placeholderTextColor={palette.hint}
                value={answer}
                onChangeText={setAnswer}
                multiline
                editable={!checking}
              />
            ) : (
              <View style={styles.resultCard}>
                <Text
                  style={[
                    styles.verdict,
                    {
                      color: result.verdict ? VERDICT_META[result.verdict].color : palette.inkSoft,
                    },
                  ]}
                >
                  {result.verdict ? VERDICT_META[result.verdict].label : 'Grade yourself'}
                </Text>
                {result.feedback ? <Text style={styles.feedback}>{result.feedback}</Text> : null}
                {result.fallback ? (
                  <Text style={styles.feedback}>
                    Auto-grading is unavailable right now — compare with the answer and grade
                    yourself.
                  </Text>
                ) : null}
                <Text style={styles.refLabel}>Answer</Text>
                <Text style={styles.refText}>{card.back}</Text>
              </View>
            )}
          </ScrollView>

          {!result ? (
            <View style={styles.grades}>
              <TouchableOpacity
                style={[styles.revealBtn, (checking || !answer.trim()) && styles.dim]}
                onPress={checkAnswer}
                disabled={checking || !answer.trim()}
                activeOpacity={0.85}
              >
                {checking ? (
                  <ActivityIndicator color={palette.white} />
                ) : (
                  <Text style={styles.revealText}>Check answer</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : result.verdict ? (
            <View style={styles.grades}>
              <TouchableOpacity
                style={[styles.revealBtn, saving && styles.dim]}
                onPress={() => grade(VERDICT_GRADE[result.verdict])}
                disabled={saving}
                activeOpacity={0.85}
              >
                <Text style={styles.revealText}>Next</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.grades}>
              {GRADE_BUTTONS.map((b) => (
                <TouchableOpacity
                  key={b.grade}
                  style={[styles.gradeBtn, { backgroundColor: b.soft }, saving && styles.dim]}
                  onPress={() => grade(b.grade)}
                  disabled={saving}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.gradeLabel, { color: b.color }]}>{b.label}</Text>
                  <Text style={[styles.gradeInt, { color: b.color }]}>
                    {previewInterval(card, b.grade)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </KeyboardRoom>
      ) : (
        <>
          <SwipeDeck
            card={card}
            nextCard={queue[1]}
            flipped={flipped}
            onFlip={() => {
              stopTalk();
              setFlipped((f) => !f);
            }}
            onSwipe={(dir) => grade(dir === 'right' ? 'good' : 'again')}
            talking={talking}
            onSpeak={readAloud}
            onMore={classroom ? openPicker : null}
          />
          <View style={styles.grades}>
            <TouchableOpacity
              style={[styles.gradeBtn, { backgroundColor: palette.redSoft }, saving && styles.dim]}
              onPress={() => grade('again')}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel="Still learning, see it again"
            >
              <Ionicons name="arrow-back" size={18} color={palette.red} />
              <Text style={[styles.gradeLabel, { color: palette.red }]}>Still learning</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.gradeBtn,
                { backgroundColor: palette.greenSoft },
                saving && styles.dim,
              ]}
              onPress={() => grade('good')}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel={`Got it, next review ${previewInterval(card, 'good')}`}
            >
              <Ionicons name="arrow-forward" size={18} color={palette.green} />
              <Text style={[styles.gradeLabel, { color: palette.green }]}>Got it</Text>
              <Text style={[styles.gradeInt, { color: palette.green }]}>
                {previewInterval(card, 'good')}
              </Text>
            </TouchableOpacity>
          </View>
        </>
      )}

      <PracticeSheet
        visible={pickerOpen}
        kind="cards"
        classroom={classroom}
        onClose={() => setPickerOpen(false)}
        onReady={(data) => {
          setPickerOpen(false);
          setReviewed(0);
          setCardIds(data.ids?.length ? data.ids : null);
          if (!data.ids?.length) load();
        }}
      />
    </SafeAreaView>
  );
}

// A stack of cards: drag the top one right if you knew it, left to see it again.
// Tap it to turn it over. The next card waits underneath.
function SwipeDeck({ card, nextCard, flipped, onFlip, onSwipe, talking, onSpeak, onMore }) {
  const pos = useRef(new Animated.ValueXY()).current;
  const width = Dimensions.get('window').width;
  const swipeRef = useRef(onSwipe);
  swipeRef.current = onSwipe;
  const flipRef = useRef(onFlip);
  flipRef.current = onFlip;

  useEffect(() => {
    pos.setValue({ x: 0, y: 0 });
  }, [card?.id]);

  const fling = (dir) => {
    Animated.timing(pos, {
      toValue: { x: dir === 'right' ? width * 1.2 : -width * 1.2, y: 0 },
      duration: 220,
      useNativeDriver: true,
    }).start(() => swipeRef.current(dir));
  };
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: Animated.event([null, { dx: pos.x, dy: pos.y }], {
        useNativeDriver: false,
      }),
      onPanResponderRelease: (_e, g) => {
        if (g.dx > SWIPE) fling('right');
        else if (g.dx < -SWIPE) fling('left');
        else
          Animated.spring(pos, {
            toValue: { x: 0, y: 0 },
            friction: 6,
            useNativeDriver: true,
          }).start();
      },
    }),
  ).current;

  const rotate = pos.x.interpolate({
    inputRange: [-width, 0, width],
    outputRange: ['-12deg', '0deg', '12deg'],
  });
  const gotIt = pos.x.interpolate({
    inputRange: [0, SWIPE],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const again = pos.x.interpolate({
    inputRange: [-SWIPE, 0],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const under = pos.x.interpolate({
    inputRange: [-width, 0, width],
    outputRange: [1, 0.95, 1],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.deck}>
      {nextCard ? (
        <Animated.View style={[styles.card, styles.cardUnder, { transform: [{ scale: under }] }]}>
          <Text style={styles.cardText} numberOfLines={6}>
            {nextCard.front}
          </Text>
        </Animated.View>
      ) : null}
      <Animated.View
        {...pan.panHandlers}
        style={[
          styles.card,
          flipped && styles.cardFlipped,
          { transform: [{ translateX: pos.x }, { translateY: pos.y }, { rotate }] },
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.95}
          onPress={() => flipRef.current()}
          style={styles.cardTap}
          accessibilityRole="button"
          accessibilityLabel={
            flipped
              ? `Answer: ${card.back}. Tap to see the question`
              : `Question: ${card.front}. Tap to see the answer`
          }
        >
          <Text style={styles.cardTag}>{flipped ? 'answer' : 'question'}</Text>
          <Text style={styles.cardText}>{flipped ? card.back : card.front}</Text>
          <Text style={styles.tapHint}>
            {flipped ? 'Swipe right if you knew it, left to see it again' : 'Tap to turn it over'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.speakBtn}
          onPress={onSpeak}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={talking === 'idle' ? 'Read this card aloud' : 'Stop reading'}
        >
          {talking === 'loading' ? (
            <ActivityIndicator color={palette.ink} />
          ) : (
            <Ionicons
              name={talking === 'playing' ? 'stop-circle-outline' : 'volume-high-outline'}
              size={24}
              color={palette.ink}
            />
          )}
        </TouchableOpacity>
        {onMore ? (
          <TouchableOpacity
            style={styles.reloadBtn}
            onPress={onMore}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Make new cards"
          >
            <Ionicons name="add-circle-outline" size={24} color={palette.ink} />
          </TouchableOpacity>
        ) : null}
        <Animated.View
          pointerEvents="none"
          style={[styles.stamp, styles.stampRight, { opacity: gotIt }]}
        >
          <Text style={[styles.stampText, { color: palette.green }]}>got it</Text>
        </Animated.View>
        <Animated.View
          pointerEvents="none"
          style={[styles.stamp, styles.stampLeft, { opacity: again }]}
        >
          <Text style={[styles.stampText, { color: palette.redPen }]}>again</Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bgSoft },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: space.xxl },

  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    gap: space.sm,
  },
  backBtn: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },
  topTitle: { flex: 1, fontSize: 17, fontWeight: '800', color: palette.ink },
  counter: {
    fontSize: 16,
    fontWeight: '800',
    color: palette.inkSoft,
    minWidth: 24,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },

  segment: {
    flexDirection: 'row',
    backgroundColor: palette.bg,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: palette.ink,
    padding: 3,
    marginHorizontal: space.xl,
    marginBottom: space.xs,
  },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: radius.pill, alignItems: 'center' },
  segBtnOn: { backgroundColor: palette.primary },
  segText: { fontSize: 14, fontWeight: '800', color: palette.inkSoft },
  segTextOn: { color: palette.white },

  cardWrap: { flexGrow: 1, justifyContent: 'center', padding: space.xl },

  // Recall mode
  promptCard: {
    backgroundColor: palette.bg,
    borderRadius: radius.xl,
    padding: space.xl,
    ...shadow.card,
  },
  promptTag: {
    fontFamily: fonts.hand,
    fontSize: 22,
    color: palette.redPen,
    marginBottom: space.sm,
  },
  promptText: { fontSize: 20, fontWeight: '800', color: palette.ink, lineHeight: 28 },
  answerInput: {
    marginTop: space.lg,
    backgroundColor: palette.bg,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: palette.ink,
    padding: space.lg,
    minHeight: 120,
    fontSize: 16,
    color: palette.ink,
    textAlignVertical: 'top',
  },
  resultCard: {
    marginTop: space.lg,
    backgroundColor: palette.bg,
    borderRadius: radius.lg,
    padding: space.lg,
    ...shadow.card,
  },
  verdict: { fontSize: 18, fontWeight: '800' },
  feedback: { fontSize: 15, color: palette.ink, lineHeight: 22, marginTop: space.sm },
  refLabel: { fontSize: 14, fontWeight: '700', color: palette.inkSoft, marginTop: space.lg },
  refText: {
    fontSize: 15,
    color: palette.inkSoft,
    lineHeight: 22,
    marginTop: 4,
    fontWeight: '600',
  },

  card: {
    borderRadius: radius.lg,
    padding: space.xxl,
    minHeight: 280,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadow.card,
    borderLeftWidth: 8,
    borderLeftColor: palette.redPen,
  },
  cardFlipped: { backgroundColor: palette.note, borderLeftColor: palette.noteEdge },
  reloadBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardTag: { fontFamily: fonts.hand, color: palette.redPen, fontSize: 24, marginBottom: space.md },
  cardText: {
    color: palette.ink,
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 31,
  },
  tapHint: { color: palette.inkSoft, fontSize: 15, fontWeight: '500', marginTop: space.xl },

  grades: { flexDirection: 'row', gap: space.sm, padding: space.lg },
  gradeBtn: {
    flex: 1,
    borderRadius: radius.lg,
    paddingVertical: 12,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  gradeLabel: { fontSize: 15, fontWeight: '800' },
  gradeInt: { fontSize: 13, fontWeight: '700', opacity: 0.9 },
  dim: { opacity: 0.6 },
  revealBtn: {
    flex: 1,
    borderRadius: radius.lg,
    paddingVertical: 16,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.primary,
  },
  revealText: { color: palette.white, fontSize: 16, fontWeight: '800' },

  doneEmoji: { fontSize: 60, marginBottom: space.md },
  doneTitle: { fontSize: 24, fontWeight: '800', color: palette.ink },
  doneSub: {
    fontSize: 15,
    color: palette.inkSoft,
    textAlign: 'center',
    marginTop: space.sm,
    lineHeight: 22,
  },
  doneBtn: {
    marginTop: space.xl,
    backgroundColor: palette.primary,
    borderRadius: radius.lg,
    paddingVertical: 14,
    paddingHorizontal: 40,
    minHeight: 52,
    justifyContent: 'center',
  },
  doneBtnText: { color: palette.white, fontSize: 16, fontWeight: '800' },
  genMsg: {
    marginTop: space.lg,
    fontSize: 13,
    color: palette.inkSoft,
    textAlign: 'center',
    fontWeight: '600',
  },

  deck: { flex: 1, justifyContent: 'center', paddingHorizontal: space.xl },
  cardUnder: { position: 'absolute', left: space.xl, right: space.xl, opacity: 0.9 },
  cardTap: { alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch', minHeight: 240 },
  speakBtn: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stamp: {
    position: 'absolute',
    top: 18,
    borderWidth: 3,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    transform: [{ rotate: '-8deg' }],
  },
  stampRight: { left: 60, borderColor: palette.green },
  stampLeft: { right: 60, borderColor: palette.redPen, transform: [{ rotate: '8deg' }] },
  stampText: { fontFamily: fonts.hand, fontSize: 28 },
});
