import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { Button, Card, ErrorBox, Input, Loading, Segmented } from '@/components/ui';
import {
  buildAddExpenseArgs,
  ExpenseDraft,
  ExpenseProblem,
  formatMoney,
  MAX_DESCRIPTION,
  parseAmount,
  splitEvenly,
  SplitChoice,
  validateExpense,
  serverErrorKey,
} from '@/domain';
import { EXPENSE_CATEGORIES, expenseIcon } from '@/domain/icons';
import { db } from '@/lib/db';
import { useSession } from '@/lib/session';
import { colors, MIN_TOUCH, radius, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

// US-9 / US-11: add a shared expense (a food order, a plumber…). Written only
// through public.add_expense (security definer); the server re-checks every rule.

interface FormData {
  partners: string[];
  names: Record<string, string>;
  currency: string;
  categories: { id: string; name: string }[];
}

export default function NewExpense() {
  const { aptId } = useLocalSearchParams<{ aptId: string }>();
  const { session } = useSession();
  const { t, i18n } = useTranslation();
  const me = session?.user.id ?? '';

  const [data, setData] = useState<FormData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [amountText, setAmountText] = useState('');
  const [payerId, setPayerId] = useState(me);
  const [split, setSplit] = useState<SplitChoice>('split');
  const [participants, setParticipants] = useState<string[]>([]);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    const [members, profiles, apt, categories] = await Promise.all([
      db.from('memberships').select('user_id').eq('apartment_id', aptId).eq('role', 'partner').is('left_at', null),
      db.from('profiles').select('id, display_name'), // RLS: only people I share an apartment with
      db.from('apartments').select('currency').eq('id', aptId).single(),
      db.from('shared_categories').select('id, name').eq('apartment_id', aptId).order('name'),
    ]);
    const failed = members.error ?? apt.error;
    if (failed) {
      setLoadError(failed.message);
      return;
    }
    const partners = (members.data ?? []).map((m) => m.user_id as string).sort();
    setData({
      partners,
      names: Object.fromEntries((profiles.data ?? []).map((p) => [p.id, p.display_name || '…'])),
      currency: apt.data?.currency ?? 'ILS',
      categories: categories.data ?? [],
    });
    // A fresh form every time the screen opens (tab screens stay mounted).
    setDescription('');
    setAmountText('');
    setPayerId(me);
    setSplit('split');
    setParticipants(partners);
    setCategoryId(null);
    setError(null);
  }, [aptId, me]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (loadError) {
    return (
      <View style={styles.center}>
        <ErrorBox message={t('expenses.loadFailed')} />
        <Button label={t('common.retry')} kind="secondary" icon="refresh" onPress={load} />
      </View>
    );
  }
  if (!data || !session) return <Loading />;

  const name = (id: string) => (id === me ? t('home.you') : (data.names[id] ?? '…'));
  const money = (minor: number) => formatMoney(minor, data.currency, i18n.language);
  const draft: ExpenseDraft = { description, amountText, payerId, split, participantIds: participants, categoryId };
  const amount = parseAmount(amountText);
  const everyoneForced = !!categoryId;
  const showParticipants = split === 'split' && !everyoneForced;
  const counted = everyoneForced ? data.partners.length : participants.length;

  function toggle(id: string) {
    setError(null);
    setParticipants((cur) => (cur.includes(id) ? cur.filter((p) => p !== id) : [...cur, id].sort()));
  }

  async function submit() {
    if (!data) return;
    const problem: ExpenseProblem | null = validateExpense(draft, data.partners);
    if (problem) {
      setError(t(`expenses.errors.${problem}`));
      return;
    }
    setBusy(true);
    setError(null);
    const { error: rpcError } = await db.rpc('add_expense', buildAddExpenseArgs(aptId, draft, data.partners));
    setBusy(false);
    if (rpcError) {
      setError(t(serverErrorKey(rpcError)));
      return;
    }
    router.back(); // the previous screen reloads on focus
  }

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Quick types with pictures (design-glass): tapping one fills the description */}
        <AppText variant="label">{t('expenses.quickTitle')}</AppText>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickRow}
          accessibilityRole="radiogroup"
          accessibilityLabel={t('expenses.quickTitle')}
        >
          {EXPENSE_CATEGORIES.map((c) => {
            const text = t(`expenses.quick.${c.key}.text`);
            const on = description.trim() === text;
            const canFill = !description.trim() || EXPENSE_CATEGORIES.some((o) => description.trim() === t(`expenses.quick.${o.key}.text`));
            return (
              <Pressable
                key={c.key}
                onPress={() => {
                  if (canFill || on) setDescription(on ? '' : text);
                  setError(null);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={t(`expenses.quick.${c.key}.label`)}
                accessibilityHint={t('expenses.quickHint')}
                style={styles.quick}
              >
                <View style={[styles.quickIcon, on && styles.quickIconOn]}>
                  <Ionicons name={c.icon} size={22} color={on ? colors.onBrand : colors.text} />
                </View>
                <AppText variant="caption" center>
                  {t(`expenses.quick.${c.key}.label`)}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        <AppText variant="label">{t('expenses.description')}</AppText>
        <Input
          value={description}
          onChangeText={(v) => {
            setDescription(v);
            setError(null);
          }}
          placeholder={t('expenses.descriptionPlaceholder')}
          label={t('expenses.description')}
          maxLength={MAX_DESCRIPTION}
          icon={description.trim() ? expenseIcon(description) : 'create-outline'}
        />

        <AppText variant="label">{t('expenses.amount', { currency: data.currency })}</AppText>
        <Input
          value={amountText}
          onChangeText={(v) => {
            setAmountText(v);
            setError(null);
          }}
          placeholder={t('expenses.amountPlaceholder')}
          label={t('expenses.amount', { currency: data.currency })}
          keyboardType="decimal-pad"
          inputMode="decimal"
          icon="cash-outline"
        />

        <AppText variant="label">{t('expenses.paidBy')}</AppText>
        <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={t('expenses.paidBy')}>
          {data.partners.map((id) => {
            const on = payerId === id;
            return (
              <Pressable
                key={id}
                onPress={() => setPayerId(id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={name(id)}
                style={[styles.pill, on && styles.pillOn]}
              >
                <Avatar id={id} name={data.names[id] ?? '?'} size={28} />
                <AppText variant="label" color={on ? colors.onBrand : colors.text}>
                  {name(id)}
                </AppText>
                {on && <Ionicons name="checkmark" size={16} color={colors.onBrand} />}
              </Pressable>
            );
          })}
        </View>

        {data.categories.length > 0 && (
          <>
            <AppText variant="label">{t('expenses.category')}</AppText>
            <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={t('expenses.category')}>
              {[{ id: null as string | null, name: t('expenses.noCategory') }, ...data.categories].map((c) => {
                const on = categoryId === c.id;
                return (
                  <Pressable
                    key={c.id ?? 'none'}
                    onPress={() => setCategoryId(c.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={c.name}
                    style={[styles.pill, on && styles.pillOn]}
                  >
                    <AppText variant="label" color={on ? colors.onBrand : colors.text}>
                      {c.name}
                    </AppText>
                    {on && <Ionicons name="checkmark" size={16} color={colors.onBrand} />}
                  </Pressable>
                );
              })}
            </View>
            {everyoneForced && (
              <AppText variant="caption" color={colors.textMuted}>
                {t('expenses.categoryHint')}
              </AppText>
            )}
          </>
        )}

        {!everyoneForced && (
          <>
            <AppText variant="label">{t('expenses.splitTitle')}</AppText>
            <Segmented
              value={split}
              onChange={(v) => {
                setSplit(v);
                setError(null);
              }}
              options={[
                { value: 'split', label: t('expenses.splitChosen') },
                { value: 'opt_in', label: t('expenses.splitOptIn') },
              ]}
            />
          </>
        )}

        {showParticipants && (
          <Card>
            <AppText variant="label">{t('expenses.participants')}</AppText>
            {data.partners.map((id, i) => {
              const on = participants.includes(id);
              return (
                <Pressable
                  key={id}
                  onPress={() => toggle(id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={name(id)}
                  style={[styles.personRow, i > 0 && styles.divider]}
                >
                  <Avatar id={id} name={data.names[id] ?? '?'} size={36} />
                  <AppText variant="bodyStrong" style={{ flex: 1 }}>
                    {name(id)}
                  </AppText>
                  <Ionicons
                    name={on ? 'checkbox' : 'square-outline'}
                    size={26}
                    color={on ? colors.brand : colors.inputBorder}
                  />
                </Pressable>
              );
            })}
          </Card>
        )}

        {split === 'opt_in' && !everyoneForced && (
          <View style={styles.hint}>
            <Ionicons name="information-circle-outline" size={18} color={colors.brandDark} />
            <AppText variant="caption" color={colors.text} style={{ flex: 1 }}>
              {t('expenses.optInHint')}
            </AppText>
          </View>
        )}

        {amount !== null && counted > 0 && (split === 'split' || everyoneForced) && (
          <AppText variant="bodyStrong" color={colors.brandDark} accessibilityLiveRegion="polite">
            {t('expenses.perPerson', { amount: money(splitEvenly(amount, counted)[0]) })}
          </AppText>
        )}

        <AppText variant="caption" color={colors.textMuted}>
          {t('expenses.dateNote')}
        </AppText>

        {!!error && <ErrorBox message={error} />}

        <Button label={t('expenses.submit')} onPress={submit} busy={busy} icon="checkmark" />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.lg, gap: space.md, paddingBottom: 120 },
  center: { flex: 1, backgroundColor: colors.background, padding: space.xl, gap: space.md, justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  quickRow: { gap: space.xs, paddingVertical: 2 },
  quick: { width: 68, alignItems: 'center', gap: 6, minHeight: MIN_TOUCH },
  quickIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickIconOn: { backgroundColor: colors.brand, borderColor: colors.brand },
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
  personRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  hint: { flexDirection: 'row', gap: space.sm, backgroundColor: colors.brandSoft, borderRadius: 14, padding: space.md },
});
