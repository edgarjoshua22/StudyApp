import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// A rounded "squircle" tile holding one icon, like the icons in iOS Settings.
export default function IconTile({ name, color, size = 40, style }) {
  return (
    <View style={[{
      width: size, height: size, borderRadius: size * 0.28, backgroundColor: color,
      alignItems: 'center', justifyContent: 'center',
    }, style]}>
      <Ionicons name={name} size={size * 0.55} color="#fff" />
    </View>
  );
}
