import { AppText } from '@/components/AppText';
import { Card } from '@/components/ui';
import { colors, MIN_TOUCH, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { I18nManager, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// Accessibility statement (הצהרת נגישות), required by the Equal Rights for Persons
// with Disabilities regulations / IS 5568. Reachable from sign-in, home and "More".
// Keep `accessibility.lastReviewed` and the contact details current.

const SECTIONS = ['about', 'standard', 'features', 'limits', 'alternative', 'contact'] as const;

export default function AccessibilityStatement() {
  const { t } = useTranslation();
  const email = t('accessibility.contactEmail');

  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
          style={styles.back}
          hitSlop={8}
        >
          <Ionicons name={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'} size={26} color={colors.brand} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.icon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Ionicons name="accessibility" size={34} color={colors.brandDark} />
        </View>
        <AppText variant="title">{t('accessibility.title')}</AppText>
        {SECTIONS.map((key) => (
          <Card key={key}>
            <AppText variant="heading">{t(`accessibility.sections.${key}.heading`)}</AppText>
            <AppText variant="body">{t(`accessibility.sections.${key}.body`)}</AppText>
            {key === 'contact' && (
              <Pressable
                onPress={() => Linking.openURL(`mailto:${email}`)}
                accessibilityRole="link"
                style={styles.mail}
              >
                <Ionicons name="mail-outline" size={18} color={colors.brand} />
                <AppText variant="bodyStrong" color={colors.brand} style={{ textDecorationLine: 'underline' }}>
                  {email}
                </AppText>
              </Pressable>
            )}
          </Card>
        ))}
        <AppText variant="caption" color={colors.textMuted}>
          {t('accessibility.lastReviewed')}
        </AppText>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: space.sm },
  back: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xxl },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mail: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: MIN_TOUCH },
});
