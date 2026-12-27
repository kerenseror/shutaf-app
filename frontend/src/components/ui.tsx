import { AppText } from '@/components/AppText';
import { colors, fonts, MIN_TOUCH, radius, shadow, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode, Ref } from 'react';
import {
  ActivityIndicator,
  I18nManager,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// Shared UI kit (design: docs/design-stitch.md, accessibility: docs/accessibility.md).
// - every control has a role, a spoken label and its state
// - touch targets are at least MIN_TOUCH
// - colors only from the theme

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Full-screen scrollable page with the app background and safe-area padding. */
export function Page({
  children,
  scroll = true,
  padded = true,
  edges = ['top'] as ('top' | 'bottom')[],
}: {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  edges?: ('top' | 'bottom')[];
}) {
  const inner = padded ? styles.pagePadding : undefined;
  return (
    <SafeAreaView style={styles.page} edges={edges}>
      {scroll ? (
        <ScrollView contentContainerStyle={[inner, { paddingBottom: 120 }]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, inner]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

/** Kept for simple centered forms (sign-in, forgot password). */
export function Screen({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return <AppText variant="title">{children}</AppText>;
}

export function Card({
  children,
  style,
  tone = 'card',
}: {
  children: ReactNode;
  style?: ViewStyle;
  tone?: 'card' | 'mint';
}) {
  return (
    <View style={[styles.card, tone === 'mint' && { backgroundColor: colors.backgroundMint }, style]}>{children}</View>
  );
}

export function SectionHeader({ title, action }: { title: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.sectionHeader}>
      <AppText variant="heading">{title}</AppText>
      {action && (
        <Pressable onPress={action.onPress} accessibilityRole="button" hitSlop={10} style={styles.sectionAction}>
          <AppText variant="label" color={colors.brand}>
            {action.label}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

/** A text field. `label` is what screen readers announce; it defaults to the placeholder. */
export function Input({
  label,
  icon,
  inputRef,
  ...props
}: TextInputProps & { label?: string; icon?: IconName; inputRef?: Ref<TextInput> }) {
  return (
    <View style={styles.inputWrap}>
      {icon && <Ionicons name={icon} size={20} color={colors.textFaint} style={{ marginHorizontal: 4 }} />}
      <TextInput
        ref={inputRef}
        placeholderTextColor={colors.textFaint}
        accessibilityLabel={label ?? props.placeholder}
        {...props}
        style={[styles.input, props.style]}
      />
    </View>
  );
}

export function Button({
  label,
  onPress,
  busy,
  kind = 'primary',
  disabled,
  hint,
  icon,
  size = 'md',
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  /** Extra spoken explanation of what the button does. */
  hint?: string;
  icon?: IconName;
  size?: 'md' | 'sm';
}) {
  const off = busy || disabled;
  const fg = kind === 'primary' ? colors.onBrand : kind === 'danger' ? colors.negative : colors.brand;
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
        size === 'sm' && styles.buttonSm,
        kind === 'primary' && styles.primary,
        kind === 'secondary' && styles.secondary,
        kind === 'danger' && styles.danger,
        off && styles.disabled,
        pressed && !off && styles.pressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.buttonInner}>
          {icon && <Ionicons name={icon} size={size === 'sm' ? 16 : 19} color={fg} />}
          <AppText variant="label" color={fg} style={size === 'md' && { fontSize: 16 }}>
            {label}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

/** Round icon-only button, e.g. in a header. */
export function IconButton({
  icon,
  label,
  onPress,
  color = colors.text,
  badge,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  badge?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={22} color={color} />
      {badge && <View style={styles.badgeDot} />}
    </Pressable>
  );
}

/** Small status pill. Always text, never color alone. */
export function Chip({
  label,
  tone = 'neutral',
  icon,
}: {
  label: string;
  tone?: 'neutral' | 'positive' | 'negative' | 'warning' | 'brand';
  icon?: IconName;
}) {
  const map = {
    neutral: { bg: colors.border, fg: colors.text },
    positive: { bg: colors.positiveSoft, fg: colors.positive },
    negative: { bg: colors.negativeSoft, fg: colors.negative },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    brand: { bg: colors.brandSoft, fg: colors.brandDark },
  }[tone];
  return (
    <View style={[styles.chip, { backgroundColor: map.bg }]}>
      {icon && <Ionicons name={icon} size={13} color={map.fg} />}
      <AppText variant="caption" color={map.fg} style={{ fontFamily: fonts.medium }}>
        {label}
      </AppText>
    </View>
  );
}

/** A tappable list row with a leading icon tile and a chevron. */
export function ListRow({
  icon,
  title,
  subtitle,
  onPress,
  tone = 'brand',
  trailing,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  tone?: 'brand' | 'negative' | 'neutral';
  trailing?: ReactNode;
}) {
  const tile = { brand: colors.brandSoft, negative: colors.negativeSoft, neutral: colors.border }[tone];
  const fg = { brand: colors.brandDark, negative: colors.negative, neutral: colors.text }[tone];
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      style={({ pressed }) => [styles.listRow, pressed && { backgroundColor: colors.background }]}
    >
      <View style={[styles.rowIcon, { backgroundColor: tile }]}>
        <Ionicons name={icon} size={20} color={fg} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong" color={tone === 'negative' ? colors.negative : colors.text}>
          {title}
        </AppText>
        {!!subtitle && (
          <AppText variant="caption" color={colors.textMuted}>
            {subtitle}
          </AppText>
        )}
      </View>
      {trailing}
      {onPress && (
        <Ionicons name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.textFaint} />
      )}
    </Pressable>
  );
}

/** Friendly empty / coming-soon state. */
export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: IconName;
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={36} color={colors.brand} />
      </View>
      <AppText variant="heading" center>
        {title}
      </AppText>
      <AppText variant="body" color={colors.textMuted} center>
        {body}
      </AppText>
      {action && <Button label={action.label} onPress={action.onPress} />}
    </View>
  );
}

/** A text link styled control (e.g. "Accessibility statement"). */
export function LinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={label} hitSlop={12} style={styles.link}>
      <AppText variant="label" color={colors.brand} style={{ textDecorationLine: 'underline' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** Two-option segmented control (e.g. create / join). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segmented} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.segment, on && styles.segmentOn]}
          >
            <AppText variant="label" color={on ? colors.brandDark : colors.textMuted}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** An error message announced right away by screen readers (role alert). Not color alone: icon + text. */
export function ErrorBox({ message }: { message: string }) {
  return (
    <View style={styles.errorBox} accessibilityLiveRegion="assertive" accessibilityRole="alert">
      <Ionicons name="alert-circle" size={18} color={colors.negative} />
      <AppText variant="caption" color={colors.negative} style={{ flex: 1 }}>
        {message}
      </AppText>
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  return (
    <View style={[styles.page, styles.center]} accessible accessibilityLabel={label} accessibilityRole="progressbar">
      <ActivityIndicator size="large" color={colors.brand} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  pagePadding: { padding: space.lg, gap: space.lg },
  center: { alignItems: 'center', justifyContent: 'center' },
  screen: { flexGrow: 1, justifyContent: 'center', padding: space.xl, gap: space.md },
  card: { ...shadow, backgroundColor: colors.card, borderRadius: radius.card, padding: space.lg, gap: space.sm },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.sm },
  sectionAction: { minHeight: 40, justifyContent: 'center' },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.button,
    backgroundColor: colors.card,
    paddingHorizontal: space.md,
    minHeight: 52,
  },
  input: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.text,
    textAlign: 'auto',
    paddingVertical: 12,
  },
  button: {
    borderRadius: radius.button,
    minHeight: 52,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSm: { minHeight: MIN_TOUCH, paddingHorizontal: space.md },
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  primary: { backgroundColor: colors.brand },
  secondary: { backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.brand },
  danger: { backgroundColor: colors.negativeSoft },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  iconButton: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    borderRadius: MIN_TOUCH / 2,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  badgeDot: {
    position: 'absolute',
    top: 11,
    end: 12,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.negative,
    borderWidth: 1.5,
    borderColor: colors.card,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.chip,
    alignSelf: 'flex-start',
  },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingVertical: space.sm },
  rowIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', gap: space.md, paddingVertical: space.xxl, paddingHorizontal: space.xl },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 28,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  link: { minHeight: MIN_TOUCH, justifyContent: 'center', alignSelf: 'center' },
  segmented: { flexDirection: 'row', backgroundColor: colors.border, borderRadius: radius.button, padding: 4 },
  segment: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: colors.card, ...shadow },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderRadius: 12,
    padding: space.md,
    backgroundColor: colors.negativeSoft,
  },
});
