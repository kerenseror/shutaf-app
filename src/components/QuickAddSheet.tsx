import { AppText } from '@/components/AppText';
import { IconName } from '@/components/ui';
import { colors, MIN_TOUCH, radius, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type QuickAddChoice = 'expense' | 'item' | 'event';

const OPTIONS: { key: QuickAddChoice; icon: IconName; soon?: boolean }[] = [
  { key: 'expense', icon: 'receipt-outline', soon: true },
  { key: 'item', icon: 'cart-outline', soon: true },
  { key: 'event', icon: 'calendar-outline' },
];

/** Bottom sheet opened by the center + tab (Stitch app shell). */
export function QuickAddSheet({
  visible,
  onClose,
  onChoose,
}: {
  visible: boolean;
  onClose: () => void;
  onChoose: (choice: QuickAddChoice) => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityLabel={t('quickAdd.close')}
        accessibilityRole="button"
      />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]} accessibilityViewIsModal>
        <View style={styles.grabber} />
        <AppText variant="heading">{t('quickAdd.title')}</AppText>
        {OPTIONS.map((o) => (
          <Pressable
            key={o.key}
            onPress={() => onChoose(o.key)}
            accessibilityRole="button"
            accessibilityLabel={`${t(`quickAdd.${o.key}`)}. ${t(`quickAdd.${o.key}Hint`)}${o.soon ? `. ${t('common.comingSoon')}` : ''}`}
            style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.background }]}
          >
            <View style={styles.optionIcon}>
              <Ionicons name={o.icon} size={22} color={colors.brandDark} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong">{t(`quickAdd.${o.key}`)}</AppText>
              <AppText variant="caption" color={colors.textMuted}>
                {t(`quickAdd.${o.key}Hint`)}
              </AppText>
            </View>
            {o.soon && (
              <View style={styles.soon}>
                <AppText variant="caption" color={colors.warning}>
                  {t('common.comingSoon')}
                </AppText>
              </View>
            )}
          </Pressable>
        ))}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.4)' },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: space.xl,
    gap: space.sm,
  },
  grabber: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    marginBottom: space.sm,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: MIN_TOUCH + 16,
    borderRadius: 16,
    paddingHorizontal: space.sm,
  },
  optionIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soon: { backgroundColor: colors.warningSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 },
});
