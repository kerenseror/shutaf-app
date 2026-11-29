/**
 * Design tokens from the Stitch design (docs/design-stitch.md), adjusted for
 * accessibility (docs/accessibility.md): every text/background pair meets
 * WCAG AA contrast (4.5:1), and input borders meet 3:1. Checked by
 * src/lib/__tests__/contrast.test.ts. Use these instead of hard-coded colors.
 *
 * Stitch's original brand teal #0D9488, emerald #10B981 and red #EF4444 fail
 * 4.5:1 on white, so the darker shades of the same hues are used for text and buttons.
 */
export const colors = {
  brand: '#0F766E', // teal-700 (Stitch #0D9488 is only 3.7:1 with white text)
  brandSoft: '#CCFBF1',
  positive: '#047857', // emerald-700, "others owe you" (Stitch #10B981 is 2.5:1)
  positiveSoft: '#D1FAE5',
  negative: '#B91C1C', // red-700, "you owe" (Stitch #EF4444 is 3.8:1)
  negativeSoft: '#FEE2E2',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  background: '#F8FAFC',
  backgroundMint: '#F0FDF4',
  card: '#FFFFFF',
  border: '#E2E8F0', // decorative dividers only
  inputBorder: '#7B8BA0', // form controls: 3:1 against white
  text: '#0F172A',
  textMuted: '#475569',
  textFaint: '#64748B', // still 4.5:1, also used for placeholders
  onBrand: '#FFFFFF',
  brandDark: '#115E59', // teal-800, hero card gradient end
  onBrandMuted: '#CCFBF1', // secondary text on the brand hero card
} as const;

/** Rubik (Stitch): loaded in app/_layout.tsx. */
export const fonts = {
  regular: 'Rubik_400Regular',
  medium: 'Rubik_500Medium',
  bold: 'Rubik_700Bold',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** Avatar colors: dark text on a soft background, all pairs pass 4.5:1 (tested). */
export const avatarPalette = [
  { bg: '#CCFBF1', fg: '#115E59' },
  { bg: '#E0E7FF', fg: '#3730A3' },
  { bg: '#FCE7F3', fg: '#9D174D' },
  { bg: '#FEF3C7', fg: '#92400E' },
  { bg: '#DCFCE7', fg: '#166534' },
  { bg: '#FFE4E6', fg: '#9F1239' },
] as const;

/** Text/background pairs that must reach 4.5:1 (checked in tests). */
export const textPairs: [keyof typeof colors, keyof typeof colors][] = [
  ['text', 'background'],
  ['text', 'card'],
  ['textMuted', 'background'],
  ['textMuted', 'card'],
  ['textFaint', 'card'],
  ['textFaint', 'background'],
  ['onBrand', 'brand'],
  ['brand', 'card'],
  ['brand', 'background'],
  ['positive', 'card'],
  ['positive', 'background'],
  ['positive', 'positiveSoft'],
  ['negative', 'card'],
  ['negative', 'background'],
  ['negative', 'negativeSoft'],
  ['warning', 'warningSoft'],
  ['onBrand', 'brandDark'],
  ['onBrandMuted', 'brandDark'],
  ['onBrandMuted', 'brand'],
  ['text', 'brandSoft'],
  ['brand', 'brandSoft'],
];

export const radius = { card: 24, sheet: 28, button: 16, chip: 999, tile: 18 } as const;

/** Minimum touch target (Apple HIG 44pt, Android 48dp). */
export const MIN_TOUCH = 48;

export const shadow = {
  shadowColor: '#0F172A',
  shadowOpacity: 0.06,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
} as const;
