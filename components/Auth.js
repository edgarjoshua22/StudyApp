import React, { useState } from 'react';
import { View, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, ScrollView } from 'react-native';
import { Text, TextInput } from './ui/AppText';
import KeyboardRoom from './ui/KeyboardRoom';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { supabase } from '../lib/supabase';
import Svg, { Path } from 'react-native-svg';
import { palette, fonts, type } from '../lib/theme';
import { GradientButton, Fox, Paper } from './ui';

// Lets the in-app browser dismiss cleanly after the OAuth redirect.
WebBrowser.maybeCompleteAuthSession();

export default function Auth() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function signIn() {
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) Alert.alert('Login failed', error.message);
    setLoading(false);
  }

  async function signUp() {
    setLoading(true);
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) Alert.alert('Sign up failed', error.message);
    else Alert.alert('Check your email', 'Open the link we sent to confirm your account, then log in here.');
    setLoading(false);
  }

  // Google (Gmail) sign-in via Supabase OAuth + an in-app browser. We open the
  // provider URL ourselves, then exchange the returned PKCE code for a session.
  async function signInWithGoogle() {
    setLoading(true);
    try {
      const redirectTo = Linking.createURL('auth-callback');
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: true },
      });
      if (error) throw error;

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type !== 'success') return; // user dismissed/cancelled

      const { queryParams } = Linking.parse(result.url);
      const code = queryParams?.code;
      if (!code) throw new Error('No authorization code returned.');
      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(String(code));
      if (exchangeError) throw exchangeError;
      // onAuthStateChange in App.js picks up the new session from here.
    } catch (e) {
      Alert.alert('Google sign-in failed', e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <Paper />
      <SafeAreaView style={{ flex: 1 }}>
      <KeyboardRoom style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginBottom: 10 }}><Fox size={96} /></View>
        <Text style={styles.title} accessibilityRole="header">StudyApp</Text>
        <Text style={styles.subtitle}>your handouts, turned into lessons</Text>

        {loading ? (
          <ActivityIndicator style={{ marginTop: 24 }} color={palette.primary} />
        ) : (
          <>
            {/* Google first: one tap, no password, no confirmation email. */}
            <TouchableOpacity style={styles.googleButton} onPress={signInWithGoogle} activeOpacity={0.85}
              accessibilityRole="button" accessibilityLabel="Continue with Google">
              <GoogleG />
              <Text style={styles.googleText}>Continue with Google</Text>
            </TouchableOpacity>

            <View style={styles.dividerRow}>
              <View style={styles.divider} />
              <Text style={styles.dividerText}>or use email</Text>
              <View style={styles.divider} />
            </View>

            <TextInput style={styles.input} placeholder="Email" placeholderTextColor={palette.hint}
              value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address"
              autoComplete="email" accessibilityLabel="Email" />
            <TextInput style={styles.input} placeholder="Password" placeholderTextColor={palette.hint}
              value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none"
              autoComplete="password" accessibilityLabel="Password" />

            <GradientButton title="Log in" onPress={signIn} style={{ marginTop: 4 }} />
            <TouchableOpacity style={styles.signUp} onPress={signUp} accessibilityRole="button">
              <Text style={styles.signUpText}>New here? Create an account</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
      </KeyboardRoom>
      </SafeAreaView>
    </View>
  );
}

// Google's "G" mark, as Google's sign-in branding asks for.
function GoogleG() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <Path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <Path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <Path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bg },
  inner: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24 },
  title: { ...type.hero, textAlign: 'center' },
  subtitle: { fontFamily: fonts.hand, fontSize: 24, textAlign: 'center', color: palette.primary, marginTop: 4, marginBottom: 28 },

  googleButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 56,
    backgroundColor: palette.white, borderRadius: 14, borderWidth: 2, borderColor: palette.ink,
  },
  googleText: { color: palette.ink, fontSize: 17, fontFamily: fonts.displayMedium },

  dividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 20, gap: 12 },
  divider: { flex: 1, height: 1.5, backgroundColor: palette.rule },
  dividerText: { color: palette.inkSoft, fontSize: 14, fontFamily: fonts.body },

  input: { borderWidth: 2, borderColor: palette.ink, borderRadius: 12, paddingHorizontal: 14, minHeight: 52, marginBottom: 12,
    fontSize: 16, backgroundColor: palette.bg, color: palette.ink, fontFamily: fonts.body },
  signUp: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  signUpText: { color: palette.primary, fontSize: 16, fontFamily: fonts.ui },
});
