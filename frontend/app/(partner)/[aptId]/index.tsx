import { AppText } from '@/components/AppText';
import { ApartmentSwitcher } from '@/components/ApartmentSwitcher';
import { Avatar } from '@/components/Avatar';
import { Button, Card, Chip, IconButton, IconName, Loading, SectionHeader } from '@/components/ui';
import { formatMoney, netPositions, personalStatus, Transfer, serverErrorKey } from '@/domain';
import { useSession } from '@/lib/session';
import { expenseIcon } from '@/domain/icons';
import { db } from '@/lib/db';
import { colors, fonts, MIN_TOUCH, radius, shadow, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface Activity {
  id: string;
  description: string;
  amount_minor: number;
  kind: 'bill' | 'purchase' | 'spontaneous';
  payer_id: string;
  created_at: string;
  shares: number;
}

interface HomeData {
  pairs: Transfer[];
  names: Record<string, string>;
  apartmentName: string;
  currency: string;
  activity: Activity[];
  /** Any unread row in public.notifications (RLS: only my own). */
  unread: boolean;
}

const KIND_ICON: Record<Activity['kind'], IconName> = {
  bill: 'receipt-outline',
  purchase: 'cart-outline',
  spontaneous: 'fast-food-outline',
};

// Home & balances (spec §4.3, Stitch screen 3): bottom line hero, a card per
// roommate with "mark as paid" (US-14), quick actions and recent activity.
export default function Home() {
  const { aptId } = useLocalSearchParams<{ aptId: string }>();
  const { session } = useSession();
  const { t, i18n } = useTranslation();
  const [data, setData] = useState<HomeData | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [switching, setSwitching] = useState(false);

  const load = useCallback(async () => {
    const [balances, profiles, apt, expenses, unread] = await Promise.all([
      db.from('pair_balances').select('debtor, creditor, amount_minor').eq('apartment_id', aptId),
      db.from('profiles').select('id, display_name'), // RLS: only people I share an apartment with
      db.from('apartments').select('name, currency').eq('id', aptId).single(),
      db
        .from('expenses')
        .select('id, description, amount_minor, kind, payer_id, created_at, expense_shares(count)')
        .eq('apartment_id', aptId)
        .order('created_at', { ascending: false })
        .limit(8),
      db.from('notifications').select('id').is('read_at', null).limit(1),
    ]);
    setData({
      pairs: (balances.data ?? []).map((b) => ({
        fromId: b.debtor,
        toId: b.creditor,
        amountMinor: Number(b.amount_minor),
      })),
      names: Object.fromEntries((profiles.data ?? []).map((p) => [p.id, p.display_name || '…'])),
      apartmentName: apt.data?.name ?? '',
      currency: apt.data?.currency ?? 'ILS',
      activity: (expenses.data ?? []).map((e: any) => ({
        ...e,
        amount_minor: Number(e.amount_minor),
        shares: e.expense_shares?.[0]?.count ?? 0,
      })),
      unread: (unread.data ?? []).length > 0,
    });
  }, [aptId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!data || !session) return <Loading />;

  const me = session.user.id;
  const money = (minor: number) => formatMoney(minor, data.currency, i18n.language);
  const name = (id: string) => (id === me ? t('home.you') : (data.names[id] ?? '…'));
  const status = personalStatus(me, data.pairs);
  const net = netPositions(data.pairs)[me] ?? 0;
  const mine = data.pairs.filter((p) => p.fromId === me || p.toId === me);
  const others = data.pairs.filter((p) => p.fromId !== me && p.toId !== me);
  const firstName = (data.names[me] ?? '').split(' ')[0];

  function markPaid(p: Transfer) {
    const amount = money(p.amountMinor);
    const to = name(p.toId);
    Alert.alert(t('home.markPaidConfirmTitle', { amount, name: to }), t('home.markPaidConfirmBody', { name: to }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('home.markPaid'),
        onPress: async () => {
          const { error } = await db.rpc('record_payment', {
            apt: aptId,
            to_id: p.toId,
            amount_minor: p.amountMinor,
          });
          if (error) Alert.alert(t('common.error'), t(serverErrorKey(error)));
          load();
        },
      },
    ]);
  }

  const heroLabel = net > 0 ? t('home.netPositive') : net < 0 ? t('home.netNegative') : t('home.allSettled');

  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.brand}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        {/* Top bar: the apartment name opens the switcher; the bell shows a dot when something is unread */}
        <View style={styles.topBar}>
          <Avatar id={me} name={data.names[me] ?? '?'} size={46} />
          <View style={{ flex: 1 }}>
            <AppText variant="caption" color={colors.textMuted}>
              {t('home.hello', { name: firstName })}
            </AppText>
            <Pressable
              onPress={() => setSwitching(true)}
              accessibilityRole="button"
              accessibilityLabel={`${data.apartmentName}. ${t('home.switchApartment')}`}
              style={styles.aptSwitch}
            >
              <AppText variant="heading" numberOfLines={1}>
                {data.apartmentName}
              </AppText>
              <Ionicons name="chevron-down" size={18} color={colors.text} />
            </Pressable>
          </View>
          <IconButton
            icon="notifications-outline"
            label={data.unread ? t('home.notificationsUnread') : t('home.notifications')}
            badge={data.unread}
            onPress={() => router.push('/notifications')}
          />
          <IconButton
            icon="accessibility-outline"
            label={t('accessibility.link')}
            color={colors.brand}
            onPress={() => router.push('/accessibility')}
          />
        </View>

        {/* Bottom line hero */}
        <View
          style={styles.hero}
          accessible
          accessibilityLabel={`${t('home.netTitle')}: ${heroLabel} ${money(Math.abs(net))}. ${t('home.owedToMeShort')} ${money(status.owedToMe)}. ${t('home.iOweShort')} ${money(status.iOwe)}`}
          accessibilityLiveRegion="polite"
        >
          <AppText variant="bodyStrong" color={colors.text} center>
            {t('home.netTitle')}
          </AppText>
          <AppText style={styles.heroAmount} color={colors.text} center>
            {net > 0 ? '+' : net < 0 ? '−' : ''}
            {money(Math.abs(net))}
          </AppText>
          <AppText variant="bodyStrong" color={colors.textMuted} center>
            {heroLabel}
          </AppText>
          <View style={styles.heroPills}>
            <View style={styles.heroPill}>
              <Ionicons name="arrow-down-circle" size={20} color={colors.positive} />
              <View>
                <AppText variant="caption" color={colors.textMuted}>
                  {t('home.owedToMeShort')}
                </AppText>
                <AppText variant="bodyStrong" color={colors.positive}>
                  {money(status.owedToMe)}
                </AppText>
              </View>
            </View>
            <View style={styles.heroPill}>
              <Ionicons name="arrow-up-circle" size={20} color={colors.negative} />
              <View>
                <AppText variant="caption" color={colors.textMuted}>
                  {t('home.iOweShort')}
                </AppText>
                <AppText variant="bodyStrong" color={colors.negative}>
                  {money(status.iOwe)}
                </AppText>
              </View>
            </View>
          </View>
        </View>

        {/* Quick actions */}
        <View style={styles.quick}>
          <QuickAction
            icon="cart-outline"
            label={t('home.qaShopping')}
            onPress={() => router.push({ pathname: '/(partner)/[aptId]/shopping', params: { aptId, add: '1' } })}
          />
          <QuickAction
            icon="receipt-outline"
            label={t('home.qaBill')}
            onPress={() => router.push({ pathname: '/(partner)/[aptId]/expense-new', params: { aptId } })}
          />
          <QuickAction
            icon="calendar-outline"
            label={t('home.qaEvent')}
            onPress={() => router.push({ pathname: '/(partner)/[aptId]/calendar', params: { aptId, new: '1' } })}
          />
        </View>

        {/* Per roommate */}
        <SectionHeader title={t('home.partnersTitle')} />
        {mine.length === 0 && (
          <Card tone="mint" style={styles.settled}>
            <Ionicons name="checkmark-circle" size={22} color={colors.positive} />
            <AppText variant="bodyStrong" color={colors.positive}>
              {t('home.allSettled')}
            </AppText>
          </Card>
        )}
        {mine.map((p) => {
          const iOwe = p.fromId === me;
          const other = iOwe ? p.toId : p.fromId;
          return (
            <Card key={p.fromId + p.toId} style={styles.partnerCard}>
              <View
                style={styles.partnerRow}
                accessible
                accessibilityLabel={`${iOwe ? t('home.youOwePerson', { name: name(other) }) : t('home.personOwesYou', { name: name(other) })} ${money(p.amountMinor)}`}
              >
                <Avatar id={other} name={name(other)} />
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyStrong">{name(other)}</AppText>
                  <AppText variant="caption" color={colors.textMuted}>
                    {iOwe
                      ? t('home.youOwePerson', { name: name(other) })
                      : t('home.personOwesYou', { name: name(other) })}
                  </AppText>
                </View>
                <View style={styles.amountCol}>
                  <Ionicons
                    name={iOwe ? 'arrow-up' : 'arrow-down'}
                    size={16}
                    color={iOwe ? colors.negative : colors.positive}
                  />
                  <AppText variant="heading" color={iOwe ? colors.negative : colors.positive}>
                    {money(p.amountMinor)}
                  </AppText>
                </View>
              </View>
              {iOwe && (
                <Button
                  label={t('home.markPaid')}
                  size="sm"
                  kind="secondary"
                  icon="checkmark-done-outline"
                  onPress={() => markPaid(p)}
                />
              )}
            </Card>
          );
        })}
        {others.length > 0 && (
          <View style={styles.others}>
            <AppText variant="label" color={colors.textMuted}>
              {t('home.otherPartners')}
            </AppText>
            {others.map((p) => (
              <AppText key={p.fromId + p.toId} variant="caption" color={colors.textMuted}>
                {t('home.owes', { from: name(p.fromId), to: name(p.toId), amount: money(p.amountMinor) })}
              </AppText>
            ))}
          </View>
        )}

        {/* Recent activity */}
        <SectionHeader
          title={t('home.activity')}
          action={{
            label: t('home.seeAll'),
            onPress: () => router.push({ pathname: '/(partner)/[aptId]/bills', params: { aptId } }),
          }}
        />
        <Card>
          {data.activity.length === 0 && (
            <AppText variant="body" color={colors.textMuted}>
              {t('home.activityEmpty')}
            </AppText>
          )}
          {data.activity.map((a, i) => (
            <View
              key={a.id}
              style={[styles.activity, i > 0 && styles.activityDivider]}
              accessible
              accessibilityLabel={`${a.description}, ${money(a.amount_minor)}, ${t('home.paidBy', { name: name(a.payer_id) })}`}
            >
              <View style={styles.activityIcon}>
                <Ionicons name={expenseIcon(a.description)} size={20} color={colors.brandDark} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <AppText variant="bodyStrong" numberOfLines={1}>
                  {a.description}
                </AppText>
                <View style={styles.tags}>
                  <AppText variant="caption" color={colors.textMuted}>
                    {t('home.paidBy', { name: name(a.payer_id) })}
                  </AppText>
                  {a.kind === 'bill' ? (
                    <Chip label={t('home.fixedBill')} tone="brand" icon="repeat" />
                  ) : (
                    <Chip label={t('home.sharedBy', { count: a.shares })} tone="neutral" icon="people-outline" />
                  )}
                </View>
              </View>
              <AppText variant="bodyStrong">{money(a.amount_minor)}</AppText>
            </View>
          ))}
        </Card>
      </ScrollView>
      <ApartmentSwitcher visible={switching} onClose={() => setSwitching(false)} currentId={aptId} />
    </SafeAreaView>
  );
}

function QuickAction({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.quickItem, pressed && { transform: [{ scale: 0.97 }] }]}
    >
      <View style={styles.quickIcon}>
        <Ionicons name={icon} size={24} color={colors.brandDark} />
      </View>
      <AppText variant="label" center>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.lg, gap: space.md, paddingBottom: 120 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  aptSwitch: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: MIN_TOUCH },
  // Weather-style hero: a big light number straight on the sky.
  hero: { alignItems: 'center', gap: 2, paddingTop: space.md, paddingBottom: space.sm },
  heroAmount: { fontFamily: fonts.light, fontSize: 72, lineHeight: 84, writingDirection: 'ltr' },
  heroPills: { flexDirection: 'row', gap: space.sm, marginTop: space.lg, alignSelf: 'stretch' },
  heroPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.tile,
    padding: space.md,
  },
  quick: { flexDirection: 'row', gap: space.sm },
  quickItem: {
    flex: 1,
    ...shadow,
    backgroundColor: colors.card,
    borderRadius: radius.tile,
    paddingVertical: space.md,
    alignItems: 'center',
    gap: space.sm,
    minHeight: MIN_TOUCH * 2,
  },
  quickIcon: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settled: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  partnerCard: { gap: space.md },
  partnerRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  amountCol: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  others: { gap: 4, paddingHorizontal: space.xs },
  activity: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  activityDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  activityIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tags: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
});
