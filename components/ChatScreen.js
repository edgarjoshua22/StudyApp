import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiFetch } from '../lib/api';
import { supabase } from '../lib/supabase';
import { fonts, palette, radius, shadow, space } from '../lib/theme';
import { Fox, KitNote, Paper, RichText } from './ui';
import { Text, TextInput } from './ui/AppText';
import KeyboardRoom from './ui/KeyboardRoom';

const LAST_CLASS = 'chat.lastClassroom';

// Rotating placeholder while the tutor works (handouts first, then reasoning).
const STAGES = ['Thinking…', 'Checking your handouts…', 'Writing it up…'];

// Explainer chips. Each RESTYLES the tutor's last answer (handled server-side by
// /ask?style=…) rather than asking a new question — so it never re-runs retrieval.
const EXPLAIN = [
  { style: 'simple', chip: 'Simpler', say: 'Explain that more simply.' },
  { style: 'analogy', chip: 'Analogy', say: 'Give me an analogy for that.' },
  { style: 'example', chip: 'Example', say: 'Show me a worked example.' },
];

export default function ChatScreen({ session, route }) {
  const [classrooms, setClassrooms] = useState([]);
  const [selected, setSelected] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const listRef = useRef(null);
  const [quota, setQuota] = useState(null); // { used, limit } for this subject today

  // Keep the class you picked: a class opened from a subject page wins, then
  // the one you used last (saved on the phone), then your newest class.
  const wanted = route?.params?.classroomId;
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        const { data } = await supabase
          .from('classrooms')
          .select('*')
          .order('created_at', { ascending: false });
        if (!active) return;
        const list = data || [];
        setClassrooms(list);
        const saved = await AsyncStorage.getItem(LAST_CLASS).catch(() => null);
        setSelected(
          (cur) =>
            list.find((c) => c.id === wanted) ||
            (cur && list.find((c) => c.id === cur.id)) ||
            list.find((c) => c.id === saved) ||
            list[0] ||
            null,
        );
      })();
      return () => {
        active = false;
      };
    }, [wanted]),
  );

  function pick(c) {
    setSelected(c);
    setPickerOpen(false);
    AsyncStorage.setItem(LAST_CLASS, c.id).catch(() => {});
  }

  // How many free questions are left for this subject today.
  useEffect(() => {
    setQuota(null);
    if (!selected) return;
    apiFetch(`/ask-quota?classroom_id=${encodeURIComponent(selected.id)}`)
      .then((r) => r.json())
      .then((d) => d && d.limit != null && setQuota({ used: d.used, limit: d.limit }))
      .catch(() => {});
  }, [selected?.id]);

  function clearChat() {
    Alert.alert(
      'Clear this chat?',
      `This deletes your conversation about ${selected.name}. It can't be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            const { error } = await supabase
              .from('chat_messages')
              .delete()
              .eq('classroom_id', selected.id);
            if (error) Alert.alert('Could not clear the chat', error.message);
            else setMessages([]);
          },
        },
      ],
    );
  }

  // Load this classroom's own saved chat history whenever the selection changes.
  // This gives each classroom a dedicated, persistent thread.
  useEffect(() => {
    let active = true;
    if (!selected) {
      setMessages([]);
      return;
    }
    supabase
      .from('chat_messages')
      .select('id,role,text,model,web_sources,created_at')
      .eq('classroom_id', selected.id)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        if (!active) return;
        setMessages(
          (data || []).map((r) => ({
            id: r.id,
            role: r.role,
            text: r.text,
            model: r.model,
            web: Array.isArray(r.web_sources) ? r.web_sources : [],
          })),
        );
        setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 120);
      });
    return () => {
      active = false;
    };
  }, [selected?.id]);

  async function send(opts = {}) {
    const style = opts.style || null;
    const question = style ? opts.say : input.trim();
    if ((!style && !input.trim()) || !selected || loading) return;

    const history = messages
      .filter((m) => m.text && !STAGES.includes(m.text) && !m.text.startsWith('⚠️'))
      .slice(-8)
      .map((m) => ({ role: m.role === 'user' ? 'user' : 'ai', text: m.text }));
    const userMsg = { id: Date.now().toString(), role: 'user', text: question };
    const thinkingId = (Date.now() + 1).toString();
    const thinkingMsg = { id: thinkingId, role: 'ai', text: STAGES[0] };

    // Show the question + a placeholder reply immediately
    setMessages((prev) => [...prev, userMsg, thinkingMsg]);
    if (!style) setInput(''); // keep any typed text only matters for manual sends
    setLoading(true);

    // Persist the question immediately so history survives a failed reply or a
    // closed app.
    supabase
      .from('chat_messages')
      .insert({
        user_id: session.user.id,
        classroom_id: selected.id,
        role: 'user',
        text: question,
      })
      .then(() => {});
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);

    // Staged placeholder: Thinking… -> Searching the web… -> Putting it together…
    let stageIdx = 0;
    const stageTimer = setInterval(() => {
      stageIdx = Math.min(stageIdx + 1, STAGES.length - 1);
      setMessages((prev) =>
        prev.map((m) => (m.id === thinkingId ? { ...m, text: STAGES[stageIdx] } : m)),
      );
    }, 1400);

    try {
      // /ask: question + classroom in the URL, recent history in the body.
      const url =
        `/ask?question=${encodeURIComponent(question)}&classroom_id=${encodeURIComponent(selected.id)}` +
        (style ? `&style=${style}` : '');
      const response = await apiFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ history }),
        timeout: 60000,
      });
      const data = await response.json();
      const answer = data.answer || 'Sorry, I could not find an answer.';
      if (data.limit != null) setQuota({ used: data.used, limit: data.limit });
      if (data.limit_reached) {
        setMessages((prev) =>
          prev.map((m) => (m.id === thinkingId ? { ...m, text: answer, limit: true } : m)),
        );
        return;
      }

      // Save the tutor's reply to this classroom's history.
      supabase
        .from('chat_messages')
        .insert({
          user_id: session.user.id,
          classroom_id: selected.id,
          role: 'ai',
          text: answer,
          model: data.model || null,
          web_sources: Array.isArray(data.web_sources) ? data.web_sources : null,
        })
        .then(() => {});

      // Replace the "Thinking…" bubble with the real answer (+ any web sources)
      setMessages((prev) =>
        prev.map((m) =>
          m.id === thinkingId
            ? { ...m, text: answer, web: Array.isArray(data.web_sources) ? data.web_sources : [] }
            : m,
        ),
      );
    } catch (e) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === thinkingId
            ? {
                ...m,
                text: '⚠️ Kit took too long to answer. Check your connection and ask again.',
                failed: true,
              }
            : m,
        ),
      );
    } finally {
      clearInterval(stageTimer);
      setLoading(false);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }

  // Explainer chips only make sense once the tutor has actually said something.
  const hasAnswer = messages.some(
    (m) => m.role === 'ai' && m.text && !STAGES.includes(m.text) && !m.text.startsWith('⚠️'),
  );

  return (
    <View style={styles.container}>
      <Paper />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {/* Which class you're asking about. Tap to switch; it stays picked. */}
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <Text style={styles.headerLabel}>Asking about</Text>
            {selected && messages.length ? (
              <TouchableOpacity
                onPress={clearChat}
                style={styles.clearBtn}
                accessibilityRole="button"
                accessibilityLabel="Clear this chat"
              >
                <Ionicons name="trash-outline" size={18} color={palette.inkSoft} />
                <Text style={styles.clearText}>Clear chat</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <TouchableOpacity
            style={styles.classPicker}
            onPress={() => setPickerOpen(true)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`Asking about ${selected ? selected.name : 'no class'}. Change class`}
          >
            <Text style={styles.classPickerText}>{selected ? selected.name : 'No class yet'}</Text>
            <Ionicons name="chevron-down" size={20} color={palette.primary} />
          </TouchableOpacity>
        </View>

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: space.lg, flexGrow: 1 }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Fox size={110} sticker />
              <Text style={styles.emptyText}>Ask Kit anything</Text>
              <Text style={styles.emptySub}>
                {selected
                  ? selected.origin === 'ai_course'
                    ? `Kit answers your ${selected.name} questions from what it knows.`
                    : `Kit answers from your ${selected.name} handouts first, then from what it knows.`
                  : 'Add a subject on Home first, then come back with questions.'}
              </Text>
              {selected ? (
                <KitNote style={{ marginTop: space.lg, transform: [{ rotate: '-3deg' }] }}>
                  try: “explain the main idea simply”
                </KitNote>
              ) : null}
            </View>
          }
          renderItem={({ item }) =>
            item.role === 'user' ? (
              <View style={[styles.bubbleRow, styles.rowRight]}>
                <View style={[styles.bubble, styles.userBubble]}>
                  <Text style={styles.userText}>{item.text}</Text>
                </View>
              </View>
            ) : (
              <View style={[styles.bubbleRow, styles.rowLeft]}>
                <View style={styles.aiAvatar}>
                  <Fox size={34} />
                </View>
                <View style={[styles.bubble, styles.aiBubble, item.failed && styles.failBubble]}>
                  {STAGES.includes(item.text) ? (
                    <Text style={styles.waitText}>{item.text}</Text>
                  ) : (
                    <RichText text={item.text.replace(/^⚠️ /, '')} style={styles.aiText} />
                  )}
                  {item.web && item.web.length ? (
                    <View style={styles.sources}>
                      <Text style={styles.sourcesLabel}>From the web</Text>
                      {item.web.slice(0, 3).map((s, i) => (
                        <TouchableOpacity
                          key={i}
                          onPress={() => Linking.openURL(s.url)}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.sourceLink} numberOfLines={1}>
                            {s.title}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  ) : null}
                </View>
              </View>
            )
          }
        />

        <KeyboardRoom>
          {hasAnswer && !loading ? (
            <View style={styles.chipRow}>
              {EXPLAIN.map((e) => (
                <TouchableOpacity
                  key={e.style}
                  style={styles.chip}
                  onPress={() => send({ style: e.style, say: e.say })}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                >
                  <Text style={styles.chipText}>{e.chip}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
          {quota ? (
            <Text style={[styles.quota, quota.used >= quota.limit && styles.quotaOut]}>
              {quota.used >= quota.limit
                ? `No free questions left for ${selected?.name} today. They reset at midnight.`
                : `${quota.limit - quota.used} of ${quota.limit} free questions left today`}
            </Text>
          ) : null}
          <View style={styles.inputBar}>
            <TextInput
              style={styles.textInput}
              placeholder={selected ? `Ask about ${selected.name}` : 'Add a subject first'}
              placeholderTextColor={palette.hint}
              value={input}
              onChangeText={setInput}
              editable={!!selected && !(quota && quota.used >= quota.limit)}
              multiline
              accessibilityLabel="Your question"
            />
            <TouchableOpacity
              style={[styles.sendButton, (!input.trim() || loading) && styles.sendDisabled]}
              onPress={() => send()}
              accessibilityRole="button"
              accessibilityLabel="Send"
            >
              <Ionicons name="arrow-up" size={22} color={palette.white} />
            </TouchableOpacity>
          </View>
        </KeyboardRoom>
      </SafeAreaView>

      <Modal
        visible={pickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerOpen(false)}
      >
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={() => setPickerOpen(false)}
        >
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Ask about which subject?</Text>
            <ScrollView>
              {classrooms.length === 0 ? (
                <Text style={styles.noClass}>No subjects yet. Add one on Home.</Text>
              ) : (
                classrooms.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={styles.option}
                    onPress={() => pick(c)}
                    accessibilityRole="button"
                    accessibilityState={selected?.id === c.id ? { selected: true } : {}}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.optionName}>{c.name}</Text>
                      {c.semester ? <Text style={styles.optionSem}>{c.semester}</Text> : null}
                    </View>
                    {selected?.id === c.id && (
                      <Ionicons name="checkmark-circle" size={24} color={palette.primary} />
                    )}
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bg },
  header: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.md,
    borderBottomWidth: 2,
    borderBottomColor: palette.ink,
    backgroundColor: palette.bg,
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerLabel: { fontFamily: fonts.hand, fontSize: 20, color: palette.redPen },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
    paddingLeft: space.md,
  },
  clearText: { fontFamily: fonts.ui, fontSize: 14, color: palette.inkSoft },
  quota: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: palette.inkSoft,
    textAlign: 'center',
    paddingTop: space.sm,
  },
  quotaOut: { color: palette.redPen, fontFamily: fonts.ui, paddingHorizontal: space.lg },
  classPicker: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 },
  classPickerText: {
    fontFamily: fonts.display,
    fontSize: 22,
    lineHeight: 27,
    color: palette.ink,
    flexShrink: 1,
  },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30 },
  emptyText: { fontFamily: fonts.display, fontSize: 24, color: palette.ink, marginTop: space.md },
  emptySub: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: palette.inkSoft,
    textAlign: 'center',
    marginTop: space.sm,
    lineHeight: 22,
  },

  bubbleRow: {
    marginBottom: space.md,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.sm,
  },
  rowRight: { justifyContent: 'flex-end' },
  rowLeft: { justifyContent: 'flex-start' },
  aiAvatar: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  bubble: {
    maxWidth: '80%',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: palette.ink,
  },
  userBubble: {
    backgroundColor: palette.primary,
    borderColor: palette.primaryDark,
    borderBottomRightRadius: 4,
  },
  aiBubble: { backgroundColor: palette.bg, borderBottomLeftRadius: 4 },
  failBubble: { borderColor: palette.redPen, borderStyle: 'dashed' },
  userText: { fontFamily: fonts.body, color: palette.white, fontSize: 16, lineHeight: 22 },
  aiText: { color: palette.ink, fontSize: 16, lineHeight: 23 },
  waitText: { fontFamily: fonts.hand, fontSize: 22, color: palette.primary },
  sources: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1.5,
    borderTopColor: palette.rule,
    borderStyle: 'dashed',
    gap: 3,
  },
  sourcesLabel: { fontFamily: fonts.ui, fontSize: 13, color: palette.inkSoft, marginBottom: 2 },
  sourceLink: {
    fontFamily: fonts.ui,
    fontSize: 14,
    color: palette.primary,
    textDecorationLine: 'underline',
  },

  chipRow: {
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    gap: space.sm,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chip: {
    backgroundColor: palette.bg,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: palette.ink,
    paddingHorizontal: 16,
    minHeight: 40,
    justifyContent: 'center',
  },
  chipText: { fontFamily: fonts.ui, fontSize: 15, color: palette.ink },

  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: space.md,
    gap: space.sm,
    backgroundColor: 'transparent',
  },
  textInput: {
    flex: 1,
    backgroundColor: palette.bg,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: palette.ink,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    fontSize: 16,
    maxHeight: 120,
    color: palette.ink,
  },
  sendButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: palette.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendDisabled: { backgroundColor: palette.muted },

  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  sheet: {
    width: '100%',
    maxHeight: '60%',
    backgroundColor: palette.bg,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: palette.ink,
    paddingVertical: space.sm,
  },
  sheetTitle: {
    fontFamily: fonts.display,
    fontSize: 18,
    color: palette.ink,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 18,
    minHeight: 56,
    borderTopWidth: 1.5,
    borderTopColor: palette.rule,
  },
  optionName: { fontFamily: fonts.displayMedium, fontSize: 17, color: palette.ink },
  optionSem: { fontFamily: fonts.body, fontSize: 14, color: palette.inkSoft, marginTop: 2 },
  noClass: { padding: 20, textAlign: 'center', color: palette.inkSoft, fontSize: 15 },
});
