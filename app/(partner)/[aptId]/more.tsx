import { AppText } from '@/components/AppText';
import { Button, Card, ListRow, Page } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors, fonts, radius, space } from '@/lib/theme';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share, StyleSheet, View } from 'react-native';

// "More" tab: invite code (US-2 / US-4), fixed bills, landlord requests,
// the AI assistant, the accessibility statement and sign out.
export default function More() {
  const { aptId } = useLocalSearchParams<{ aptId: string }>();
  const { t } = useTranslation();
  const [codes, setCodes] = useState<{ invite: string; landlord: string } | null>(null);

  useFocusEffect(
    useCallback(() => {
      supabase
        .from('apartments')
        .select('invite_code, landlord_invite_code')
        .eq('id', aptId)
        .single()
        .then(({ data }) => data && setCodes({ invite: data.invite_code, landlord: data.landlord_invite_code }));
    }, [aptId]),
  );

  const go = (screen: 'bills' | 'requests' | 'assistant') =>
    router.push({ pathname: `/(partner)/[aptId]/${screen}`, params: { aptId } });

  return (
    <Page edges={[]}>
      <Card tone="mint">
        <AppText variant="heading">{t('more.inviteTitle')}</AppText>
        <AppText variant="body" color={colors.textMuted}>
          {t('more.inviteBody')}
        </AppText>
        <View style={styles.codeBox} accessible accessibilityLabel={codes?.invite.split('').join(' ')}>
          <AppText style={styles.code} color={colors.brandDark} center>
            {codes?.invite ?? '······'}
          </AppText>
        </View>
        <Button
          label={t('more.shareCode')}
          icon="share-social-outline"
          disabled={!codes}
          onPress={() => codes && Share.share({ message: t('more.shareMessage', { code: codes.invite }) })}
        />
        {codes && (
          <AppText variant="caption" color={colors.textMuted} center>
            {t('more.landlordCode', { code: codes.landlord })}
          </AppText>
        )}
      </Card>

      <Card>
        <ListRow
          icon="receipt-outline"
          title={t('more.bills')}
          subtitle={t('more.billsSub')}
          onPress={() => go('bills')}
        />
        <ListRow
          icon="construct-outline"
          title={t('more.requests')}
          subtitle={t('more.requestsSub')}
          onPress={() => go('requests')}
        />
        <ListRow
          icon="sparkles-outline"
          title={t('more.assistant')}
          subtitle={t('more.assistantSub')}
          onPress={() => go('assistant')}
        />
      </Card>

      <Card>
        <ListRow
          icon="accessibility-outline"
          title={t('more.accessibility')}
          onPress={() => router.push('/accessibility')}
        />
        <ListRow
          icon="log-out-outline"
          title={t('more.signOut')}
          tone="negative"
          onPress={async () => {
            await supabase.auth.signOut();
            router.replace('/');
          }}
        />
      </Card>
    </Page>
  );
}

const styles = StyleSheet.create({
  codeBox: {
    backgroundColor: colors.card,
    borderRadius: radius.tile,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.brand,
    paddingVertical: space.md,
    marginVertical: space.sm,
  },
  code: { fontFamily: fonts.bold, fontSize: 32, letterSpacing: 8 },
});
