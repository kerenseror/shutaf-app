import { AppText } from '@/components/AppText';
import { Button, Card, Chip, EmptyState, ErrorBox, IconName, Input, Loading, SectionHeader } from '@/components/ui';
import { formatMoney, monthStart, myShare, parseAmount, parseDbTimestamp, serverErrorKey } from '@/domain';
import { expenseIcon } from '@/domain/icons';
import { db } from '@/lib/db';
import { useSession } from '@/lib/session';
import { colors, radius, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, KeyboardAvoidingView, Modal, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

// Expenses and fixed bills (spec §4, US-9 – US-12). Reads go through RLS;
// writes only through add_bill_amount / set_expense_participation (and add_expense
// on the expense-new screen).

interface ExpenseRow {
  id: string;
  description: string;
  amount_minor: number;
  kind: 'bill' | 'purchase' | 'spontaneous';
  share_mode: 'all' | 'selected' | 'opt_in';
  payer_id: string;
  created_at: string;
  shares: { user_id: string; share_minor: number }[];
}

interface Bill {
  id: string;
  name: string;
  responsible_id: string;
  /** This month's amount, if it was entered already. */
  thisMonth: number | null;
}

interface Data {
  expenses: ExpenseRow[];
  bills: Bill[];
  names: Record<string, string>;
  currency: string;
}

const KIND_ICON: Record<ExpenseRow['kind'], IconName> = {
  bill: 'receipt-outline',
  purchase: 'cart-outline',
  spontaneous: 'fast-food-outline',
};

export default function Bills() {
  const { aptId } = useLocalSearchParams<{ aptId: string }>();
  const { session } = useSession();
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'en' ? 'en-US' : 'he-IL';

  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [entering, setEntering] = useState<Bill | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const month = monthStart(new Date());
    const [expenses, bills, monthBills, profiles, apt] = await Promise.all([
      db
        .from('expenses')
        .select('id, description, amount_minor, kind, share_mode, payer_id, created_at, expense_shares(user_id, share_minor)')
        .eq('apartment_id', aptId)
        .order('created_at', { ascending: false })
        .limit(100),
      db.from('fixed_bills').select('id, name, responsible_id').eq('apartment_id', aptId).eq('active', true).order('name'),
      db
        .from('expenses')
        .select('fixed_bill_id, amount_minor')
        .eq('apartment_id', aptId)
        .eq('bill_month', month)
        .not('fixed_bill_id', 'is', null),
      db.from('profiles').select('id, display_name'), // RLS: only people I share an apartment with
      db.from('apartments').select('currency').eq('id', aptId).single(),
    ]);
    if (expenses.error || bills.error || apt.error) {
      setFailed(true);
      return;
    }
    const entered = new Map<string, number>();
    for (const e of monthBills.data ?? []) {
      entered.set(e.fixed_bill_id, (entered.get(e.fixed_bill_id) ?? 0) + Number(e.amount_minor));
    }
    setFailed(false);
    setData({
      expenses: (expenses.data ?? []).map((e: any) => ({
        ...e,
        amount_minor: Number(e.amount_minor),
        shares: (e.expense_shares ?? []).map((s: any) => ({ user_id: s.user_id, share_minor: Number(s.share_minor) })),
      })),
      bills: (bills.data ?? []).map((b) => ({ ...b, thisMonth: entered.get(b.id) ?? null })),
      names: Object.fromEntries((profiles.data ?? []).map((p) => [p.id, p.display_name || '…'])),
      currency: apt.data?.currency ?? 'ILS',
    });
  }, [aptId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const addExpense = () => router.push({ pathname: '/(partner)/[aptId]/expense-new', params: { aptId } });

  if (failed && !data) {
    return (
      <View style={styles.center}>
        <ErrorBox message={t('expenses.loadFailed')} />
        <Button label={t('common.retry')} kind="secondary" icon="refresh" onPress={load} />
      </View>
    );
  }
  if (!data || !session) return <Loading />;

  const me = session.user.id;
  const money = (minor: number) => formatMoney(minor, data.currency, i18n.language);
  const name = (id: string) => (id === me ? t('home.you') : (data.names[id] ?? '…'));
  const day = (iso: string) =>
    parseDbTimestamp(iso)?.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) ?? '';

  async function setParticipation(exp: string, joining: boolean) {
    setBusyId(exp);
    const { error } = await db.rpc('set_expense_participation', { exp, joining });
    setBusyId(null);
    if (error) Alert.alert(t('common.error'), t(serverErrorKey(error)));
    load();
  }

  return (
    <>
      <ScrollView
        style={styles.page}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.brand}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        {failed && <ErrorBox message={t('expenses.loadFailed')} />}
        <Button label={t('expenses.add')} icon="add" onPress={addExpense} />

        {data.bills.length > 0 && (
          <>
            <SectionHeader title={t('expenses.billsSection')} />
            <Card>
              {data.bills.map((b, i) => {
                const mineToEnter = b.responsible_id === me && b.thisMonth === null;
                return (
                  <View key={b.id} style={[styles.billRow, i > 0 && styles.divider]}>
                    <View
                      style={styles.rowMain}
                      accessible
                      accessibilityLabel={`${b.name}, ${t('expenses.responsible', { name: name(b.responsible_id) })}, ${
                        b.thisMonth === null
                          ? t('expenses.billMissing')
                          : t('expenses.billEntered', { amount: money(b.thisMonth) })
                      }`}
                    >
                      <View style={styles.icon}>
                        <Ionicons name={expenseIcon(b.name)} size={20} color={colors.brandDark} />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <AppText variant="bodyStrong">{b.name}</AppText>
                        <AppText variant="caption" color={colors.textMuted}>
                          {t('expenses.responsible', { name: name(b.responsible_id) })}
                        </AppText>
                        {b.thisMonth === null ? (
                          <Chip label={t('expenses.billMissing')} tone="warning" icon="time-outline" />
                        ) : (
                          <Chip
                            label={t('expenses.billEntered', { amount: money(b.thisMonth) })}
                            tone="positive"
                            icon="checkmark-circle-outline"
                          />
                        )}
                      </View>
                    </View>
                    {mineToEnter && (
                      <Button
                        label={t('expenses.enterAmount')}
                        size="sm"
                        kind="secondary"
                        icon="create-outline"
                        onPress={() => setEntering(b)}
                      />
                    )}
                  </View>
                );
              })}
            </Card>
          </>
        )}

        <SectionHeader title={t('expenses.allExpenses')} />
        {data.expenses.length === 0 ? (
          <EmptyState
            icon="receipt-outline"
            title={t('expenses.emptyTitle')}
            body={t('expenses.emptyBody')}
            action={{ label: t('expenses.add'), onPress: addExpense }}
          />
        ) : (
          <Card>
            {data.expenses.map((e, i) => {
              const share = myShare(e.shares, me);
              const openToJoin = e.share_mode === 'opt_in';
              const shareText =
                share === null ? t('expenses.notIn') : t('expenses.myShare', { amount: money(share) });
              return (
                <View key={e.id} style={[styles.expenseRow, i > 0 && styles.divider]}>
                  <View
                    style={styles.rowMain}
                    accessible
                    accessibilityLabel={[
                      e.description,
                      money(e.amount_minor),
                      t('home.paidBy', { name: name(e.payer_id) }),
                      day(e.created_at),
                      shareText,
                      openToJoin ? t('expenses.openToJoin') : '',
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  >
                    <View style={styles.icon}>
                      <Ionicons name={expenseIcon(e.description)} size={20} color={colors.brandDark} />
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={styles.titleRow}>
                        <Ionicons name={KIND_ICON[e.kind]} size={16} color={colors.textMuted} />
                        <AppText variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>
                          {e.description}
                        </AppText>
                      </View>
                      <AppText variant="caption" color={colors.textMuted}>
                        {t('home.paidBy', { name: name(e.payer_id) })} · {day(e.created_at)}
                      </AppText>
                      <View style={styles.tags}>
                        <Chip
                          label={shareText}
                          tone={share === null ? 'neutral' : 'brand'}
                          icon={share === null ? 'remove-circle-outline' : 'person-outline'}
                        />
                        {e.kind === 'bill' && <Chip label={t('home.fixedBill')} tone="brand" icon="repeat" />}
                        {openToJoin && <Chip label={t('expenses.openToJoin')} tone="warning" icon="enter-outline" />}
                      </View>
                    </View>
                    <AppText variant="bodyStrong">{money(e.amount_minor)}</AppText>
                  </View>
                  {openToJoin && share === null && (
                    <Button
                      label={t('expenses.join')}
                      size="sm"
                      kind="secondary"
                      icon="person-add-outline"
                      busy={busyId === e.id}
                      onPress={() => setParticipation(e.id, true)}
                    />
                  )}
                  {openToJoin && share !== null && e.payer_id !== me && (
                    <Button
                      label={t('expenses.leave')}
                      size="sm"
                      kind="ghost"
                      icon="exit-outline"
                      busy={busyId === e.id}
                      onPress={() => setParticipation(e.id, false)}
                    />
                  )}
                </View>
              );
            })}
          </Card>
        )}
      </ScrollView>
      <BillAmountModal
        bill={entering}
        currency={data.currency}
        onClose={() => setEntering(null)}
        onSaved={() => {
          setEntering(null);
          load();
        }}
      />
    </>
  );
}

/** US-9: the responsible partner enters this month's amount (add_bill_amount). */
function BillAmountModal({
  bill,
  currency,
  onClose,
  onSaved,
}: {
  bill: Bill | null;
  currency: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!bill) return;
    const amount = parseAmount(text);
    if (amount === null) {
      setError(t('expenses.errors.amount'));
      return;
    }
    setBusy(true);
    setError(null);
    const { error: rpcError } = await db.rpc('add_bill_amount', {
      bill: bill.id,
      amount_minor: amount,
      month: monthStart(new Date()),
    });
    setBusy(false);
    if (rpcError) {
      setError(t(serverErrorKey(rpcError)));
      return;
    }
    onSaved();
  }

  return (
    <Modal
      visible={!!bill}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      onShow={() => {
        setText('');
        setError(null);
      }}
    >
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.dialog} accessibilityViewIsModal>
          <AppText variant="heading">{t('expenses.enterAmountTitle', { name: bill?.name ?? '' })}</AppText>
          <AppText variant="caption" color={colors.textMuted}>
            {t('expenses.enterAmountHint')}
          </AppText>
          <Input
            value={text}
            onChangeText={(v) => {
              setText(v);
              setError(null);
            }}
            placeholder={t('expenses.amountPlaceholder')}
            label={t('expenses.amount', { currency })}
            keyboardType="decimal-pad"
            inputMode="decimal"
            icon="cash-outline"
            autoFocus
          />
          {!!error && <ErrorBox message={error} />}
          <Button label={t('expenses.save')} busy={busy} onPress={save} icon="checkmark" />
          <Button label={t('common.cancel')} kind="ghost" onPress={onClose} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.lg, gap: space.md, paddingBottom: 120 },
  center: { flex: 1, backgroundColor: colors.background, padding: space.xl, gap: space.md, justifyContent: 'center' },
  billRow: { gap: space.sm, paddingVertical: space.sm },
  expenseRow: { gap: space.sm, paddingVertical: space.sm },
  rowMain: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tags: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  backdrop: { flex: 1, backgroundColor: colors.backdrop, justifyContent: 'center', padding: space.xl },
  dialog: { backgroundColor: colors.sheet, borderRadius: radius.sheet, padding: space.xl, gap: space.md },
});
