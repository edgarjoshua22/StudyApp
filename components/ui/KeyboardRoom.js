import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, StyleSheet, View } from 'react-native';

// Lifts its content clear of the keyboard. Edge-to-edge Android no longer
// shrinks the window for us, and KeyboardAvoidingView leaves a gap there after
// the keyboard closes, so this measures the real overlap instead.
export default function KeyboardRoom({ style, children }) {
  const box = useRef(null);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      // Not measureInWindow: on Android it leaves out the status bar, screenY doesn't.
      box.current?.measure((x, y, w, h, pageX, pageY) =>
        setRoom(Math.max(0, pageY + h - e.endCoordinates.screenY)),
      );
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setRoom(0),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const own = StyleSheet.flatten(style) || {};
  return (
    <View
      ref={box}
      collapsable={false}
      style={[
        style,
        room > 0 && {
          paddingBottom: room + (own.paddingBottom ?? own.paddingVertical ?? own.padding ?? 0),
        },
      ]}
    >
      {children}
    </View>
  );
}
