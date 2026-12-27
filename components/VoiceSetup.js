import { useKeepAwake } from 'expo-keep-awake';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { prepare } from '../lib/guided';
import { fonts, palette, space } from '../lib/theme';
import { downloadVoice, useVoiceModel, VOICE_MB } from '../lib/voiceModel';
import Exercise from './Exercise';
import { AnimatedBar, FadeIn, Fox, GradientButton } from './ui';
import { Text } from './ui/AppText';

// While the voice loads, the student meets the app by using it.
const PAGES = [
  {
    title: 'Your handouts become lessons',
    text: 'Add a PDF from class. Kit splits it into short lessons, in the right order.',
    try: {
      type: 'order',
      question: 'How does it start?',
      items: ['Add your handout', 'Kit makes a path', 'Open your first lesson'],
    },
  },
  {
    title: 'Kit explains, then you try',
    text: 'One idea at a time, with an example and a hint. If you miss one, it comes back later.',
    try: {
      type: 'choice',
      question: 'You miss a question. What happens?',
      choices: [
        'It comes back at the end',
        'You lose a life',
        'The lesson is over',
        'Kit gets angry',
      ],
      correct_index: 0,
    },
  },
  {
    title: 'Listen on the way to school',
    text: 'Kit reads your lessons aloud, even without internet. That is what is loading now.',
    try: {
      type: 'truefalse',
      question: 'Kit can read to you without internet.',
      answer: true,
    },
  },
];

// Part of the setup: gets Kit's voice onto the phone. There is no "later" button, but if
// the download fails the student may go on, and this page returns at the next start.
export default function VoiceSetup({ onLater }) {
  useKeepAwake();
  const voice = useVoiceModel();
  const [err, setErr] = useState(null);
  const [page, setPage] = useState(0);
  const [ex, setEx] = useState(() => prepare(PAGES[0].try));
  const [answer, setAnswer] = useState(null);

  // If the setup questions already started it, this joins the same download.
  function get() {
    setErr(null);
    downloadVoice().catch((e) => setErr(e.message));
  }
  useEffect(get, []);

  function open(i) {
    setPage(i);
    setEx(prepare(PAGES[i].try));
    setAnswer(null);
  }

  const pct = Math.round(voice.progress * 100);
  const answered = ex.type === 'order' ? answer?.length === ex.items.length : answer != null;
  const { title, text } = PAGES[page];
  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.body}>
        <Fox size={92} mood={answered ? 'cheer' : 'idle'} style={{ alignSelf: 'center' }} />
        <FadeIn key={page}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.text}>{text}</Text>
          <Exercise ex={ex} answer={answer} onAnswer={setAnswer} checked={answered} />
        </FadeIn>
        <TouchableOpacity
          style={styles.next}
          onPress={() => open((page + 1) % PAGES.length)}
          accessibilityRole="button"
        >
          <Text style={styles.nextText}>Show me something else</Text>
        </TouchableOpacity>
      </ScrollView>

      <View style={styles.footer}>
        {err ? (
          <>
            <Text style={styles.err}>{err}</Text>
            <GradientButton title="Try again" onPress={get} />
            <TouchableOpacity style={styles.next} onPress={onLater} accessibilityRole="button">
              <Text style={styles.nextText}>Go on without the voice for now</Text>
            </TouchableOpacity>
          </>
        ) : (
          <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }}>
            <View style={styles.row}>
              <Text style={styles.loading}>Getting Kit's voice</Text>
              <Text style={styles.loading}>{pct}%</Text>
            </View>
            <AnimatedBar
              progress={voice.progress}
              color={palette.primary}
              track={palette.grid}
              height={10}
            />
            <Text style={styles.about}>
              {VOICE_MB} MB, only once. Wi-Fi is best. Keep StudyApp open until it's done.
            </Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  body: { padding: space.xl, flexGrow: 1 },
  title: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 33,
    letterSpacing: -0.5,
    color: palette.ink,
    textAlign: 'center',
    marginTop: space.md,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 17,
    lineHeight: 24,
    color: palette.inkSoft,
    textAlign: 'center',
    marginTop: space.sm,
    marginBottom: space.xl,
  },
  next: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: space.sm },
  nextText: { fontFamily: fonts.ui, fontSize: 16, color: palette.primary },
  footer: {
    padding: space.xl,
    borderTopWidth: 1,
    borderTopColor: palette.line,
    backgroundColor: palette.bg,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: space.sm },
  loading: { fontFamily: fonts.ui, fontSize: 16, color: palette.ink },
  about: { fontFamily: fonts.body, fontSize: 14, color: palette.inkSoft, marginTop: space.sm },
  err: { fontFamily: fonts.body, fontSize: 15, color: palette.red, marginBottom: space.md },
});
