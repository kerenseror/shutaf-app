import { RequestList } from '@/components/requests';
import { ScreenHeader } from '@/components/ScreenHeader';
import { db } from '@/lib/db';
import { colors } from '@/lib/theme';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// US-25, landlord side: one apartment's requests, open ones first.
export default function LandlordApartment() {
  const { aptId } = useLocalSearchParams<{ aptId: string }>();
  const { t } = useTranslation();
  const [name, setName] = useState('');

  useEffect(() => {
    // RLS apartments_select: the landlord of the apartment can read its row.
    db.from('apartments')
      .select('name')
      .eq('id', aptId)
      .maybeSingle()
      .then(({ data }) => setName(data?.name ?? ''));
  }, [aptId]);

  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <ScreenHeader title={name ? t('landlord.requestsTitle', { name }) : t('more.requests')} />
      <RequestList
        aptId={aptId}
        role="landlord"
        onOpen={(id) => router.push({ pathname: '/(landlord)/request/[id]', params: { id } })}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ page: { flex: 1, backgroundColor: colors.background } });
