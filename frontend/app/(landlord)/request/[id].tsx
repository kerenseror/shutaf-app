import { RequestDetail } from '@/components/requests';
import { ScreenHeader } from '@/components/ScreenHeader';
import { colors } from '@/lib/theme';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// US-26 / US-27, landlord side: set the status and visit time (update_request), reply in the thread.
export default function LandlordRequest() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  return (
    <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
      <ScreenHeader title={t('requests.detailTitle')} />
      <RequestDetail requestId={id} role="landlord" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ page: { flex: 1, backgroundColor: colors.background } });
