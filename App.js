import { Ionicons } from '@expo/vector-icons';
import { Caveat_700Bold } from '@expo-google-fonts/caveat';
import {
  Figtree_500Medium,
  Figtree_600SemiBold,
  Figtree_700Bold,
  Figtree_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/figtree';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DefaultTheme, NavigationContainer, StackActions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as Sentry from '@sentry/react-native';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Auth from './components/Auth';
import ChatScreen from './components/ChatScreen';
import ClassroomDetail from './components/ClassroomDetail';
import ClassroomsScreen from './components/ClassroomsScreen';
import FirstSubject from './components/FirstSubject';
import FlashcardsScreen from './components/FlashcardsScreen';
import KnowledgeMap from './components/KnowledgeMap';
import LessonPath from './components/LessonPath';
import LessonScreen from './components/LessonScreen';
import MatchGame from './components/MatchGame';
import MoreScreen from './components/MoreScreen';
import NotesScreen from './components/NotesScreen';
import Onboarding from './components/Onboarding';
import ProfileScreen from './components/ProfileScreen';
import QuestsScreen from './components/QuestsScreen';
import QuizScreen from './components/QuizScreen';
import SettingsScreen from './components/SettingsScreen';
import StreakScreen from './components/StreakScreen';
import { Paper } from './components/ui';
import { Text } from './components/ui/AppText';
import VoiceSetup from './components/VoiceSetup';
import { setupDone } from './lib/account';
import { configureNotificationHandler } from './lib/reminders';
import { supabase } from './lib/supabase';
import { fonts, palette } from './lib/theme';
import { useVoiceModel } from './lib/voiceModel';

// Crash/error monitoring. No-op unless EXPO_PUBLIC_SENTRY_DSN is set, so dev
// builds and anyone without a DSN are unaffected. DSN is safe to ship in a
// client app (it's write-only). Wrapped so a bad value never blocks startup.
if (process.env.EXPO_PUBLIC_SENTRY_DSN) {
  try {
    Sentry.init({
      dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
      tracesSampleRate: 0.1,
      environment: process.env.EXPO_PUBLIC_SENTRY_ENV || 'production',
    });
  } catch (_) {}
}

try {
  configureNotificationHandler();
} catch (_) {}

const Stack = createNativeStackNavigator();

// Every screen sits on the same grid paper, so the look carries across the app.
const onPaper = ({ children }) => (
  <View style={{ flex: 1 }}>
    <Paper />
    {children}
  </View>
);
const NAV_THEME = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: palette.bg,
    card: palette.bg,
    primary: palette.primary,
    text: palette.ink,
    border: palette.line,
  },
};
const Tab = createBottomTabNavigator();

function HomeStack({ session }) {
  return (
    <Stack.Navigator
      screenLayout={onPaper}
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}
    >
      <Stack.Screen name="Classrooms">
        {(props) => <ClassroomsScreen {...props} session={session} />}
      </Stack.Screen>
      <Stack.Screen name="FirstSubject">
        {(props) => <FirstSubject {...props} session={session} />}
      </Stack.Screen>
      <Stack.Screen name="ClassroomDetail" component={ClassroomDetail} />
      <Stack.Screen name="LessonPath" component={LessonPath} options={{ headerShown: false }} />
      <Stack.Screen name="Lesson" component={LessonScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="Flashcards"
        component={FlashcardsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="MatchGame" component={MatchGame} options={{ headerShown: false }} />
      <Stack.Screen name="Notes" component={NotesScreen} options={{ headerShown: false }} />
      <Stack.Screen name="KnowledgeMap" component={KnowledgeMap} options={{ headerShown: false }} />
      <Stack.Screen name="Quiz" component={QuizScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Streak" component={StreakScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Quests" component={QuestsScreen} options={{ headerShown: false }} />
    </Stack.Navigator>
  );
}

// The "More" tab: a menu page that opens Profile and Settings (Settings holds
// Log out).
function MoreStack({ session }) {
  return (
    <Stack.Navigator
      screenLayout={onPaper}
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}
    >
      <Stack.Screen name="MoreMenu">
        {(props) => <MoreScreen {...props} session={session} />}
      </Stack.Screen>
      <Stack.Screen name="Profile">
        {(props) => <ProfileScreen {...props} session={session} />}
      </Stack.Screen>
      <Stack.Screen name="Settings">
        {(props) => <SettingsScreen {...props} session={session} />}
      </Stack.Screen>
    </Stack.Navigator>
  );
}

// Bottom bar: three labelled tabs. Labels, not just icons, because people find
// labelled tabs faster. Tapping a tab always opens its first screen (Android's
// bottom-navigation pattern), so Home always means Home. Lessons in progress are
// one tap away again from the Continue card on Home.
const NAV_ICON = {
  Home: { on: 'home', off: 'home-outline' },
  Chat: { on: 'chatbubble-ellipses', off: 'chatbubble-ellipses-outline' },
  More: { on: 'person-circle', off: 'person-circle-outline' },
};
const NAV_LABEL = { Home: 'Home', Chat: 'Ask Kit', More: 'You' };

// Lessons, quizzes and card reviews take the whole screen, so the tab bar steps
// aside there; the back or close button is the way out.
const FOCUS_SCREENS = ['Lesson', 'Quiz', 'Flashcards', 'MatchGame', 'FirstSubject'];

function FunTabBar({ state, navigation }) {
  const insets = useSafeAreaInsets();
  const inner = state.routes[state.index].state;
  if (inner && FOCUS_SCREENS.includes(inner.routes[inner.index]?.name)) return null;
  return (
    <View style={[tabStyles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (event.defaultPrevented) return;
          // Back to the tab's first screen, wherever it was left.
          if (route.state?.key && route.state.index > 0) {
            navigation.dispatch({ ...StackActions.popToTop(), target: route.state.key });
          }
          if (!focused) navigation.navigate(route.name);
        };
        const icon = NAV_ICON[route.name] || { on: 'ellipse', off: 'ellipse-outline' };
        const label = NAV_LABEL[route.name] || route.name;
        return (
          <TouchableOpacity
            key={route.key}
            style={tabStyles.item}
            onPress={onPress}
            activeOpacity={0.7}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={focused ? { selected: true } : {}}
          >
            <Ionicons
              name={focused ? icon.on : icon.off}
              size={24}
              color={focused ? palette.primary : palette.inkSoft}
            />
            <View style={tabStyles.labelWrap}>
              {focused ? <View style={tabStyles.mark} /> : null}
              <Text style={[tabStyles.label, focused && tabStyles.labelActive]}>{label}</Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function SafeApp() {
  // Figtree and Caveat are the app's faces; the app shows nothing until it is ready so
  // headings never jump from the fallback font.
  const [fontsReady] = useFonts({
    Figtree_500Medium,
    Figtree_600SemiBold,
    Figtree_700Bold,
    Figtree_800ExtraBold,
    Caveat_700Bold,
  });
  const [session, setSession] = useState(null);
  // null = still checking the profile; true/false = onboarding done or not.
  const [onboarded, setOnboarded] = useState(null);
  const voice = useVoiceModel();
  const [voiceLater, setVoiceLater] = useState(false); // the download failed: go on until next start

  useEffect(() => {
    // Every account needs an email or Google. Guest sessions from older versions are signed out.
    const accept = (s) => {
      const guest = !!s && !s.user?.email;
      setSession(guest ? null : s);
      if (guest) setTimeout(() => supabase.auth.signOut().catch(() => {}), 0);
    };
    supabase.auth.getSession().then(({ data }) => accept(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_e, s) => accept(s));
    return () => listener.subscription.unsubscribe();
  }, []);

  // Whenever we have a session, check whether onboarding is complete.
  useEffect(() => {
    let active = true;
    if (!session) {
      setOnboarded(null);
      return;
    }
    supabase
      .from('profiles')
      .select('onboarding_completed')
      .eq('id', session.user.id)
      .maybeSingle()
      .then((result) => {
        if (active) setOnboarded((known) => setupDone(result, known));
      });
    return () => {
      active = false;
    };
  }, [session]);

  if (!fontsReady) return <View style={{ flex: 1, backgroundColor: palette.bg }} />;

  if (!session) {
    return (
      <SafeAreaProvider>
        <Auth />
        <StatusBar style="dark" />
      </SafeAreaProvider>
    );
  }

  // Signed in but still resolving profile state — brief loader.
  if (onboarded === null) {
    return (
      <SafeAreaProvider>
        <View
          style={{
            flex: 1,
            backgroundColor: palette.bg,
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <ActivityIndicator color={palette.primary} size="large" />
        </View>
        <StatusBar style="dark" />
      </SafeAreaProvider>
    );
  }

  // First launch: run onboarding before the app proper.
  if (!onboarded) {
    return (
      <SafeAreaProvider>
        <Onboarding session={session} onDone={() => setOnboarded(true)} />
        <StatusBar style="dark" />
      </SafeAreaProvider>
    );
  }

  // Kit's voice belongs to the phone, not the account, so this also greets older accounts.
  if ((voice.status === 'missing' || voice.status === 'loading') && !voiceLater) {
    return (
      <SafeAreaProvider>
        <Paper />
        <VoiceSetup onLater={() => setVoiceLater(true)} />
        <StatusBar style="dark" />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer theme={NAV_THEME}>
        <Tab.Navigator
          screenOptions={{ headerShown: false }}
          tabBar={(props) => <FunTabBar {...props} />}
        >
          <Tab.Screen name="Home">{() => <HomeStack session={session} />}</Tab.Screen>
          <Tab.Screen name="Chat">
            {(props) => <ChatScreen {...props} session={session} />}
          </Tab.Screen>
          <Tab.Screen name="More">{() => <MoreStack session={session} />}</Tab.Screen>
        </Tab.Navigator>
      </NavigationContainer>
      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}

// Wrap the whole tree in an error boundary so any render/init crash is visible
// on-screen instead of leaving a blank gray view. This must be a class component.
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    global.__CRASH_MSG__ =
      (error?.message || 'unknown') +
      '\n\n' +
      (error?.stack || '') +
      '\n\n' +
      (info?.componentStack || '');
    try {
      Sentry.captureException(error);
    } catch (_) {}
  }
  render() {
    const runtimeCrash = global.__CRASH_MSG__;
    const err = this.state.error;
    if (err || runtimeCrash) {
      const msg = err ? (err.message || 'unknown') + '\n\n' + (err.stack || '') : runtimeCrash;
      return (
        <View style={{ flex: 1, backgroundColor: '#000', padding: 24, paddingTop: 60 }}>
          <Text selectable style={{ color: '#f55', fontSize: 12 }}>
            APP CRASHED:{'\n\n'}
            {msg}
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}

function App() {
  return (
    <ErrorBoundary>
      <SafeApp />
    </ErrorBoundary>
  );
}

// Sentry.wrap adds touch/navigation context to reports. Only wrap when Sentry was
// actually initialized (same DSN guard as the init above) — otherwise wrap runs
// before init and warns "Sentry.wrap was called before Sentry.init" in dev builds
// that have no DSN. Preview/prod builds ship the DSN, so they stay wrapped.
export default process.env.EXPO_PUBLIC_SENTRY_DSN ? Sentry.wrap(App) : App;

const tabStyles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: palette.bg,
    borderTopWidth: 2,
    borderTopColor: palette.ink,
    paddingTop: 6,
    paddingHorizontal: 6,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 56 },
  labelWrap: { marginTop: 3, paddingHorizontal: 4 },
  // A short yellow highlighter stroke behind the open tab's name.
  mark: {
    position: 'absolute',
    left: -2,
    right: -2,
    bottom: 1,
    height: 9,
    borderRadius: 3,
    backgroundColor: palette.highlight,
    transform: [{ rotate: '-2deg' }],
  },
  label: { fontFamily: fonts.ui, fontSize: 13, color: palette.inkSoft },
  labelActive: { color: palette.ink, fontFamily: fonts.display },
});
