import React from 'react';
import { Kit3D } from './Kit';

// Kept for older screens: the study buddy is now 3D Kit.
export const MASCOT = '🦊';
const MOVE = { cheer: 'cheer', happy: 'cheer', sad: 'sad' };

export default function Mascot({ size = 56, mood, interactive = true, onPress, style }) {
  return <Kit3D size={Math.round(size * 1.3)} anim={MOVE[mood] || 'idle'} interactive={interactive} onPress={onPress} style={style} shadow={false} />;
}
