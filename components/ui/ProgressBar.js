import React from 'react';
import { gradient as g, palette } from '../../lib/theme';
import { AnimatedBar } from './motion';

// Rounded track with a fill that glides to its value. progress is 0..1.
export default function ProgressBar({ progress = 0, grad = 'mint', height = 8, style }) {
  const color = Array.isArray(grad) ? grad[0] : g(grad)[0];
  return (
    <AnimatedBar
      progress={progress}
      color={color}
      track={palette.track}
      height={height}
      style={style}
    />
  );
}
