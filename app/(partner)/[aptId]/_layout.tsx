import { colors, MIN_TOUCH } from '@/lib/theme';
import { router, Tabs } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

export default function PartnerTabs() {
  const { t } = useTranslation();
  return (
    <Tabs
      screenOptions={{
        headerTitleAlign: 'center',
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.textMuted,
        headerRight: () => (
          <Pressable
            onPress={() => router.push('/accessibility')}
            accessibilityRole="link"
            accessibilityLabel={t('accessibility.link')}
            hitSlop={8}
            style={{
              minHeight: MIN_TOUCH,
              minWidth: MIN_TOUCH,
              alignItems: 'center',
              justifyContent: 'center',
              marginHorizontal: 8,
            }}
          >
            <Text style={{ fontSize: 22, color: colors.brand }} importantForAccessibility="no">
              ♿︎
            </Text>
          </Pressable>
        ),
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home') }} />
      <Tabs.Screen name="shopping" options={{ title: t('tabs.shopping') }} />
      <Tabs.Screen name="calendar" options={{ title: t('tabs.calendar') }} />
      <Tabs.Screen name="requests" options={{ title: t('tabs.requests') }} />
      <Tabs.Screen name="assistant" options={{ title: t('tabs.assistant') }} />
    </Tabs>
  );
}
