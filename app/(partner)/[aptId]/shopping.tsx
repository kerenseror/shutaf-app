import { EmptyState, Page } from '@/components/ui';
import { useTranslation } from 'react-i18next';

// Week 3: US-15 – US-18
export default function Shopping() {
  const { t } = useTranslation();
  return (
    <Page edges={[]}>
      <EmptyState icon="cart-outline" title={t('empty.shoppingTitle')} body={t('placeholder.shopping')} />
    </Page>
  );
}
