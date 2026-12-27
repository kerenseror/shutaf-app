/**
 * Design tokens from the Stitch design (docs/design-stitch.md), adjusted for
 * accessibility (docs/accessibility.md): every text/background pair meets
 * WCAG AA contrast (4.5:1), and input borders meet 3:1. Checked by
 * src/lib/__tests__/contrast.test.ts. Use these instead of hard-coded colors.
 *
 * Stitch's original brand teal #0D9488, emerald #10B981 and red #EF4444 fail
 * 4.5:1 on white, so the darker shades of the same hues are used for text and buttons.
 */
/**
 * "Glass over sky" design (design-glass/README.md in the repo): white text on
 * translucent glass cards over a blue sky gradient, inspired by Apple Weather.
 * Accessibility (docs/accessibility.md): every text/background pair meets WCAG AA
 * (4.5:1) even over the lightest part of the sky, and input borders meet 3:1.
 * Translucent colors are composited over the sky when tested
 * (src/lib/__tests__/contrast.test.ts). Use these instead of hard-coded colors.
 */
export const sky = ['#2B4A70', '#3A5D87', '#46698F'] as const;
/** The lightest point of the sky: what translucent colors are tested against. */
export const skyLightest = sky[sky.length - 1];

export const colors = {
  brand: '#FFFFFF', // primary buttons, links, selected chips: white on the sky
  brandSoft: 'rgba(8,20,52,0.22)',
  positive: '#BBF7D0', // "others owe you"
  positiveSoft: 'rgba(20,83,45,0.45)',
  negative: '#FEE2E2', // "you owe"
  negativeSoft: 'rgba(127,29,29,0.42)',
  warning: '#FDE68A',
  warningSoft: 'rgba(120,53,15,0.42)',
  background: 'transparent', // screens are transparent: the sky shows through (app/_layout.tsx)
  backgroundMint: 'rgba(20,83,45,0.30)',
  card: 'rgba(8,20,52,0.30)', // glass
  border: 'rgba(255,255,255,0.20)', // decorative dividers and glass edges only
  inputBorder: 'rgba(255,255,255,0.60)', // form controls: 3:1 against the sky
  text: '#FFFFFF',
  textMuted: '#EDF2F8',
  textFaint: '#E0E8F2', // still 4.5:1, also used for placeholders
  onBrand: '#2B4A70', // text and icons on white buttons
  brandDark: '#FFFFFF', // accent icons and text on glass
  onBrandMuted: '#3A5D87',
  sheet: '#2B4A70', // solid sky for dialogs and bottom sheets (nothing behind them to see through)
  backdrop: 'rgba(8,18,44,0.6)',
} as const;

/** Heebo: loaded in app/_layout.tsx. */
export const fonts = {
  light: 'Heebo_300Light',
  regular: 'Heebo_400Regular',
  medium: 'Heebo_500Medium',
  bold: 'Heebo_700Bold',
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
  ['onBrand', 'brand'],
  ['onBrandMuted', 'brand'],
  ['text', 'brandSoft'],
  ['text', 'sheet'],
  ['textMuted', 'sheet'],
  ['brand', 'brandSoft'],
];

export const radius = { card: 20, sheet: 28, button: 26, chip: 999, tile: 16 } as const;

/** Minimum touch target (Apple HIG 44pt, Android 48dp). */
export const MIN_TOUCH = 48;

/** Glass cards get an edge instead of a drop shadow. */
export const shadow = {
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.20)',
} as const;
