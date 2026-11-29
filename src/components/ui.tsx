import { colors, MIN_TOUCH, radius } from '@/lib/theme';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';

// Shared UI. Accessibility rules (docs/accessibility.md):
// - every control has a role and a spoken label; state (disabled/busy) is announced
// - touch targets are at least MIN_TOUCH high
// - text scales with the system font size (never set allowFontScaling={false})
// - textAlign 'auto' follows the RTL setting

export function Screen({ children }: { children: React.ReactNode }) {
  return <View style={styles.screen}>{children}</View>;
}

export function Title({ children }: { children: React.ReactNode }) {
  return (
    <Text style={styles.title} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** A text field. `label` is what screen readers announce; it defaults to the placeholder. */
export function Input({ label, ...props }: TextInputProps & { label?: string }) {
  return (
    <TextInput
      placeholderTextColor={colors.textFaint}
      accessibilityLabel={label ?? props.placeholder}
      {...props}
      style={[styles.input, props.style]}
    />
  );
}

export function Button({
  label,
  onPress,
  busy,
  kind = 'primary',
  disabled,
  hint,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  kind?: 'primary' | 'secondary';
  disabled?: boolean;
  /** Extra spoken explanation of what the button does, e.g. "sends a code by SMS". */
  hint?: string;
}) {
  const off = busy || disabled;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      style={({ pressed }) => [
        styles.button,
        kind === 'secondary' && styles.secondary,
        off && styles.disabled,
        pressed && !off && styles.pressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={kind === 'primary' ? colors.onBrand : colors.brand} />
      ) : (
        <Text style={[styles.buttonText, kind === 'secondary' && styles.secondaryText]}>{label}</Text>
      )}
    </Pressable>
  );
}

/** A text link styled control (e.g. "Accessibility statement"). */
export function LinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={label} hitSlop={12} style={styles.link}>
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

export function Loading({ label }: { label?: string }) {
  return (
    <View
      style={[styles.screen, { alignItems: 'center' }]}
      accessible
      accessibilityLabel={label}
      accessibilityRole="progressbar"
    >
      <ActivityIndicator size="large" color={colors.brand} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: 24, gap: 12, backgroundColor: colors.background },
  title: { fontSize: 26, fontWeight: '800', textAlign: 'auto', color: colors.text },
  input: {
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.button,
    backgroundColor: colors.card,
    padding: 14,
    minHeight: MIN_TOUCH,
    fontSize: 16,
    textAlign: 'auto',
    color: colors.text,
  },
  button: {
    backgroundColor: colors.brand,
    borderRadius: radius.button,
    padding: 14,
    minHeight: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondary: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.brand },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.85 },
  buttonText: { color: colors.onBrand, fontSize: 16, fontWeight: '600' },
  secondaryText: { color: colors.brand },
  link: { minHeight: MIN_TOUCH, justifyContent: 'center', alignSelf: 'center' },
  linkText: { color: colors.brand, fontSize: 15, textDecorationLine: 'underline' },
});
