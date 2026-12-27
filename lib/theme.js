// lib/theme.js
// Single source of truth for StudyApp's look. Import what you need:
//   import { palette, gradients, unitColor, subjectEmoji, space, radius, type, shadow, solid } from '../lib/theme';
//
// IDENTITY: calm and polished, like a first-party Apple app, with a cute study
// buddy. A soft grey canvas, white cards that float on gentle shadows, the
// system font, iOS system colors, rounded "squircle" icon tiles instead of
// emoji, and springy motion (see components/ui/motion.js) so it feels alive.
// Token NAMES are unchanged so every screen picks this up automatically.

// ---------------------------------------------------------------------------
// Palette: each accent has main / dark (pressed or text on its tint) / soft (tint).
// ---------------------------------------------------------------------------
export const palette = {
  primary: '#007aff', primaryDark: '#0062cc', primarySoft: '#e5f1ff',

  green:  '#34c759', greenDark:  '#248a3d', greenSoft:  '#e3f7e8',
  blue:   '#007aff', blueDark:   '#0062cc', blueSoft:   '#e5f1ff',
  purple: '#af52de', purpleDark: '#8944ab', purpleSoft: '#f5e9fb',
  orange: '#ff9500', orangeDark: '#c93400', orangeSoft: '#fff1dc',
  red:    '#ff3b30', redDark:    '#d70015', redSoft:    '#ffe7e5',
  teal:   '#30b0c7', tealDark:   '#0071a4', tealSoft:   '#e0f4f8',
  pink:   '#ff2d55', pinkDark:   '#d30f45', pinkSoft:   '#ffe5ea',
  gold:   '#ffcc00', goldDark:   '#a05a00',
  indigo: '#5856d6',

  ink:      '#1d1d1f',
  inkSoft:  '#6e6e73',
  hint:     '#aeaeb2',
  line:     '#e5e5ea',
  lineSoft: '#f2f2f7',
  bg:       '#ffffff',
  bgSoft:   '#f5f5f7',
  white:    '#ffffff',

  track:        '#ececf0',
  lockedNode:   '#e9e9ee',
  lockedNodeDk: '#d1d1d6',
  lockedText:   '#aeaeb2',
};

// Screens that still render <LinearGradient> get a flat color (two equal stops).
const flat = (c) => [c, c];
export const gradients = {
  primary: flat(palette.primary),
  grape:   flat(palette.indigo),
  sky:     flat(palette.teal),
  mint:    flat(palette.green),
  sunset:  flat(palette.orange),
  coral:   flat(palette.pink),
  gold:    flat(palette.gold),
};
export const gradient = (name) => gradients[name] || gradients.primary;

// ---------------------------------------------------------------------------
// Unit identity colors + matching gradient. Cycle for classrooms/units/chapters.
// ---------------------------------------------------------------------------
export const unitColors = [
  { main: palette.blue,   dark: palette.blueDark,   soft: palette.blueSoft,   grad: gradients.primary },
  { main: palette.indigo, dark: '#3634a3',          soft: '#ebebfb',          grad: gradients.grape },
  { main: palette.green,  dark: palette.greenDark,  soft: palette.greenSoft,  grad: gradients.mint },
  { main: palette.orange, dark: palette.orangeDark, soft: palette.orangeSoft, grad: gradients.sunset },
  { main: palette.pink,   dark: palette.pinkDark,   soft: palette.pinkSoft,   grad: gradients.coral },
  { main: palette.teal,   dark: palette.tealDark,   soft: palette.tealSoft,   grad: gradients.sky },
  { main: palette.purple, dark: palette.purpleDark, soft: palette.purpleSoft, grad: gradients.grape },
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
const SUBJECT_ICON = [
  [/\b(math|calc|algebra|geometr|trig|stat)/i, 'calculator'],
  [/\b(phys)/i, 'planet'],
  [/\b(chem)/i, 'flask'],
  [/\b(bio|anatom|life sci)/i, 'leaf'],
  [/\b(comp|cs|program|coding|code|software|data)/i, 'code-slash'],
  [/\b(econ|account|finance|business|market)/i, 'trending-up'],
  [/\b(elec|circuit|signal|ee\b)/i, 'pulse'],
  [/\b(eng|english|lit|writ|read|grammar)/i, 'book'],
  [/\b(hist|social|civic)/i, 'library'],
  [/\b(geo)/i, 'earth'],
  [/\b(art|design|draw|paint)/i, 'color-palette'],
  [/\b(music)/i, 'musical-notes'],
  [/\b(law|legal)/i, 'scale'],
  [/\b(med|health|nurs|pharma)/i, 'medkit'],
  [/\b(psych)/i, 'happy'],
  [/\b(lang|spanish|french|nihongo|filipino|tagalog)/i, 'chatbubbles'],
];
// Ionicons name for a subject, for the rounded icon tiles.
export function subjectIcon(name = '') {
  for (const [re, icon] of SUBJECT_ICON) if (re.test(name)) return icon;
  return 'school';
}
export function subjectEmoji(name = '') {
  for (const [re, emoji] of SUBJECT_EMOJI) if (re.test(name)) return emoji;
  return '📘';
}

// ---------------------------------------------------------------------------
// Spacing (4px base), radii (rounder now), type scale, elevation.
// ---------------------------------------------------------------------------
export const space  = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 };
export const radius = { sm: 10, md: 14, lg: 20, xl: 26, blob: 32, pill: 999 };

export const type = {
  display: { fontSize: 34, fontWeight: '800', color: palette.ink, letterSpacing: -0.8 },
  h1:      { fontSize: 28, fontWeight: '800', color: palette.ink, letterSpacing: -0.6 },
  h2:      { fontSize: 22, fontWeight: '700', color: palette.ink, letterSpacing: -0.4 },
  h3:      { fontSize: 17, fontWeight: '700', color: palette.ink },
  body:    { fontSize: 17, fontWeight: '400', color: palette.ink, letterSpacing: -0.2 },
  label:   { fontSize: 15, fontWeight: '600', color: palette.inkSoft },
  caption: { fontSize: 13, fontWeight: '500', color: palette.inkSoft },
  tiny:    { fontSize: 12, fontWeight: '600', color: palette.hint },
};

// Soft, layered elevation: cards float a little above the canvas.
export const shadow = {
  card: {
    shadowColor: '#000', shadowOpacity: 0.07, shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 }, elevation: 3,
  },
  lift: {
    shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 }, elevation: 8,
  },
};

// A flat color surface (kept for older screens that call it).
export const solid = (main, _dark, r = radius.md) => ({ backgroundColor: main, borderRadius: r });

export default {
  palette, gradients, gradient, unitColors, unitColor, subjectEmoji, subjectIcon,
  space, radius, type, shadow, solid,
};
