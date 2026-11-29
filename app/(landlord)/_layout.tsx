import { colors, MIN_TOUCH } from '@/lib/theme';
import { router, Stack } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

// The landlord's area: business-like and clean (spec §11). No access to bills, shopping or calendar.
export default function LandlordLayout() {
  const { t } = useTranslation();
  return (
    <Stack
      screenOptions={{
        title: t('landlord.title'),
        headerTitleAlign: 'center',
        headerRight: () => (
          <Pressable
            onPress={() => router.push('/accessibility')}
            accessibilityRole="link"
            accessibilityLabel={t('accessibility.link')}
            hitSlop={8}
            style={{ minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ fontSize: 22, color: colors.brand }} importantForAccessibility="no">
              ♿︎
            </Text>
          </Pressable>
        ),
      }}
    />
  );
}
