import { QuickAddChoice, QuickAddSheet } from '@/components/QuickAddSheet';
import { skyScreenLayout } from '@/components/SkyScreen';
import { colors, fonts, MIN_TOUCH, sky } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router, Tabs, useLocalSearchParams } from 'expo-router';
import { ComponentProps, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';

type IconName = ComponentProps<typeof Ionicons>['name'];

const tabIcon =
  (outline: IconName, filled: IconName) =>
  ({ color, focused }: { color: string; focused: boolean }) => (
    <Ionicons name={focused ? filled : outline} size={24} color={color} />
  );

// App shell (Stitch): Home · Shopping · (+) · Calendar · More.
// Requests, the assistant and expenses/bills are reached from "More" (hidden tabs);
// the new-expense form (expense-new) is opened from the + sheet, Home and Bills;
// a request (request) and the new-request form (request-new) from Requests.
export default function PartnerTabs() {
  const { t } = useTranslation();
  const { aptId } = useLocalSearchParams<{ aptId: string }>();
  const [adding, setAdding] = useState(false);

  function choose(choice: QuickAddChoice) {
    setAdding(false);
    if (choice === 'event') {
      router.push({ pathname: '/(partner)/[aptId]/calendar', params: { aptId, new: '1' } });
    } else if (choice === 'expense') {
      router.push({ pathname: '/(partner)/[aptId]/expense-new', params: { aptId } });
    } else {
      router.push({ pathname: '/(partner)/[aptId]/shopping', params: { aptId, add: '1' } });
    }
  }

  const back = () => (
    <Pressable
      onPress={() => router.back()}
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
      style={styles.back}
      hitSlop={8}
    >
      <Ionicons name={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'} size={24} color={colors.brand} />
    </Pressable>
  );

  return (
    <>
      <Tabs
        screenLayout={skyScreenLayout}
        // Back from a hidden screen returns to where it was opened (More, Home, Bills…), not always Home.
        backBehavior="history"
        screenOptions={{
          headerTitleAlign: 'center',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: sky[0] }, // opaque: screens you left stay mounted underneath
          headerTransparent: false,
          headerTitleStyle: { fontFamily: fonts.bold, fontSize: 18, color: colors.text },
          tabBarActiveTintColor: colors.brand,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
          tabBarStyle: styles.tabBar,
          tabBarItemStyle: styles.tabItem,
          tabBarActiveBackgroundColor: 'rgba(255,255,255,0.18)',
          sceneStyle: { backgroundColor: sky[0] },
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
        <Tabs.Screen name="bills" options={{ href: null, title: t('expenses.title'), headerLeft: back }} />
        <Tabs.Screen name="expense-new" options={{ href: null, title: t('expenses.newTitle'), headerLeft: back }} />
        <Tabs.Screen name="request" options={{ href: null, title: t('requests.detailTitle'), headerLeft: back }} />
        <Tabs.Screen name="request-new" options={{ href: null, title: t('requests.newTitle'), headerLeft: back }} />
      </Tabs>
      <QuickAddSheet visible={adding} onClose={() => setAdding(false)} onChoose={choose} />
    </>
  );
}

const styles = StyleSheet.create({
  // Floating glass bar over the sky (design-glass).
  tabBar: {
    marginHorizontal: 12,
    marginBottom: 18,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(8,18,44,0.55)',
    borderTopWidth: 1,
    borderWidth: 1,
    borderTopColor: colors.border,
    borderColor: colors.border,
    paddingTop: 6,
    paddingBottom: 6,
    elevation: 0,
  },
  tabItem: { borderRadius: 28, marginHorizontal: 2, overflow: 'hidden' },
  addSlot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  addButton: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MIN_TOUCH,
  },
  back: { minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
});
