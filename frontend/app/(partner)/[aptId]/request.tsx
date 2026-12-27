import { RequestDetail } from '@/components/requests';
import { Loading } from '@/components/ui';
import { useLocalSearchParams } from 'expo-router';

// US-26 / US-27, partner side: a request's status, visit time and message thread.
export default function PartnerRequest() {
  const { id } = useLocalSearchParams<{ aptId: string; id: string }>();
  if (!id) return <Loading />;
  return <RequestDetail requestId={id} role="partner" />;
}
