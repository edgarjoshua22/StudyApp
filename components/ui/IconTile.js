import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { View } from 'react-native';
import { palette } from '../../lib/theme';

// A rounded tile holding one line icon. Quiet by default (tinted neutral,
// ink icon); pass `tint` + `color` to give it a chapter or subject color.
export default function IconTile({
  name,
  color = palette.ink,
  tint = palette.lineSoft,
  size = 40,
  style,
}) {
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size * 0.3,
          backgroundColor: tint,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <Ionicons name={name} size={size * 0.52} color={color} />
    </View>
  );
}
