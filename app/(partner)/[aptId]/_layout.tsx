import { QuickAddChoice, QuickAddSheet } from '@/components/QuickAddSheet';
import { colors, fonts, MIN_TOUCH } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router, Tabs, useLocalSearchParams } from 'expo-router';
import { ComponentProps, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, I18nManager, Pressable, StyleSheet, View } from 'react-native';

type IconName = ComponentProps<typeof Ionicons>['name'];

const tabIcon =
  (outline: IconName, filled: IconName) =>
  ({ color, focused }: { color: string; focused: boolean }) => (
    <Ionicons name={focused ? filled : outline} size={24} color={color} />
  );

// App shell (Stitch): Home · Shopping · (+) · Calendar · More.
// Requests, the assistant and fixed bills are reached from "More" (hidden tabs).
export default function PartnerTabs() {
  const { t } = useTranslation();
  const { aptId } = useLocalSearchParams<{ aptId: string }>();
  const [adding, setAdding] = useState(false);

  function choose(choice: QuickAddChoice) {
    setAdding(false);
    if (choice === 'event') {
      router.push({ pathname: '/(partner)/[aptId]/calendar', params: { aptId, new: '1' } });
    } else {
      Alert.alert(t('common.comingSoon')); // week 2 (expense) and week 3 (shopping)
    }
  }

  const back = () => (
    <Pressable
      onPress={() => router.back()}
      accessibilityRole="button"
      accessibilityLabel={t('common.cancel')}
      style={styles.back}
      hitSlop={8}
    >
      <Ionicons name={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'} size={24} color={colors.brand} />
    </Pressable>
  );

  return (
    <>
      <Tabs
        screenOptions={{
          headerTitleAlign: 'center',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTitleStyle: { fontFamily: fonts.bold, fontSize: 18, color: colors.text },
          tabBarActiveTintColor: colors.brand,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
          tabBarStyle: styles.tabBar,
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{ title: t('tabs.home'), headerShown: false, tabBarIcon: tabIcon('home-outline', 'home') }}
        />
        <Tabs.Screen
          name="shopping"
          options={{ title: t('tabs.shopping'), tabBarIcon: tabIcon('cart-outline', 'cart') }}
        />
        <Tabs.Screen
          name="add"
          options={{
            title: t('tabs.add'),
            tabBarButton: () => (
              <View style={styles.addSlot}>
                <Pressable
                  onPress={() => setAdding(true)}
                  accessibilityRole="button"
                  accessibilityLabel={t('quickAdd.title')}
                  style={({ pressed }) => [styles.addButton, pressed && { transform: [{ scale: 0.95 }] }]}
                >
                  <Ionicons name="add" size={32} color={colors.onBrand} />
                </Pressable>
              </View>
            ),
          }}
        />
        <Tabs.Screen
          name="calendar"
          options={{
            title: t('tabs.calendar'),
            headerShown: false,
            tabBarIcon: tabIcon('calendar-outline', 'calendar'),
          }}
        />
        <Tabs.Screen name="more" options={{ title: t('tabs.more'), tabBarIcon: tabIcon('grid-outline', 'grid') }} />
        <Tabs.Screen name="requests" options={{ href: null, title: t('more.requests'), headerLeft: back }} />
        <Tabs.Screen name="assistant" options={{ href: null, title: t('more.assistant'), headerLeft: back }} />
        <Tabs.Screen name="bills" options={{ href: null, title: t('more.bills'), headerLeft: back }} />
      </Tabs>
      <QuickAddSheet visible={adding} onClose={() => setAdding(false)} onChoose={choose} />
    </>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.card,
    borderTopColor: colors.border,
    height: 84,
    paddingTop: 8,
  },
  addSlot: { flex: 1, alignItems: 'center' },
  addButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    marginTop: -22,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: colors.background,
    shadowColor: colors.brandDark,
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
    minHeight: MIN_TOUCH,
  },
  back: { minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
});
