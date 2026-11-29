import { avatarPalette, fonts } from '@/lib/theme';
import { StyleSheet, Text, View } from 'react-native';

/** Initials in a colored circle. The color is stable per user id. Decorative for screen readers. */
export function Avatar({ id, name, size = 44 }: { id: string; name: string; size?: number }) {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const { bg, fg } = avatarPalette[hash % avatarPalette.length];
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join('') || '?';

  return (
    <View
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={[styles.text, { color: fg, fontSize: size * 0.4 }]}>{initials}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
  text: { fontFamily: fonts.bold },
});
