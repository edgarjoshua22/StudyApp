// Notes from class: snap a notebook page, whiteboard or chalkboard. Kit reads the
// writing, keeps the photo with it, and adds it to the subject like a handout, so
// it shows up in lessons, quizzes, flashcards and Ask Kit.

import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { decode } from 'base64-arraybuffer';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiFetch } from '../lib/api';
import { supabase } from '../lib/supabase';
import { fonts, palette, radius, space } from '../lib/theme';
import { Fox, RichText, ScreenHeader } from './ui';
import { Text } from './ui/AppText';

const KINDS = [
  ['notebook', 'Notebook'],
  ['whiteboard', 'Whiteboard'],
  ['chalkboard', 'Chalkboard'],
  ['slide', 'Slide or screen'],
];
const KIND_NAME = Object.fromEntries(KINDS);

export default function NotesScreen({ route, navigation }) {
  const { classroom } = route.params;
  const [kind, setKind] = useState('notebook');
  const [notes, setNotes] = useState([]);
  const [thumbs, setThumbs] = useState({}); // storage path -> signed url
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState(null); // the note being read
  const timer = useRef(null);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('documents')
      .select('id,file_name,storage_path,status,status_detail,note_kind,note_text,created_at')
      .eq('classroom_id', classroom.id)
      .eq('source', 'capture')
      .order('created_at', { ascending: false });
    const list = data || [];
    setNotes(list);
    const paths = list.map((n) => n.storage_path).filter((p) => p && !thumbs[p]);
    if (paths.length) {
      const { data: urls } = await supabase.storage.from('handouts').createSignedUrls(paths, 3600);
      setThumbs((t) => ({
        ...t,
        ...Object.fromEntries((urls || []).map((u) => [u.path, u.signedUrl])),
      }));
    }
    // Keep checking while Kit is still reading a photo.
    clearTimeout(timer.current);
    if (list.some((n) => n.status === 'pending' || n.status === 'processing'))
      timer.current = setTimeout(load, 4000);
  }, [classroom.id, thumbs]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => clearTimeout(timer.current);
    }, []),
  );
  useEffect(() => () => clearTimeout(timer.current), []);

  async function snap(fromCamera) {
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        fromCamera ? 'Camera is off' : 'Photos are off',
        'Allow StudyApp in your phone settings to add a photo of your notes.',
      );
      return;
    }
    const opts = { mediaTypes: ['images'], quality: 0.7, allowsEditing: true };
    const result = fromCamera
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync(opts);
    if (result.canceled) return;
    const photo = result.assets[0];
    try {
      setBusy('Saving your photo…');
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('You are not signed in.');
      const ext = (photo.mimeType || 'image/jpeg').includes('png') ? 'png' : 'jpg';
      const path = `${user.id}/${classroom.id}/${Date.now()}_note.${ext}`;
      const base64 = await FileSystem.readAsStringAsync(photo.uri, { encoding: 'base64' });
      const { error: upErr } = await supabase.storage
        .from('handouts')
        .upload(path, decode(base64), { contentType: ext === 'png' ? 'image/png' : 'image/jpeg' });
      if (upErr) throw upErr;
      const name = `${KIND_NAME[kind]} notes, ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
      const { data: doc, error: docErr } = await supabase
        .from('documents')
        .insert({
          classroom_id: classroom.id,
          user_id: user.id,
          file_name: name,
          storage_path: path,
          status: 'pending',
          source: 'capture',
          note_kind: kind,
        })
        .select()
        .single();
      if (docErr) throw docErr;
      setBusy('Kit is reading your notes…');
      await apiFetch(`/process-pdf?document_id=${doc.id}`, { method: 'POST' });
      apiFetch(`/build-brain?classroom_id=${classroom.id}`, { method: 'POST' }).catch(() => {});
      await load();
    } catch (e) {
      Alert.alert('Could not add that photo', e.message || 'Try again.');
    } finally {
      setBusy('');
    }
  }

  function remove(n) {
    Alert.alert('Delete these notes?', 'The photo and what Kit read from it will be removed.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await apiFetch(`/delete-document?document_id=${n.id}`, { method: 'POST' }).catch(
            () => {},
          );
          setOpen(null);
          load();
        },
      },
    ]);
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Notes from class" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.sub}>
          Snap your notes and Kit adds them to {classroom.name}. They show up in lessons, quizzes
          and Ask Kit.
        </Text>

        <Text style={styles.label}>What are you snapping?</Text>
        <View style={styles.chips}>
          {KINDS.map(([k, name]) => (
            <TouchableOpacity
              key={k}
              style={[styles.chip, kind === k && styles.chipOn]}
              onPress={() => setKind(k)}
              accessibilityRole="button"
              accessibilityState={kind === k ? { selected: true } : {}}
            >
              <Text style={[styles.chipText, kind === k && styles.chipTextOn]}>{name}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {busy ? (
          <View style={styles.busy}>
            <ActivityIndicator color={palette.primary} />
            <Text style={styles.busyText}>{busy}</Text>
          </View>
        ) : (
          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.action, styles.actionMain]}
              onPress={() => snap(true)}
              accessibilityRole="button"
              accessibilityLabel="Take a photo of your notes"
            >
              <Ionicons name="camera" size={22} color={palette.white} />
              <Text style={[styles.actionText, { color: palette.white }]}>Take a photo</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.action}
              onPress={() => snap(false)}
              accessibilityRole="button"
              accessibilityLabel="Pick a photo you already took"
            >
              <Ionicons name="images-outline" size={22} color={palette.ink} />
              <Text style={styles.actionText}>From photos</Text>
            </TouchableOpacity>
          </View>
        )}

        <Text style={[styles.label, { marginTop: space.xl }]}>Your notes</Text>
        {notes.length === 0 ? (
          <View style={styles.empty}>
            <Fox size={84} sticker />
            <Text style={styles.emptyText}>
              No notes yet. Snap the board after class, or a page from your notebook.
            </Text>
          </View>
        ) : (
          notes.map((n) => {
            const reading = n.status === 'pending' || n.status === 'processing';
            return (
              <TouchableOpacity
                key={n.id}
                style={styles.note}
                onPress={() => setOpen(n)}
                disabled={reading}
                accessibilityRole="button"
                accessibilityLabel={`${n.file_name}${reading ? ', Kit is still reading it' : ''}`}
              >
                {thumbs[n.storage_path] ? (
                  <Image source={{ uri: thumbs[n.storage_path] }} style={styles.thumb} />
                ) : (
                  <View style={styles.thumb} />
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.noteTitle} numberOfLines={2}>
                    {n.file_name}
                  </Text>
                  <Text
                    style={[styles.noteMeta, n.status === 'error' && { color: palette.red }]}
                    numberOfLines={3}
                  >
                    {reading
                      ? 'Kit is reading it…'
                      : n.status === 'error'
                        ? n.status_detail || 'Kit could not read this one.'
                        : (n.note_text || '').replace(/[#*_$]/g, '').slice(0, 110)}
                  </Text>
                </View>
                {reading ? (
                  <ActivityIndicator color={palette.primary} />
                ) : (
                  <Ionicons name="chevron-forward" size={20} color={palette.inkSoft} />
                )}
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      <Modal visible={!!open} animationType="slide" onRequestClose={() => setOpen(null)}>
        {open ? (
          <View style={styles.container}>
            <ScreenHeader
              title={open.file_name}
              onBack={() => setOpen(null)}
              safeTop
              right={
                <TouchableOpacity
                  onPress={() => remove(open)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Delete these notes"
                >
                  <Ionicons name="trash-outline" size={22} color={palette.inkSoft} />
                </TouchableOpacity>
              }
            />
            <ScrollView contentContainerStyle={styles.body}>
              {thumbs[open.storage_path] ? (
                <Image
                  source={{ uri: thumbs[open.storage_path] }}
                  style={styles.photo}
                  resizeMode="contain"
                />
              ) : null}
              <Text style={styles.label}>What Kit read</Text>
              <View style={styles.readCard}>
                <RichText text={open.note_text || 'Nothing yet.'} />
              </View>
            </ScrollView>
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bgSoft },
  body: { paddingHorizontal: space.xl, paddingBottom: 48 },
  sub: {
    fontFamily: fonts.ui,
    fontSize: 15,
    color: palette.inkSoft,
    lineHeight: 21,
    marginBottom: space.md,
  },
  label: { fontFamily: fonts.hand, fontSize: 24, color: palette.redPen, marginBottom: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: palette.ink,
    justifyContent: 'center',
    backgroundColor: palette.bg,
  },
  chipOn: { backgroundColor: palette.primary, borderColor: palette.primaryDark },
  chipText: { fontFamily: fonts.ui, fontSize: 15, color: palette.ink },
  chipTextOn: { color: palette.white },
  actions: { flexDirection: 'row', gap: space.sm, marginTop: space.lg },
  action: {
    flex: 1,
    flexDirection: 'row',
    gap: space.sm,
    minHeight: 56,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: palette.ink,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.bg,
  },
  actionMain: { backgroundColor: palette.primary, borderColor: palette.primaryDark },
  actionText: { fontFamily: fonts.display, fontSize: 16, color: palette.ink },
  busy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 56,
    marginTop: space.lg,
  },
  busyText: { fontFamily: fonts.hand, fontSize: 22, color: palette.primary },
  empty: { alignItems: 'center', paddingVertical: space.xl, gap: space.md },
  emptyText: {
    fontFamily: fonts.ui,
    fontSize: 15,
    color: palette.inkSoft,
    textAlign: 'center',
    maxWidth: 280,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    marginBottom: space.sm,
    backgroundColor: palette.bg,
    borderWidth: 2,
    borderColor: palette.ink,
    borderRadius: radius.lg,
  },
  thumb: { width: 64, height: 64, borderRadius: radius.sm, backgroundColor: palette.primarySoft },
  noteTitle: { fontFamily: fonts.display, fontSize: 16, color: palette.ink },
  noteMeta: { fontFamily: fonts.ui, fontSize: 14, color: palette.inkSoft, marginTop: 2 },
  photo: {
    width: '100%',
    height: 260,
    borderRadius: radius.lg,
    backgroundColor: palette.ink,
    marginBottom: space.lg,
  },
  readCard: {
    backgroundColor: palette.bg,
    borderWidth: 2,
    borderColor: palette.ink,
    borderRadius: radius.lg,
    padding: space.lg,
  },
});
