// lib/theme.js
// Single source of truth for StudyApp's look. Import what you need:
//   import { palette, gradients, unitColor, subjectEmoji, space, radius, type, shadow, solid } from '../lib/theme';
//
// IDENTITY: "yellow pad, ballpen and highlighter" -- the desk of a student
// studying their own handouts. Ballpen-navy ink, red-pen marks for exams and
// checks, highlighter tints for soft fills, a yellow-pad hero. Flat colors,
// chunky ink outlines with a thick bottom edge so things feel pressable.
// Token NAMES are unchanged so every screen picks this up automatically.

// ---------------------------------------------------------------------------
// Brand palette. Each accent: main (a pen color, safe under white text),
// dark (its pressed edge), soft (the matching highlighter tint).
// ---------------------------------------------------------------------------
export const palette = {
  primary: '#2340a8', primaryDark: '#172c7a', primarySoft: '#dde6ff', // ballpen blue

  green:  '#1f9d55', greenDark:  '#15733e', greenSoft:  '#c9f7c1',
  blue:   '#1c7ed6', blueDark:   '#1462a8', blueSoft:   '#cdebff',
  purple: '#6741d9', purpleDark: '#4c2fa6', purpleSoft: '#e6ddff',
  orange: '#e8711a', orangeDark: '#b85510', orangeSoft: '#ffe0b8',
  red:    '#d93025', redDark:    '#a8221a', redSoft:    '#ffd9d4',  // red pen
  teal:   '#0c8599', tealDark:   '#086575', tealSoft:   '#c3f0ee',
  pink:   '#d6337a', pinkDark:   '#a82560', pinkSoft:   '#ffd3ea',
  gold:   '#f5c400', goldDark:   '#c99a00',                         // highlighter yellow

  highlight: '#ffe94d',   // the yellow highlighter swash
  pad:       '#fcefa1',   // yellow pad paper
  padLine:   '#9fc3e8',   // its blue ruled lines
  padMargin: '#e57373',   // its red margin line

  ink:      '#1b2559',  // ballpen navy: text and outlines
  inkSoft:  '#50598a',
  hint:     '#9097b8',
  line:     '#d9deee',
  lineSoft: '#eaedf6',
  bg:       '#ffffff',
  bgSoft:   '#f3f5fb',  // bond paper
  white:    '#ffffff',

  track:        '#e4e8f3',
  lockedNode:   '#e4e8f3',
  lockedNodeDk: '#c5cbe0',
  lockedText:   '#9097b8',
};

// Kept for the screens that still render <LinearGradient>: every "gradient" is
// now a single flat pen color (two equal stops), so nothing reads as a wash.
const flat = (c) => [c, c];
export const gradients = {
  primary: flat(palette.primary),
  grape:   flat(palette.purple),
  sky:     flat(palette.blue),
  mint:    flat(palette.green),
  sunset:  flat(palette.orange),
  coral:   flat(palette.red),
  gold:    flat(palette.gold),
};
export const gradient = (name) => gradients[name] || gradients.primary;

// ---------------------------------------------------------------------------
// Unit identity colors + matching gradient. Cycle for classrooms/units/chapters.
// ---------------------------------------------------------------------------
export const unitColors = [
  { main: palette.primary, dark: palette.primaryDark, soft: palette.primarySoft, grad: gradients.primary },
  { main: palette.blue,    dark: palette.blueDark,    soft: palette.blueSoft,    grad: gradients.sky },
  { main: palette.green,   dark: palette.greenDark,   soft: palette.greenSoft,   grad: gradients.mint },
  { main: palette.orange,  dark: palette.orangeDark,  soft: palette.orangeSoft,  grad: gradients.sunset },
  { main: palette.pink,    dark: palette.pinkDark,    soft: palette.pinkSoft,    grad: gradients.coral },
  { main: palette.teal,    dark: palette.tealDark,    soft: palette.tealSoft,    grad: gradients.mint },
  { main: palette.red,     dark: palette.redDark,     soft: palette.redSoft,     grad: gradients.coral },
];
export const unitColor = (i) => {
  const n = unitColors.length;
  return unitColors[((i % n) + n) % n];
};

// ---------------------------------------------------------------------------
// Subject -> emoji. Makes classroom/topic cards instantly readable & friendly.
// ---------------------------------------------------------------------------
const SUBJECT_EMOJI = [
  [/\b(math|calc|algebra|geometr|trig|stat)/i, '🔢'],
  [/\b(phys)/i,                                '🪐'],
  [/\b(chem)/i,                                '🧪'],
  [/\b(bio|anatom|life sci)/i,                 '🧬'],
  [/\b(comp|cs|program|coding|code|software|data)/i, '💻'],
  [/\b(econ|account|finance|business|market)/i,'📈'],
  [/\b(elec|circuit|signal|ee\b)/i,              '⚡'],
  [/\b(eng|english|lit|writ|read|grammar)/i,   '📖'],
  [/\b(hist|social|civic)/i,                   '🏛️'],
  [/\b(geo)/i,                                 '🌍'],
  [/\b(art|design|draw|paint)/i,               '🎨'],
  [/\b(music)/i,                               '🎵'],
  [/\b(law|legal)/i,                           '⚖️'],
  [/\b(med|health|nurs|pharma)/i,              '🩺'],
  [/\b(psych)/i,                               '🧠'],
  [/\b(lang|spanish|french|nihongo|filipino|tagalog)/i, '🗣️'],
];
export function subjectEmoji(name = '') {
  for (const [re, emoji] of SUBJECT_EMOJI) if (re.test(name)) return emoji;
  return '📘';
}

// ---------------------------------------------------------------------------
// Spacing (4px base), radii (rounder now), type scale, elevation.
// ---------------------------------------------------------------------------
export const space  = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 };
export const radius = { sm: 10, md: 14, lg: 18, xl: 22, blob: 28, pill: 999 };

export const type = {
  display: { fontSize: 32, fontWeight: '900', color: palette.ink, letterSpacing: -0.6 },
  h1:      { fontSize: 26, fontWeight: '900', color: palette.ink, letterSpacing: -0.4 },
  h2:      { fontSize: 20, fontWeight: '900', color: palette.ink, letterSpacing: -0.2 },
  h3:      { fontSize: 17, fontWeight: '700', color: palette.ink },
  body:    { fontSize: 16, fontWeight: '500', color: palette.ink },
  label:   { fontSize: 14, fontWeight: '700', color: palette.inkSoft },
  caption: { fontSize: 13, fontWeight: '600', color: palette.inkSoft },
  tiny:    { fontSize: 11, fontWeight: '700', color: palette.hint },
};

// "Elevation" is a chunky ink outline with a thicker bottom edge: a sticker you
// can press. Borders render the same on Android and iOS (soft shadows don't).
export const shadow = {
  card: { borderWidth: 2, borderColor: palette.ink, borderBottomWidth: 4 },
  lift: { borderWidth: 2, borderColor: palette.ink, borderBottomWidth: 6 },
};

// Pressable surface in one color with a darker bottom edge.
export const solid = (main, dark, r = radius.md) => ({
  backgroundColor: main,
  borderRadius: r,
  borderBottomWidth: 4,
  borderBottomColor: dark || palette.ink,
});

export default {
  palette, gradients, gradient, unitColors, unitColor, subjectEmoji,
  space, radius, type, shadow, solid,
};
