import { AppText } from '@/components/AppText';
import { Button, Chip, ErrorBox } from '@/components/ui';
import { ActiveMembership, sortForSwitcher } from '@/domain';
import { db } from '@/lib/db';
import { applyLanguage, Language } from '@/lib/i18n';
import { setLastApartment } from '@/lib/lastApartment';
import { useSession } from '@/lib/session';
import { colors, MIN_TOUCH, radius, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, I18nManager, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface Row extends ActiveMembership {
  language: Language;
}

/**
 * Bottom sheet listing all my active memberships (partner and landlord). Choosing one
 * remembers it on this device (app/index.tsx opens it next time) and goes there.
 * `currentId` marks the apartment on screen (the partner area), if any.
 */
export function ApartmentSwitcher({
  visible,
  onClose,
  currentId,
}: {
  visible: boolean;
  onClose: () => void;
  currentId?: string;
}) {
  const { t, i18n } = useTranslation();
  const { session } = useSession();
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [going, setGoing] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session) return;
    setFailed(false);
    // RLS memberships_select (own rows) + apartments_select (a member) for the embedded name.
    const { data, error } = await db
      .from('memberships')
      .select('apartment_id, role, joined_at, apartments(name, language)')
      .eq('user_id', session.user.id)
      .is('left_at', null)
      .order('joined_at', { ascending: false });
    if (error) {
      setFailed(true);
      return;
    }
    const list: Row[] = (data ?? []).map((m) => {
      const apt = m.apartments as unknown as { name: string; language: Language } | null;
      return {
        apartmentId: m.apartment_id as string,
        role: m.role as Row['role'],
        joinedAt: m.joined_at as string,
        name: apt?.name ?? '',
        language: apt?.language ?? 'he',
      };
    });
    setRows(sortForSwitcher(list, i18n.language));
  }, [session, i18n.language]);

  async function choose(row: Row) {
    if (going) return;
    if (row.role === 'partner' && row.apartmentId === currentId) {
      onClose();
      return;
    }
    setGoing(row.apartmentId);
    await setLastApartment(row.apartmentId);
    if (row.role === 'partner') {
      // May reload the app when the text direction flips; app/index.tsx then opens the remembered apartment.
      await applyLanguage(row.language);
      onClose();
      router.replace({ pathname: '/(partner)/[aptId]', params: { aptId: row.apartmentId } });
    } else {
      onClose();
      router.replace('/(landlord)');
    }
    setGoing(null);
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onShow={() => {
        setRows(null);
        load();
      }}
    >
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('common.close')} accessibilityRole="button" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]} accessibilityViewIsModal>
        <View style={styles.grabber} />
        <AppText variant="heading">{t('switcher.title')}</AppText>
        {failed && (
          <>
            <ErrorBox message={t('switcher.loadFailed')} />
            <Button label={t('common.retry')} kind="secondary" size="sm" icon="refresh" onPress={load} />
          </>
        )}
        {!rows && !failed && <ActivityIndicator color={colors.brand} style={{ padding: space.lg }} />}
        <ScrollView style={{ maxHeight: 360 }}>
          {rows?.map((row) => {
            const current = row.role === 'partner' && row.apartmentId === currentId;
            const roleLabel = row.role === 'partner' ? t('switcher.rolePartner') : t('switcher.roleLandlord');
            return (
              <Pressable
                key={row.apartmentId}
                onPress={() => choose(row)}
                accessibilityRole="button"
                accessibilityLabel={`${row.name}, ${roleLabel}${current ? `, ${t('switcher.current')}` : ''}`}
                accessibilityHint={current ? undefined : t('switcher.open')}
                accessibilityState={{ selected: current, busy: going === row.apartmentId }}
                style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.background }]}
              >
                <View style={styles.optionIcon}>
                  <Ionicons
                    name={row.role === 'partner' ? 'home-outline' : 'business-outline'}
                    size={22}
                    color={colors.brandDark}
                  />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="bodyStrong" numberOfLines={1}>
                    {row.name}
                  </AppText>
                  <View style={styles.tags}>
                    <Chip label={roleLabel} tone={row.role === 'partner' ? 'brand' : 'neutral'} />
                    {current && <Chip label={t('switcher.current')} tone="positive" icon="checkmark" />}
                  </View>
                </View>
                {going === row.apartmentId ? (
                  <ActivityIndicator color={colors.brand} />
                ) : (
                  !current && (
                    <Ionicons
                      name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
                      size={18}
                      color={colors.textFaint}
                    />
                  )
                )}
              </Pressable>
            );
          })}
        </ScrollView>
        <Pressable
          onPress={() => {
            onClose();
            router.push('/(auth)/apartment');
          }}
          accessibilityRole="button"
          accessibilityLabel={t('switcher.joinOrCreate')}
          style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.background }]}
        >
          <View style={styles.optionIcon}>
            <Ionicons name="add" size={22} color={colors.brandDark} />
          </View>
          <AppText variant="bodyStrong" color={colors.brand} style={{ flex: 1 }}>
            {t('switcher.joinOrCreate')}
          </AppText>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.backdrop },
  sheet: {
    backgroundColor: colors.sheet,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: space.xl,
    gap: space.sm,
  },
  grabber: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    marginBottom: space.sm,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: MIN_TOUCH + 16,
    borderRadius: 16,
    paddingHorizontal: space.sm,
  },
  optionIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
