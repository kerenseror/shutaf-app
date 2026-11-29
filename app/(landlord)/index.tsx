import { AppText } from '@/components/AppText';
import { Chip, EmptyState, IconButton, Loading } from '@/components/ui';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { colors, radius, shadow, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface Row {
  id: string;
  name: string;
  open: number;
}

// US-25: the landlord's apartments with the number of open requests.
// TODO (week 4): open an apartment → its requests → request thread with status, visit time and contacts.
export default function LandlordHome() {
  const { t } = useTranslation();
  const { session } = useSession();
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    if (!session) return;
    (async () => {
      const { data } = await supabase
        .from('memberships')
        .select('apartment_id, apartments(name)')
        .eq('user_id', session.user.id)
        .eq('role', 'landlord');
      const { data: open } = await supabase
        .from('maintenance_requests')
        .select('apartment_id')
        .neq('status', 'handled');
      setRows(
        (data ?? []).map((m) => ({
          id: m.apartment_id,
          name: (m.apartments as unknown as { name: string } | null)?.name ?? '',
          open: (open ?? []).filter((r) => r.apartment_id === m.apartment_id).length,
        })),
      );
    })();
  }, [session]);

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
        <IconButton
          icon="accessibility-outline"
          label={t('accessibility.link')}
          color={colors.brand}
          onPress={() => router.push('/accessibility')}
        />
      </View>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <EmptyState icon="business-outline" title={t('landlord.title')} body={t('landlord.empty')} />
        }
        renderItem={({ item }) => (
          <View
            style={styles.card}
            accessible
            accessibilityLabel={t('a11y.landlordRow', { name: item.name, count: item.open })}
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
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', padding: space.lg },
  list: { paddingHorizontal: space.lg, gap: space.md, paddingBottom: space.xxl },
  card: {
    ...shadow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.card,
    borderRadius: radius.card,
    padding: space.lg,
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
