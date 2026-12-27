import { ApartmentSwitcher } from '@/components/ApartmentSwitcher';
import { AppText } from '@/components/AppText';
import { DeleteAccount } from '@/components/DeleteAccount';
import { Button, Chip, EmptyState, ErrorBox, IconButton, LinkButton, Loading } from '@/components/ui';
import { signOut } from '@/lib/auth';
import { useSession } from '@/lib/session';
import { db } from '@/lib/db';
import { colors, MIN_TOUCH, radius, shadow, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, I18nManager, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface Row {
  id: string;
  name: string;
  open: number;
}

// US-25: the landlord's apartments with the number of open requests.
// Tapping one opens its requests (apt/[aptId]) → a request (request/[id]) with status, visit time and thread.
// TODO (US-26): the landlord's list of tradespeople (public.landlord_contacts) and sharing one in a request.
export default function LandlordHome() {
  const { t } = useTranslation();
  const { session } = useSession();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [unread, setUnread] = useState(false);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [switching, setSwitching] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    const [memberships, open, notes] = await Promise.all([
      db
        .from('memberships')
        .select('apartment_id, apartments(name)')
        .eq('user_id', session.user.id)
        .eq('role', 'landlord'),
      // RLS requests_select: only requests of apartments I'm the landlord (or a partner) of.
      db.from('maintenance_requests').select('apartment_id').neq('status', 'handled'),
      db.from('notifications').select('id').is('read_at', null).limit(1),
    ]);
    if (memberships.error || open.error) {
      setFailed(true);
      return;
    }
    setFailed(false);
    setUnread((notes.data ?? []).length > 0);
    setRows(
      (memberships.data ?? []).map((m) => ({
        id: m.apartment_id,
        name: (m.apartments as unknown as { name: string } | null)?.name ?? '',
        open: (open.data ?? []).filter((r) => r.apartment_id === m.apartment_id).length,
      })),
    );
  }, [session]);

  // Reload when coming back from a request (its status may have changed).
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (failed && !rows) {
    return (
      <SafeAreaView style={[styles.page, styles.center]}>
        <ErrorBox message={t('common.loadFailed')} />
        <Button label={t('common.retry')} kind="secondary" icon="refresh" onPress={load} />
      </SafeAreaView>
    );
  }
  if (!rows) return <Loading />;
  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <AppText variant="title">{t('landlord.title')}</AppText>
          <AppText variant="caption" color={colors.textMuted}>
            {t('landlord.subtitle', { count: rows.length })}
          </AppText>
        </View>
        <IconButton icon="swap-horizontal-outline" label={t('home.switchApartment')} onPress={() => setSwitching(true)} />
        <IconButton
          icon="notifications-outline"
          label={unread ? t('home.notificationsUnread') : t('home.notifications')}
          badge={unread}
          onPress={() => router.push('/notifications')}
        />
        <IconButton
          icon="accessibility-outline"
          label={t('accessibility.link')}
          color={colors.brand}
          onPress={() => router.push('/accessibility')}
        />
      </View>
      {failed && (
        <View style={styles.error}>
          <ErrorBox message={t('common.loadFailed')} />
        </View>
      )}
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.list}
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
        ListFooterComponent={
          <View style={styles.footer}>
            <LinkButton label={t('privacy.link')} onPress={() => router.push('/privacy')} />
            <LinkButton
              label={t('account.signOut')}
              onPress={async () => {
                await signOut();
                router.replace('/');
              }}
            />
            <DeleteAccount variant="link" />
          </View>
        }
        ListEmptyComponent={
          <EmptyState icon="business-outline" title={t('landlord.title')} body={t('landlord.empty')} />
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/(landlord)/apt/[aptId]', params: { aptId: item.id } })}
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={t('a11y.landlordRow', { name: item.name, count: item.open })}
            accessibilityHint={t('landlord.openApartmentHint')}
          >
            <View style={styles.icon}>
              <Ionicons name="business-outline" size={22} color={colors.text} />
            </View>
            <AppText variant="bodyStrong" style={{ flex: 1 }}>
              {item.name}
            </AppText>
            {item.open > 0 ? (
              <Chip label={t('landlord.openRequests', { count: item.open })} tone="warning" icon="construct-outline" />
            ) : (
              <Chip label={t('landlord.noOpen')} tone="positive" icon="checkmark-circle" />
            )}
            <Ionicons name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.textFaint} />
          </Pressable>
        )}
      />
      <ApartmentSwitcher visible={switching} onClose={() => setSwitching(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  footer: { marginTop: space.xl, alignItems: 'center' },
  page: { flex: 1, backgroundColor: colors.background },
  center: { padding: space.xl, gap: space.md, justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.lg },
  error: { paddingHorizontal: space.lg, paddingBottom: space.md },
  list: { paddingHorizontal: space.lg, gap: space.md, paddingBottom: space.xxl },
  card: {
    ...shadow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.card,
    borderRadius: radius.card,
    padding: space.lg,
    minHeight: MIN_TOUCH,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
