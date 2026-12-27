import { AppText } from '@/components/AppText';
import { Card } from '@/components/ui';
import { colors, MIN_TOUCH, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { I18nManager, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// Privacy policy (מדיניות פרטיות): required by the App Store and Google Play, and its web
// address (https://<frontend>/privacy) goes in the store listings. Reachable from sign-in,
// "More" and the landlord home. Keep `privacy.lastUpdated` current and the text true to
// what the app does (check it when the AI assistant is turned on: it would send data out).

const SECTIONS = ['who', 'collect', 'notCollect', 'use', 'see', 'providers', 'keep', 'rights', 'age', 'changes', 'contact'] as const;

export default function PrivacyPolicy() {
  const { t } = useTranslation();
  const email = t('privacy.contactEmail');

  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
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
          <Ionicons name="shield-checkmark-outline" size={34} color={colors.brandDark} />
        </View>
        <AppText variant="title">{t('privacy.title')}</AppText>
        {SECTIONS.map((key) => (
          <Card key={key}>
            <AppText variant="heading">{t(`privacy.sections.${key}.heading`)}</AppText>
            <AppText variant="body">{t(`privacy.sections.${key}.body`)}</AppText>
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
          {t('privacy.lastUpdated')}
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
