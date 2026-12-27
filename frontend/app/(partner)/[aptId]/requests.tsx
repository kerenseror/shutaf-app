import { RequestList } from '@/components/requests';
import { Button } from '@/components/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

// US-24 – US-27, partner side: the apartment's requests to the landlord.
// Any partner opens a request without the others' approval (request-new.tsx);
// tapping one opens its status and message thread (request.tsx).
export default function Requests() {
  const { aptId } = useLocalSearchParams<{ aptId: string }>();
  const { t } = useTranslation();
  return (
    <RequestList
      aptId={aptId}
      role="partner"
      onOpen={(id) => router.push({ pathname: '/(partner)/[aptId]/request', params: { aptId, id } })}
      header={
        <Button
          label={t('requests.newRequest')}
          icon="add"
          onPress={() => router.push({ pathname: '/(partner)/[aptId]/request-new', params: { aptId } })}
        />
      }
    />
  );
}
