import { AppText } from '@/components/AppText';
import { colors, MIN_TOUCH, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';

/** A header with a back button, for screens outside the partner tabs (landlord area, notifications). */
export function ScreenHeader({ title, trailing }: { title: string; trailing?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <View style={styles.header}>
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
        style={styles.back}
        hitSlop={8}
      >
        <Ionicons name={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'} size={24} color={colors.brand} />
      </Pressable>
      <AppText variant="heading" style={{ flex: 1 }} numberOfLines={1}>
        {title}
      </AppText>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.sm, paddingVertical: space.xs },
  back: { minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
});
