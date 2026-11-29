import { colors, fonts } from '@/lib/theme';
import { StyleSheet, Text, TextProps } from 'react-native';

type Variant = 'display' | 'title' | 'heading' | 'body' | 'bodyStrong' | 'caption' | 'label';

const variants = StyleSheet.create({
  display: { fontFamily: fonts.bold, fontSize: 34, lineHeight: 42 },
  title: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 32 },
  heading: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 26 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 24 },
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  label: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
});

/**
 * All app text goes through this component so the font, sizes and RTL alignment
 * stay consistent. Headings are announced as headers by screen readers.
 * Never set allowFontScaling={false} (docs/accessibility.md).
 */
export function AppText({
  variant = 'body',
  color = colors.text,
  center,
  style,
  ...props
}: TextProps & { variant?: Variant; color?: string; center?: boolean }) {
  const isHeader = variant === 'display' || variant === 'title' || variant === 'heading';
  return (
    <Text
      accessibilityRole={isHeader ? 'header' : props.accessibilityRole}
      {...props}
      style={[variants[variant], { color, textAlign: center ? 'center' : 'auto' }, style]}
    />
  );
}
