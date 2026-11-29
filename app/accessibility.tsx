import { colors } from '@/lib/theme';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';

// Accessibility statement (הצהרת נגישות), required by the Equal Rights for Persons
// with Disabilities regulations / IS 5568. Reachable from sign-in and from every tab.
// Keep `accessibility.lastReviewed` and the contact details current.

const SECTIONS = ['about', 'standard', 'features', 'limits', 'alternative', 'contact'] as const;

export default function AccessibilityStatement() {
  const { t } = useTranslation();
  const email = t('accessibility.contactEmail');

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: t('accessibility.title') }} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title} accessibilityRole="header">
          {t('accessibility.title')}
        </Text>
        {SECTIONS.map((key) => (
          <View key={key} style={styles.section}>
            <Text style={styles.heading} accessibilityRole="header">
              {t(`accessibility.sections.${key}.heading`)}
            </Text>
            <Text style={styles.block}>{t(`accessibility.sections.${key}.body`)}</Text>
          </View>
        ))}
        <Text style={styles.email} accessibilityRole="link" onPress={() => Linking.openURL(`mailto:${email}`)}>
          {email}
        </Text>
        <Text style={styles.reviewed}>{t('accessibility.lastReviewed')}</Text>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 16, backgroundColor: colors.background },
  title: { fontSize: 26, fontWeight: '800', color: colors.text, textAlign: 'auto' },
  block: { fontSize: 16, lineHeight: 24, color: colors.text, textAlign: 'auto' },
  section: { gap: 4 },
  heading: { fontSize: 18, fontWeight: '700', color: colors.text, textAlign: 'auto' },
  email: { fontSize: 16, color: colors.brand, textDecorationLine: 'underline', textAlign: 'auto' },
  reviewed: { fontSize: 14, color: colors.textMuted, textAlign: 'auto' },
});
