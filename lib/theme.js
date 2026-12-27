// lib/theme.js
// Single source of truth for StudyApp's look. Import what you need:
//   import { palette, gradients, unitColor, subjectEmoji, space, radius, type, shadow, solid } from '../lib/theme';
//
// IDENTITY: "Margin notes". StudyApp feels like your own notebook the week
// before an exam: grid paper, ballpen blue, a red pen that circles what
// matters, a yellow highlighter, and Kit as a sticker with handwritten asides.
//   Type:  Figtree (bold, confident UI) + Caveat (Kit's handwriting, sparingly).
//   Color: ink, ballpen blue for action, red pen for "look here" and wrong,
//          highlighter for progress. Every text pair here is WCAG AA.

export const fonts = {
  display: 'Figtree_800ExtraBold',
  displayBold: 'Figtree_800ExtraBold',
  displayMedium: 'Figtree_700Bold',
  ui: 'Figtree_600SemiBold',
  body: 'Figtree_500Medium',
  hand: 'Caveat_700Bold',
};

// ---------------------------------------------------------------------------
// Palette: main (safe under white text) / dark (text on its tint) / soft (tint).
// ---------------------------------------------------------------------------
export const palette = {
  primary: '#2347D9', primaryDark: '#1A36A8', primarySoft: '#E6ECFC',   // ballpen blue
  redPen: '#D63A1F', note: '#FFF8CF', noteEdge: '#FFD400', grid: '#E7EDF9',

  green:  '#15803d', greenDark:  '#166534', greenSoft:  '#e3f5e9',
  blue:   '#1f4fd1', blueDark:   '#173c9e', blueSoft:   '#e8eefc',
  purple: '#be185d', purpleDark: '#9d174d', purpleSoft: '#fce7f1',     // magenta pen, no violet
  orange: '#c2410c', orangeDark: '#9a3412', orangeSoft: '#fdeee4',     // ember
  red:    '#C2361C', redDark:    '#9E2A14', redSoft:    '#FDECE8',     // red pen
  teal:   '#0f766e', tealDark:   '#115e59', tealSoft:   '#e0f2f0',
  pink:   '#be185d', pinkDark:   '#9d174d', pinkSoft:   '#fce7f1',
  gold:   '#ffe14d', goldDark:   '#8a6a00',
  indigo: '#1f4fd1',

  highlight: '#FFE45C',  // the highlighter stroke
  highlightGreen: '#8DEBA0',   // green highlighter: the right answer

  ink:      '#1D2433',
  inkSoft:  '#4E566B',
  hint:     '#5F677C',   // muted text, still 4.5:1 on the page
  line:     'rgba(29,36,51,0.12)',
  rule:     '#C9D3EA',   // dashed notebook rules between rows
  muted:    '#9AA3B8',   // idle dots and disabled send
  lineSoft: '#eceff4',
  bg:       '#ffffff',
  bgSoft:   'transparent',   // screens sit on the grid paper drawn behind every navigator
  white:    '#ffffff',

  track:        '#e6e9f0',
  lockedNode:   '#e6e9f0',
  lockedNodeDk: '#d3d8e2',
  lockedText:   '#6b7487',
};

// Screens that still render <LinearGradient> get one flat color (two equal stops).
const flat = (c) => [c, c];
export const gradients = {
  primary: flat(palette.primary),
  grape:   flat(palette.pink),
  sky:     flat(palette.teal),
  mint:    flat(palette.green),
  sunset:  flat(palette.orange),
  coral:   flat(palette.red),
  gold:    flat(palette.gold),
};
export const gradient = (name) => gradients[name] || gradients.primary;

// ---------------------------------------------------------------------------
// Unit identity colors + matching gradient. Cycle for classrooms/units/chapters.
// ---------------------------------------------------------------------------
// Chapter colors: the pens in a pencil case. All pass 4.5:1 under white text.
export const unitColors = [
  { main: palette.blue,   dark: palette.blueDark,   soft: palette.blueSoft,   grad: gradients.primary },
  { main: palette.green,  dark: palette.greenDark,  soft: palette.greenSoft,  grad: gradients.mint },
  { main: palette.orange, dark: palette.orangeDark, soft: palette.orangeSoft, grad: gradients.sunset },
  { main: palette.teal,   dark: palette.tealDark,   soft: palette.tealSoft,   grad: gradients.sky },
  { main: palette.pink,   dark: palette.pinkDark,   soft: palette.pinkSoft,   grad: gradients.grape },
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
export const radius = { sm: 8, md: 12, lg: 14, xl: 18, blob: 24, pill: 999 };

export const type = {
  // One loud line per screen (lesson learned: a single confident headline,
  // everything around it quiet).
  hero:    { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, color: palette.ink, letterSpacing: -1 },
  hand:    { fontFamily: fonts.hand, fontSize: 24, lineHeight: 26, color: palette.primary },
  display: { fontFamily: fonts.display, fontSize: 34, color: palette.ink, letterSpacing: -0.4 },
  h1:      { fontFamily: fonts.display, fontSize: 28, color: palette.ink, letterSpacing: -0.3 },
  h2:      { fontFamily: fonts.display, fontSize: 22, color: palette.ink },
  h3:      { fontFamily: fonts.displayMedium, fontSize: 17, color: palette.ink },
  body:    { fontSize: 17, fontWeight: '500', color: palette.ink },
  label:   { fontSize: 15, fontWeight: '500', color: palette.inkSoft },
  caption: { fontSize: 13, fontWeight: '500', color: palette.inkSoft },
  tiny:    { fontSize: 13, fontWeight: '500', color: palette.hint },
};

// Cards are index cards: a firm ink outline on white paper, no blur.
export const shadow = {
  card: {
    backgroundColor: '#ffffff', borderWidth: 2, borderColor: palette.ink,
  },
  lift: {
    shadowColor: '#111827', shadowOpacity: 0.16, shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 }, elevation: 6,
  },
};

// A flat color surface (kept for older screens that call it).
export const solid = (main, _dark, r = radius.md) => ({ backgroundColor: main, borderRadius: r });

export default {
  palette, fonts, gradients, gradient, unitColors, unitColor, subjectEmoji, subjectIcon,
  space, radius, type, shadow, solid,
};
