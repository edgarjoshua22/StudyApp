import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';
import { palette } from '../../lib/theme';

// Grid paper behind a screen. Drawn once as a pattern, so it costs nothing to scroll over.
export default function Paper({ size = 24 }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="grid" width={size} height={size} patternUnits="userSpaceOnUse">
            <Path
              d={`M ${size} 0 L 0 0 0 ${size}`}
              fill="none"
              stroke={palette.grid}
              strokeWidth="1"
            />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={palette.bg} />
        <Rect width="100%" height="100%" fill="url(#grid)" />
      </Svg>
    </View>
  );
}

// A red-pen loop drawn around whatever it wraps (a word, a number).
export function Circled({ children, color = palette.redPen, style }) {
  const [box, setBox] = React.useState(null);
  return (
    <View
      style={[{ alignSelf: 'flex-start' }, style]}
      onLayout={(e) => setBox(e.nativeEvent.layout)}
    >
      {box ? (
        <Svg
          pointerEvents="none"
          width={box.width + 28}
          height={box.height + 18}
          style={{ position: 'absolute', left: -14, top: -8 }}
          viewBox="0 0 200 80"
          preserveAspectRatio="none"
        >
          <Path
            d="M18 46 C 10 16, 120 4, 182 22 C 204 32, 190 66, 110 72 C 50 76, 6 66, 14 38"
            fill="none"
            stroke={color}
            strokeWidth="3.2"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </Svg>
      ) : null}
      {children}
    </View>
  );
}
