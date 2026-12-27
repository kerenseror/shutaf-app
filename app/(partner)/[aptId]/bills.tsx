import { EmptyState, Page } from '@/components/ui';
import { useTranslation } from 'react-i18next';

// Week 2: US-9 – US-10 (fixed bills)
export default function Bills() {
  const { t } = useTranslation();
  return (
    <Page edges={[]}>
      <EmptyState icon="receipt-outline" title={t('empty.billsTitle')} body={t('more.billsSub')} />
    </Page>
  );
}
