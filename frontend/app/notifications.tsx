import { AppText } from '@/components/AppText';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Chip, EmptyState, ErrorBox, IconName, Loading } from '@/components/ui';
import {
  AptRole,
  describeNotification,
  formatMoney,
  NotificationRow,
  NotificationTarget,
  notificationTarget,
  parseDbTimestamp,
} from '@/domain';
import { db } from '@/lib/db';
import { useSession } from '@/lib/session';
import { colors, MIN_TOUCH, radius, shadow, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, I18nManager, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// In-app notifications: my rows of public.notifications, newest first (RLS notifications_own).
// Opening the screen marks them read (RLS notifications_mark_read: UPDATE of my own rows; read_at).
// Push delivery is the `notify` Edge Function's job and is not part of this screen.

interface Row extends NotificationRow {
  apartments: { name: string; currency: string } | null;
}

interface Data {
  rows: Row[];
  names: Record<string, string>;
  roles: Record<string, 'partner' | 'landlord'>;
  /** Unread when the screen loaded: still shown as "new" after they are marked read. */
  fresh: Set<number>;
}

const KIND_ICON: Record<string, IconName> = {
  expense_split_changed: 'people-outline',
  payment_marked: 'cash-outline',
  event_rejected: 'close-circle-outline',
  event_reminder: 'calendar-outline',
  request_created: 'construct-outline',
  request_message: 'chatbubble-ellipses-outline',
  request_updated: 'hammer-outline',
  bill_reminder: 'receipt-outline',
};

const PAGE = 100;

export default function Notifications() {
  const { t, i18n } = useTranslation();
  const { session } = useSession();
  const locale = i18n.language === 'en' ? 'en-US' : 'he-IL';
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    const me = session.user.id;
    const [list, profiles, memberships] = await Promise.all([
      db
        .from('notifications')
        .select('id, kind, payload, apartment_id, created_at, read_at, apartments(name, currency)')
        .eq('user_id', me)
        .order('created_at', { ascending: false })
        .limit(PAGE),
      db.from('profiles').select('id, display_name'), // RLS: people I share an apartment with
      db.from('memberships').select('apartment_id, role').eq('user_id', me).is('left_at', null),
    ]);
    if (list.error) {
      setFailed(true);
      return;
    }
    setFailed(false);
    const rows = (list.data ?? []) as unknown as Row[];
    const unread = rows.filter((r) => !r.read_at).map((r) => r.id);
    setData((prev) => ({
      rows,
      names: Object.fromEntries((profiles.data ?? []).map((p) => [p.id, p.display_name || '…'])),
      roles: Object.fromEntries((memberships.data ?? []).map((m) => [m.apartment_id, m.role])),
      fresh: new Set([...(prev?.fresh ?? []), ...unread]),
    }));
    if (unread.length > 0) {
      // Mark everything I've now seen as read. Failure is harmless: they stay unread.
      const { error } = await db
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('user_id', me)
        .in('id', unread);
      if (error) console.warn('Marking notifications read failed', error.message);
    }
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!session) return <Loading />;

  const me = session.user.id;
  const roleIn = (aptId: string): AptRole => data?.roles[aptId] ?? null;

  function textOf(row: Row): string {
    const currency = row.apartments?.currency ?? 'ILS';
    const d = describeNotification(row, {
      name: (id) => (id === me ? t('home.you') : (data?.names[id] ?? '…')),
      money: (minor) => formatMoney(minor, currency, i18n.language),
      status: (s) => t(`requests.status.${s}`, { defaultValue: s }),
    });
    return t(`notifications.kinds.${d.key}`, d.params);
  }

  function when(iso: string) {
    return (
      parseDbTimestamp(iso)?.toLocaleString(locale, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }) ?? ''
    );
  }

  function open(target: NotificationTarget) {
    switch (target.screen) {
      case 'partnerRequest':
        return router.push({
          pathname: '/(partner)/[aptId]/request',
          params: { aptId: target.aptId, id: target.requestId },
        });
      case 'landlordRequest':
        return router.push({ pathname: '/(landlord)/request/[id]', params: { id: target.requestId } });
      case 'home':
        return router.push({ pathname: '/(partner)/[aptId]', params: { aptId: target.aptId } });
      case 'bills':
        return router.push({ pathname: '/(partner)/[aptId]/bills', params: { aptId: target.aptId } });
      case 'calendar':
        return router.push({ pathname: '/(partner)/[aptId]/calendar', params: { aptId: target.aptId } });
    }
  }

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <ScreenHeader title={t('notifications.title')} />
      {failed && (
        <View style={styles.error}>
          <ErrorBox message={t('notifications.loadFailed')} />
          <Button label={t('common.retry')} kind="secondary" size="sm" icon="refresh" onPress={load} />
        </View>
      )}
      {!data && !failed ? (
        <Loading />
      ) : (
        <FlatList
          data={data?.rows ?? []}
          keyExtractor={(r) => String(r.id)}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.brand} onRefresh={refresh} />}
          ListEmptyComponent={
            data ? (
              <EmptyState icon="notifications-outline" title={t('notifications.emptyTitle')} body={t('notifications.emptyBody')} />
            ) : null
          }
          renderItem={({ item }) => {
            const text = textOf(item);
            const isNew = !!data?.fresh.has(item.id);
            const target = notificationTarget(item, roleIn);
            const apartment = item.apartments?.name ?? '';
            const label = t(isNew ? 'a11y.notificationUnread' : 'a11y.notificationRow', {
              text,
              apartment,
              date: when(item.created_at),
            });
            return (
              <Pressable
                onPress={target ? () => open(target) : undefined}
                disabled={!target}
                accessibilityRole={target ? 'button' : 'text'}
                accessibilityLabel={label}
                style={({ pressed }) => [styles.card, isNew && styles.cardNew, pressed && { opacity: 0.85 }]}
              >
                <View style={styles.icon}>
                  <Ionicons name={KIND_ICON[item.kind] ?? 'notifications-outline'} size={20} color={colors.brandDark} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant={isNew ? 'bodyStrong' : 'body'}>{text}</AppText>
                  <AppText variant="caption" color={colors.textMuted}>
                    {apartment ? `${apartment} · ` : ''}
                    {when(item.created_at)}
                  </AppText>
                  {isNew && <Chip label={t('notifications.new')} tone="brand" />}
                </View>
                {target && (
                  <Ionicons
                    name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
                    size={18}
                    color={colors.textFaint}
                  />
                )}
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  error: { paddingHorizontal: space.lg, gap: space.sm },
  list: { padding: space.lg, gap: space.md, paddingBottom: space.xxl },
  card: {
    ...shadow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.card,
    borderRadius: radius.tile,
    padding: space.md,
    minHeight: MIN_TOUCH,
  },
  cardNew: { borderWidth: 1.5, borderColor: colors.brand },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
