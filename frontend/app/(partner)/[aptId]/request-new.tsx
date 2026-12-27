import { AppText } from '@/components/AppText';
import { CATEGORY_ICON } from '@/components/requests';
import { Button, ErrorBox, Input, Segmented } from '@/components/ui';
import {
  buildRequestInsert,
  MAX_REQUEST_DESCRIPTION,
  REQUEST_CATEGORIES,
  RequestCategory,
  RequestProblem,
  RequestUrgency,
  validateRequestDraft,
  serverErrorKey,
} from '@/domain';
import { db } from '@/lib/db';
import { colors, MIN_TOUCH, radius, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

// US-24: open a request to the landlord. A direct insert into public.maintenance_requests
// (RLS requests_insert: an active partner, opened_by = auth.uid(), status 'new'; both are column defaults).
// The trigger on_request_created notifies the landlord.
// TODO (US-24): attach photos / a video (public.request_media + the "request-media" bucket).
export default function NewRequest() {
  const { aptId } = useLocalSearchParams<{ aptId: string }>();
  const { t } = useTranslation();
  const [category, setCategory] = useState<RequestCategory | null>(null);
  const [urgency, setUrgency] = useState<RequestUrgency>('normal');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // A fresh form every time the screen opens (tab screens stay mounted).
  useFocusEffect(
    useCallback(() => {
      setCategory(null);
      setUrgency('normal');
      setDescription('');
      setError(null);
    }, []),
  );

  async function submit() {
    if (busy) return;
    const draft = { category, urgency, description };
    const problem: RequestProblem | null = validateRequestDraft(draft);
    if (problem) {
      setError(t(`requests.errors.${problem}`));
      return;
    }
    setBusy(true);
    setError(null);
    const { error: insertError } = await db.from('maintenance_requests').insert(buildRequestInsert(aptId, draft));
    setBusy(false);
    if (insertError) {
      setError(t(serverErrorKey(insertError)));
      return;
    }
    router.back(); // the requests list reloads on focus
  }

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppText variant="label">{t('requests.categoryLabel')}</AppText>
        <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={t('requests.categoryLabel')}>
          {REQUEST_CATEGORIES.map((c) => {
            const on = category === c;
            return (
              <Pressable
                key={c}
                onPress={() => {
                  setCategory(c);
                  setError(null);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={t(`requests.category.${c}`)}
                style={[styles.pill, on && styles.pillOn]}
              >
                <Ionicons name={CATEGORY_ICON[c]} size={18} color={on ? colors.onBrand : colors.brandDark} />
                <AppText variant="label" color={on ? colors.onBrand : colors.text}>
                  {t(`requests.category.${c}`)}
                </AppText>
                {on && <Ionicons name="checkmark" size={16} color={colors.onBrand} />}
              </Pressable>
            );
          })}
        </View>

        <AppText variant="label">{t('requests.urgencyLabel')}</AppText>
        <Segmented
          value={urgency}
          onChange={setUrgency}
          options={[
            { value: 'low', label: t('requests.urgency.low') },
            { value: 'normal', label: t('requests.urgency.normal') },
            { value: 'urgent', label: t('requests.urgency.urgent') },
          ]}
        />

        <AppText variant="label">{t('requests.description')}</AppText>
        <Input
          value={description}
          onChangeText={(v) => {
            setDescription(v);
            setError(null);
          }}
          placeholder={t('requests.descriptionPlaceholder')}
          label={t('requests.description')}
          maxLength={MAX_REQUEST_DESCRIPTION}
          multiline
          style={styles.multiline}
        />
        <AppText variant="caption" color={colors.textMuted}>
          {t('requests.descriptionHint')}
        </AppText>

        <View style={styles.hint}>
          <Ionicons name="information-circle-outline" size={18} color={colors.brandDark} />
          <AppText variant="caption" color={colors.text} style={{ flex: 1 }}>
            {t('requests.sendNote')}
          </AppText>
        </View>

        {!!error && <ErrorBox message={error} />}

        <Button label={t('requests.submit')} onPress={submit} busy={busy} icon="send" />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.lg, gap: space.md, paddingBottom: 120 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: MIN_TOUCH,
    paddingHorizontal: space.md,
    borderRadius: radius.chip,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
  },
  pillOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  multiline: { minHeight: 120, textAlignVertical: 'top' },
  hint: { flexDirection: 'row', gap: space.sm, backgroundColor: colors.brandSoft, borderRadius: 14, padding: space.md },
});
