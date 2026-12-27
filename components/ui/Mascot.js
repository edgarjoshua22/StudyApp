import React from 'react';
import Fox from './Fox';

// Kept for older screens: the study buddy is now the living fox.
export const MASCOT = '🦊';

export default function Mascot({ size = 56, mood, interactive, onPress, style }) {
  return <Fox size={size} mood={mood} interactive={interactive} onPress={onPress} style={style} />;
}
