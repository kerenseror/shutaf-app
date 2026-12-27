import { EmptyState, Page } from '@/components/ui';
import { useTranslation } from 'react-i18next';

// Week 4: US-24 – US-27
export default function Requests() {
  const { t } = useTranslation();
  return (
    <Page edges={[]}>
      <EmptyState icon="construct-outline" title={t('empty.requestsTitle')} body={t('placeholder.requests')} />
    </Page>
  );
}
