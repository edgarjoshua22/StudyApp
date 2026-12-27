// Text and TextInput that always use the app's typeface (Figtree).
// Older screens style text with fontWeight only, which falls back to the
// phone's system font; this maps each weight to the matching Figtree face.
import React, { createContext, forwardRef, useContext, useState } from 'react';
import { Text as RNText, TextInput as RNTextInput, StyleSheet } from 'react-native';
import { fonts, palette } from '../../lib/theme';

const FACE = {
  normal: fonts.body,
  100: fonts.body,
  200: fonts.body,
  300: fonts.body,
  400: fonts.body,
  500: fonts.body,
  600: fonts.ui,
  bold: fonts.displayMedium,
  700: fonts.displayMedium,
  800: fonts.display,
  900: fonts.display,
};
const InText = createContext(false);

function withFace(style, inherit) {
  const flat = StyleSheet.flatten(style) || {};
  if (flat.fontFamily) return style;
  if (flat.fontWeight) {
    const { fontWeight, ...rest } = flat;
    return { ...rest, fontFamily: FACE[fontWeight] || fonts.body };
  }
  return inherit ? style : [{ fontFamily: fonts.body }, style];
}

export const Text = forwardRef(function Text(props, ref) {
  const nested = useContext(InText);
  return (
    <InText.Provider value>
      <RNText ref={ref} {...props} style={withFace(props.style, nested)} />
    </InText.Provider>
  );
});

// Text boxes show where you're typing: the outline turns ballpen blue and thickens.
export const TextInput = forwardRef(function TextInput(props, ref) {
  const [focused, setFocused] = useState(false);
  const ring = focused ? { borderColor: palette.primary, borderWidth: 3 } : null;
  return (
    <RNTextInput
      ref={ref}
      selectionColor={palette.primary}
      cursorColor={palette.primary}
      {...props}
      onFocus={(e) => {
        setFocused(true);
        props.onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        props.onBlur?.(e);
      }}
      style={[withFace(props.style, false), ring]}
    />
  );
});
