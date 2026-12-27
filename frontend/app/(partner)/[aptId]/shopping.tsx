import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { Button, Card, EmptyState, ErrorBox, IconButton, Input, Loading, SectionHeader, Segmented } from '@/components/ui';
import {
  buildCompleteShoppingArgs,
  findOpenDuplicate,
  FinishProblem,
  formatMoney,
  MAX_ITEM_NAME,
  normalizeItemName,
  parseAmount,
  parseDbTimestamp,
  ShoppingSplit,
  validateFinish,
  serverErrorKey,
} from '@/domain';
import { COMMON_PRODUCTS, productEmoji, suggestProducts } from '@/domain/icons';
import { db } from '@/lib/db';
import { useSession } from '@/lib/session';
import { colors, MIN_TOUCH, radius, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

// Shared shopping list (spec §5, US-15 – US-16).
// - add / delete items: direct writes to public.shopping_items (RLS shopping_insert / shopping_delete:
//   active partners add their own open items and delete only their own open items; no client updates)
// - finish shopping: public.complete_shopping marks the ticked items bought and records one expense
// Ticking an item ("in my cart") is local to this phone: the schema has only open / bought.

interface Item {
  id: string;
  name: string;
  added_by: string;
  created_at: string;
}

interface BoughtItem {
  id: string;
  name: string;
  bought_at: string | null;
}

interface Data {
  open: Item[];
  bought: BoughtItem[];
  names: Record<string, string>;
  currency: string;
}

export default function Shopping() {
  const { aptId, add } = useLocalSearchParams<{ aptId: string; add?: string }>();
  const { session } = useSession();
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'en' ? 'en-US' : 'he-IL';
  const inputRef = useRef<TextInput>(null);

  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [newName, setNewName] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [inCart, setInCart] = useState<string[]>([]);
  const [finishing, setFinishing] = useState(false);

  const load = useCallback(async () => {
    const [open, bought, profiles, apt] = await Promise.all([
      db
        .from('shopping_items')
        .select('id, name, added_by, created_at')
        .eq('apartment_id', aptId)
        .eq('status', 'open')
        .order('created_at', { ascending: true }),
      db
        .from('shopping_items')
        .select('id, name, bought_at')
        .eq('apartment_id', aptId)
        .eq('status', 'bought')
        .order('bought_at', { ascending: false })
        .limit(10),
      db.from('profiles').select('id, display_name'), // RLS: only people I share an apartment with
      db.from('apartments').select('currency').eq('id', aptId).single(),
    ]);
    if (open.error || apt.error) {
      setFailed(true);
      return;
    }
    const openItems = (open.data ?? []) as Item[];
    setFailed(false);
    setData({
      open: openItems,
      bought: (bought.data ?? []) as BoughtItem[],
      names: Object.fromEntries((profiles.data ?? []).map((p) => [p.id, p.display_name || '…'])),
      currency: apt.data?.currency ?? 'ILS',
    });
    // Forget ticks on items someone else bought or deleted meanwhile.
    setInCart((cur) => cur.filter((id) => openItems.some((i) => i.id === id)));
  }, [aptId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Opened from the + sheet or the home quick action: focus the add field.
  useEffect(() => {
    if (add === '1') {
      const timer = setTimeout(() => inputRef.current?.focus(), 350);
      router.setParams({ add: undefined });
      return () => clearTimeout(timer);
    }
  }, [add]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  if (failed && !data) {
    return (
      <View style={styles.center}>
        <ErrorBox message={t('shopping.loadFailed')} />
        <Button label={t('common.retry')} kind="secondary" icon="refresh" onPress={load} />
      </View>
    );
  }
  if (!data || !session) return <Loading />;

  const me = session.user.id;
  const name = (id: string) => (id === me ? t('home.you') : (data.names[id] ?? '…'));
  const day = (iso: string | null) =>
    (iso && parseDbTimestamp(iso)?.toLocaleDateString(locale, { day: 'numeric', month: 'short' })) || '';
  const cartItems = data.open.filter((i) => inCart.includes(i.id));
  const suggestions = suggestProducts(
    data.open.map((i) => i.name),
    data.bought.map((b) => b.name),
    COMMON_PRODUCTS[i18n.language === 'en' ? 'en' : 'he'],
  );

  async function addItem(typed: string = newName) {
    if (!data || adding) return;
    const itemName = normalizeItemName(typed);
    if (!itemName) {
      setAddError(t('shopping.errors.name'));
      return;
    }
    if (findOpenDuplicate(itemName, data.open)) {
      setAddError(t('shopping.errors.duplicate', { name: itemName }));
      return;
    }
    setAdding(true);
    setAddError(null);
    // added_by defaults to auth.uid() and status to 'open' in the table.
    const { error } = await db.from('shopping_items').insert({ apartment_id: aptId, name: itemName });
    setAdding(false);
    if (error) {
      setAddError(t(serverErrorKey(error)));
      return;
    }
    if (typed === newName) {
      setNewName('');
      inputRef.current?.focus(); // keep typing the next item
    }
    load();
  }

  async function deleteItem(item: Item) {
    setDeletingId(item.id);
    const { error } = await db.from('shopping_items').delete().eq('id', item.id).eq('status', 'open');
    setDeletingId(null);
    if (error) setAddError(t(serverErrorKey(error)));
    load();
  }

  function toggle(id: string) {
    setInCart((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  }

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={styles.page}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.brand} onRefresh={refresh} />}
      >
        {failed && (
          <View style={{ gap: space.sm }}>
            <ErrorBox message={t('shopping.loadFailed')} />
            <Button label={t('common.retry')} kind="secondary" size="sm" icon="refresh" onPress={load} />
          </View>
        )}

        {/* US-15: add an item */}
        <View style={styles.addRow}>
          <View style={{ flex: 1 }}>
            <Input
              inputRef={inputRef}
              value={newName}
              onChangeText={(v) => {
                setNewName(v);
                setAddError(null);
              }}
              placeholder={t('shopping.addPlaceholder')}
              label={t('shopping.addLabel')}
              maxLength={MAX_ITEM_NAME}
              icon="cart-outline"
              returnKeyType="done"
              submitBehavior="submit"
              onSubmitEditing={() => addItem()}
            />
          </View>
          <Button label={t('shopping.add')} icon="add" busy={adding} onPress={() => addItem()} />
        </View>
        {!!addError && <ErrorBox message={addError} />}

        {/* "Maybe you also need": what you bought before, then common products (design-glass) */}
        {suggestions.length > 0 && (
          <View style={{ gap: space.sm }}>
            <View style={styles.suggestHead}>
              <Ionicons name="sparkles-outline" size={16} color={colors.text} />
              <AppText variant="label">{t('shopping.suggestTitle')}</AppText>
              <AppText variant="caption" color={colors.textMuted}>
                {t('shopping.suggestHint')}
              </AppText>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
              {suggestions.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => addItem(s)}
                  disabled={adding}
                  accessibilityRole="button"
                  accessibilityLabel={t('shopping.suggestAdd', { name: s })}
                  style={({ pressed }) => [styles.suggestion, pressed && { opacity: 0.8, transform: [{ scale: 0.97 }] }]}
                >
                  <View style={styles.suggestPlus} importantForAccessibility="no-hide-descendants">
                    <Ionicons name="add" size={14} color={colors.onBrand} />
                  </View>
                  <AppText style={styles.suggestEmoji} importantForAccessibility="no">
                    {productEmoji(s)}
                  </AppText>
                  <AppText variant="caption" center numberOfLines={2}>
                    {s}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        <SectionHeader title={t('shopping.toBuy', { count: data.open.length })} />
        {data.open.length === 0 ? (
          <EmptyState icon="cart-outline" title={t('shopping.emptyTitle')} body={t('shopping.emptyBody')} />
        ) : (
          <>
            <AppText variant="caption" color={colors.textMuted}>
              {t('shopping.tickHint')}
            </AppText>
            <Card>
              {data.open.map((item, i) => {
                const checked = inCart.includes(item.id);
                const addedBy = t('shopping.addedBy', { name: name(item.added_by) });
                return (
                  <View key={item.id} style={[styles.itemRow, i > 0 && styles.divider]}>
                    <Pressable
                      onPress={() => toggle(item.id)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked }}
                      accessibilityLabel={`${item.name}, ${addedBy}`}
                      accessibilityHint={t('shopping.tickA11yHint')}
                      style={({ pressed }) => [styles.itemMain, pressed && { opacity: 0.7 }]}
                    >
                      <Ionicons
                        name={checked ? 'checkbox' : 'square-outline'}
                        size={26}
                        color={checked ? colors.brand : colors.inputBorder}
                      />
                      <View style={[styles.pic, checked && { opacity: 0.55 }]} importantForAccessibility="no-hide-descendants">
                        <AppText style={styles.picEmoji}>{productEmoji(item.name)}</AppText>
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <AppText
                          variant="bodyStrong"
                          color={checked ? colors.textMuted : colors.text}
                          style={checked && styles.struck}
                        >
                          {item.name}
                        </AppText>
                        <View style={styles.meta}>
                          <Avatar id={item.added_by} name={data.names[item.added_by] ?? '?'} size={20} />
                          <AppText variant="caption" color={colors.textMuted}>
                            {addedBy}
                          </AppText>
                        </View>
                      </View>
                      {checked && <AppText variant="caption" color={colors.brand}>{t('shopping.inCart')}</AppText>}
                    </Pressable>
                    {item.added_by === me && (
                      <IconButton
                        icon={deletingId === item.id ? 'hourglass-outline' : 'trash-outline'}
                        label={t('shopping.delete', { name: item.name })}
                        color={colors.negative}
                        onPress={() => deletingId === null && deleteItem(item)}
                      />
                    )}
                  </View>
                );
              })}
            </Card>
          </>
        )}

        {data.bought.length > 0 && (
          <>
            <SectionHeader title={t('shopping.recentlyBought')} />
            <Card>
              {data.bought.map((b, i) => (
                <View
                  key={b.id}
                  style={[styles.boughtRow, i > 0 && styles.divider]}
                  accessible
                  accessibilityLabel={`${b.name}, ${t('shopping.boughtOn', { date: day(b.bought_at) })}`}
                >
                  <Ionicons name="checkmark-circle" size={20} color={colors.positive} />
                  <AppText importantForAccessibility="no">{productEmoji(b.name)}</AppText>
                  <AppText variant="body" style={{ flex: 1 }}>
                    {b.name}
                  </AppText>
                  <AppText variant="caption" color={colors.textMuted}>
                    {t('shopping.boughtOn', { date: day(b.bought_at) })}
                  </AppText>
                </View>
              ))}
            </Card>
          </>
        )}
      </ScrollView>

      {/* US-16: finish shopping with what is in the cart */}
      {cartItems.length > 0 && (
        <View style={styles.footer}>
          <Button
            label={t('shopping.finish', { count: cartItems.length })}
            icon="bag-check-outline"
            onPress={() => setFinishing(true)}
          />
        </View>
      )}

      <FinishModal
        visible={finishing}
        aptId={aptId}
        items={cartItems}
        openItems={data.open}
        currency={data.currency}
        onClose={() => setFinishing(false)}
        onChanged={load}
        onDone={() => {
          setFinishing(false);
          setInCart([]);
          load();
        }}
      />
    </KeyboardAvoidingView>
  );
}

/** US-16: enter the total paid; complete_shopping records it as one expense. */
function FinishModal({
  visible,
  aptId,
  items,
  openItems,
  currency,
  onClose,
  onChanged,
  onDone,
}: {
  visible: boolean;
  aptId: string;
  items: Item[];
  openItems: Item[];
  currency: string;
  onClose: () => void;
  /** Someone else changed the list meanwhile: reload it. */
  onChanged: () => void;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [totalText, setTotalText] = useState('');
  const [split, setSplit] = useState<ShoppingSplit>('opt_in');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const amount = parseAmount(totalText);
  const draft = { itemIds: items.map((i) => i.id), totalText, split };

  async function save() {
    const problem: FinishProblem | null = validateFinish(
      draft,
      openItems.map((i) => i.id),
    );
    if (problem) {
      setError(t(`shopping.errors.${problem}`));
      return;
    }
    setBusy(true);
    setError(null);
    const { error: rpcError } = await db.rpc(
      'complete_shopping',
      buildCompleteShoppingArgs(aptId, draft, openItems, t('shopping.expensePrefix')),
    );
    setBusy(false);
    if (rpcError) {
      const key = serverErrorKey(rpcError);
      setError(t(key));
      if (key === 'shopping.errors.stale') onChanged();
      return;
    }
    onDone();
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      onShow={() => {
        setTotalText('');
        setSplit('opt_in');
        setError(null);
      }}
    >
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.dialog} accessibilityViewIsModal>
          <AppText variant="heading">{t('shopping.finishTitle')}</AppText>
          <AppText variant="caption" color={colors.textMuted}>
            {t('shopping.finishItems', { count: items.length, names: items.map((i) => i.name).join(', ') })}
          </AppText>
          <Input
            value={totalText}
            onChangeText={(v) => {
              setTotalText(v);
              setError(null);
            }}
            placeholder={t('expenses.amountPlaceholder')}
            label={t('shopping.total', { currency })}
            keyboardType="decimal-pad"
            inputMode="decimal"
            icon="cash-outline"
            autoFocus
          />
          <AppText variant="label">{t('expenses.splitTitle')}</AppText>
          <Segmented
            value={split}
            onChange={setSplit}
            options={[
              { value: 'all', label: t('shopping.splitAll') },
              { value: 'opt_in', label: t('expenses.splitOptIn') },
            ]}
          />
          <AppText variant="caption" color={colors.textMuted}>
            {split === 'all' ? t('shopping.splitAllHint') : t('expenses.optInHint')}
          </AppText>
          {!!error && <ErrorBox message={error} />}
          <Button
            label={
              amount === null
                ? t('shopping.finishSubmit')
                : t('shopping.finishSubmitAmount', { amount: formatMoney(amount, currency, i18n.language) })
            }
            busy={busy}
            onPress={save}
            icon="checkmark"
          />
          <Button label={t('common.cancel')} kind="ghost" onPress={onClose} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.lg, gap: space.md, paddingBottom: 140 },
  center: { flex: 1, backgroundColor: colors.background, padding: space.xl, gap: space.md, justifyContent: 'center' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xs },
  itemMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: MIN_TOUCH + 8 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  struck: { textDecorationLine: 'line-through' },
  boughtRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: MIN_TOUCH, paddingVertical: space.xs },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  pic: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  picEmoji: { fontSize: 22, lineHeight: 28 },
  suggestHead: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  shelf: { gap: space.sm, paddingVertical: 2 },
  suggestion: {
    width: 84,
    minHeight: 96,
    borderRadius: radius.tile,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    padding: space.sm,
  },
  suggestPlus: {
    position: 'absolute',
    top: 6,
    start: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestEmoji: { fontSize: 30, lineHeight: 38 },
  footer: {
    padding: space.lg,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  backdrop: { flex: 1, backgroundColor: colors.backdrop, justifyContent: 'center', padding: space.xl },
  dialog: { backgroundColor: colors.sheet, borderRadius: radius.sheet, padding: space.xl, gap: space.md },
});
