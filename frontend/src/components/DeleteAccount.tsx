import { AppText } from '@/components/AppText';
import { Button, ErrorBox, LinkButton, ListRow } from '@/components/ui';
import { signOut } from '@/lib/auth';
import { db } from '@/lib/db';
import { colors, radius, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, StyleSheet, View } from 'react-native';

/**
 * "Delete account" (App Store guideline 5.1.1(v)): a row (More tab) or a link
 * (landlord home, the create/join apartment screen) that opens a confirmation.
 * Confirming calls delete_my_account() (neon/migrations/20261227000000_delete_account.sql),
 * then signs out and goes back to the start.
 */
export function DeleteAccount({ variant = 'row' }: { variant?: 'row' | 'link' }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    const { error: rpcError } = await db.rpc('delete_my_account');
    if (rpcError) {
      setBusy(false);
      setError(t('account.deleteFailed'));
      return;
    }
    await signOut();
    setBusy(false);
    setOpen(false);
    router.replace('/');
  }

  return (
    <>
      {variant === 'row' ? (
        <ListRow icon="trash-outline" title={t('account.delete')} tone="negative" onPress={() => setOpen(true)} />
      ) : (
        <LinkButton label={t('account.delete')} onPress={() => setOpen(true)} />
      )}
      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => !busy && setOpen(false)}
        onShow={() => setError(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.dialog} accessibilityViewIsModal>
            <View style={styles.icon}>
              <Ionicons name="trash-outline" size={28} color={colors.negative} />
            </View>
            <AppText variant="heading" center>
              {t('account.deleteTitle')}
            </AppText>
            <AppText variant="body" color={colors.textMuted}>
              {t('account.deleteBody')}
            </AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {t('account.deleteShared')}
            </AppText>
            {error && <ErrorBox message={error} />}
            <Button
              label={t('account.deleteConfirm')}
              kind="danger"
              icon="trash-outline"
              busy={busy}
              onPress={confirm}
              hint={t('account.deleteHint')}
            />
            <Button label={t('common.cancel')} kind="secondary" disabled={busy} onPress={() => setOpen(false)} />
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.backdrop, justifyContent: 'center', padding: space.xl },
  dialog: { backgroundColor: colors.sheet, borderRadius: radius.sheet, padding: space.xl, gap: space.md },
  icon: {
    alignSelf: 'center',
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.negativeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
