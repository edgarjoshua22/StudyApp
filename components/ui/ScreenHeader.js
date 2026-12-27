// The top of every inner screen: a back arrow and the screen's full title
// (wraps instead of cutting off), with room for one action on the right.
import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './AppText';
import { palette, fonts } from '../../lib/theme';

export default function ScreenHeader({ title, onBack, right, safeTop = true }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: (safeTop ? insets.top : 0) + 6 }]}>
      {onBack ? (
        <TouchableOpacity onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel="Back" hitSlop={8}>
          <Ionicons name="chevron-back" size={26} color={palette.ink} />
        </TouchableOpacity>
      ) : <View style={styles.back} />}
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      <View style={styles.right}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 8 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 19, lineHeight: 24, color: palette.ink, textAlign: 'center' },
  right: { minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
});
