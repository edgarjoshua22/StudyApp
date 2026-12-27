import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from './lib/supabase';
import Auth from './components/Auth';
import ClassroomsScreen from './components/ClassroomsScreen';
import ClassroomDetail from './components/ClassroomDetail';
import ChatScreen from './components/ChatScreen';
import ProfileScreen from './components/ProfileScreen';
import QuizScreen from './components/QuizScreen';
import LessonPath from './components/LessonPath';
import FlashcardsScreen from './components/FlashcardsScreen';
import MatchGame from './components/MatchGame';
import KnowledgeMap from './components/KnowledgeMap';
import LessonScreen from './components/LessonScreen';
import Onboarding from './components/Onboarding';
import StreakScreen from './components/StreakScreen';
import QuestsScreen from './components/QuestsScreen';
import SettingsScreen from './components/SettingsScreen';
import MoreScreen from './components/MoreScreen';
import * as Sentry from '@sentry/react-native';
import { configureNotificationHandler } from './lib/reminders';
import { palette } from './lib/theme';
import { useFonts, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold } from '@expo-google-fonts/figtree';
import { Caveat_700Bold } from '@expo-google-fonts/caveat';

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

try { configureNotificationHandler(); } catch (_) {}

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function HomeStack({ session }) {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: palette.bgSoft },
        headerTintColor: palette.primary,
        headerTitleStyle: { fontWeight: '600', color: palette.ink },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: palette.bgSoft },
      }}>
      {/* Home is full-bleed: its own bright hero replaces the header bar. */}
      <Stack.Screen name="Classrooms" options={{ headerShown: false }}>
        {(props) => <ClassroomsScreen {...props} session={session} />}
      </Stack.Screen>
      <Stack.Screen name="ClassroomDetail" component={ClassroomDetail} options={{ title: '' }} />
      <Stack.Screen name="LessonPath" component={LessonPath} options={{ headerShown: false }} />
      <Stack.Screen name="Lesson" component={LessonScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Flashcards" component={FlashcardsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="MatchGame" component={MatchGame} options={{ headerShown: false }} />
      <Stack.Screen name="KnowledgeMap" component={KnowledgeMap} options={{ headerShown: false }} />
      <Stack.Screen name="Quiz" component={QuizScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Streak" component={StreakScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Quests" component={QuestsScreen} options={{ headerShown: false }} />
    </Stack.Navigator>
  );
}

// The "More" tab: a menu page that opens Profile and Settings (Settings holds
// Log out). Presented as modal cards so they slide up over the menu.
function MoreStack({ session }) {
  return (
    <Stack.Navigator
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.bgSoft } }}>
      <Stack.Screen name="MoreMenu">
        {(props) => <MoreScreen {...props} session={session} />}
      </Stack.Screen>
      <Stack.Screen name="Profile" options={{ presentation: 'modal' }}>
        {(props) => <ProfileScreen {...props} session={session} />}
      </Stack.Screen>
      <Stack.Screen name="Settings" options={{ presentation: 'modal' }}>
        {(props) => <SettingsScreen {...props} session={session} />}
      </Stack.Screen>
    </Stack.Navigator>
  );
}

// Bottom bar: clean line icons (no labels), active tab wrapped in a rounded
// violet-tinted box. Icons come from Ionicons so they match the new identity.
const NAV_ICON = {
  Home: { on: 'home', off: 'home-outline' },
  Chat: { on: 'chatbubble-ellipses', off: 'chatbubble-ellipses-outline' },
  More: { on: 'grid', off: 'grid-outline' },
};

function FunTabBar({ state, navigation }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[tabStyles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
        };
        const onLongPress = () => navigation.emit({ type: 'tabLongPress', target: route.key });
        const icon = NAV_ICON[route.name] || { on: 'ellipse', off: 'ellipse-outline' };
        return (
          <TouchableOpacity
            key={route.key}
            style={tabStyles.item}
            onPress={onPress}
            onLongPress={onLongPress}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={route.name}
            accessibilityState={focused ? { selected: true } : {}}
          >
            <View style={[tabStyles.iconBox, focused && tabStyles.iconBoxActive]}>
              <Ionicons
                name={focused ? icon.on : icon.off}
                size={26}
                color={focused ? palette.primary : palette.hint}
              />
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
  const [fontsReady] = useFonts({ Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold, Caveat_700Bold });
  const [session, setSession] = useState(null);
  // null = still checking the profile; true/false = onboarding done or not.
  const [onboarded, setOnboarded] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => listener.subscription.unsubscribe();
  }, []);

  // Whenever we have a session, check whether onboarding is complete.
  useEffect(() => {
    let active = true;
    if (!session) { setOnboarded(null); return; }
    supabase.from('profiles').select('onboarding_completed')
      .eq('id', session.user.id).maybeSingle()
      .then(({ data }) => { if (active) setOnboarded(!!data?.onboarding_completed); });
    return () => { active = false; };
  }, [session]);

  if (!fontsReady) return <View style={{ flex: 1, backgroundColor: palette.bgSoft }} />;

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
        <View style={{ flex: 1, backgroundColor: palette.bgSoft, justifyContent: 'center', alignItems: 'center' }}>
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

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Tab.Navigator
          screenOptions={{ headerShown: false }}
          tabBar={(props) => <FunTabBar {...props} />}
        >
          <Tab.Screen name="Home">{() => <HomeStack session={session} />}</Tab.Screen>
          <Tab.Screen name="Chat">{() => <ChatScreen session={session} />}</Tab.Screen>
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
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) {
    global.__CRASH_MSG__ = (error?.message || 'unknown') + '\n\n' + (error?.stack || '') + '\n\n' + (info?.componentStack || '');
    try { Sentry.captureException(error); } catch (_) {}
  }
  render() {
    const runtimeCrash = global.__CRASH_MSG__;
    const err = this.state.error;
    if (err || runtimeCrash) {
      const msg = err ? ((err.message || 'unknown') + '\n\n' + (err.stack || '')) : runtimeCrash;
      return (
        <View style={{ flex: 1, backgroundColor: '#000', padding: 24, paddingTop: 60 }}>
          <Text selectable style={{ color: '#f55', fontSize: 12 }}>APP CRASHED:{'\n\n'}{msg}</Text>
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
    backgroundColor: 'rgba(255,255,255,0.97)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.line,
    paddingTop: 8,
    paddingHorizontal: 6,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  iconBox: {
    width: 64, height: 44, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: 'transparent',
  },
  icon: { width: 34, height: 34 },
  iconBoxActive: {
    backgroundColor: palette.primarySoft,
  },
});
