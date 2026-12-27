import { EmptyState, Page } from '@/components/ui';
import { useTranslation } from 'react-i18next';

// Week 5: US-28 – US-30 (calls the ai-chat Edge Function)
export default function Assistant() {
  const { t } = useTranslation();
  return (
    <Page edges={[]}>
      <EmptyState icon="sparkles-outline" title={t('empty.assistantTitle')} body={t('placeholder.assistant')} />
    </Page>
  );
}
