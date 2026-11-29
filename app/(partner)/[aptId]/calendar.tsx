import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { DateTimeField } from '@/components/DateTimeField';
import { Button, Chip, EmptyState, IconName, Input, Loading } from '@/components/ui';
import {
  approvalProgress,
  buildPeriod,
  CalendarEvent,
  canCancel,
  EventType,
  myAction,
  parseRange,
  Period,
  validateRequest,
} from '@/domain';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { colors, fonts, MIN_TOUCH, radius, shadow, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import type { PostgrestError } from '@supabase/supabase-js';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// US-19 – US-23: book events in the apartment. All rules are enforced by the
// RPCs in the init migration (request_event, respond_event, cancel_event).

interface Row extends CalendarEvent {
  type: EventType;
  title: string | null;
  period: Period;
  all_day: boolean;
  decision_deadline: string;
}

const EVENT_TYPES: EventType[] = ['guests', 'party', 'shabbat_big'];
const TYPE_ICON: Record<EventType, IconName> = {
  guests: 'people-outline',
  party: 'musical-notes-outline',
  shabbat_big: 'sparkles-outline',
};

export default function Calendar() {
  const { aptId, new: openNew } = useLocalSearchParams<{ aptId: string; new?: string }>();
  const { session } = useSession();
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'en' ? 'en-US' : 'he-IL';

  const [rows, setRows] = useState<Row[] | null>(null);
  const [partners, setPartners] = useState<string[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [creating, setCreating] = useState(false);
  const [rejecting, setRejecting] = useState<string | null>(null);

  // Opened from the + sheet or the home quick action.
  useEffect(() => {
    if (openNew === '1') {
      setCreating(true);
      router.setParams({ new: undefined });
    }
  }, [openNew]);

  const friendlyError = (error: PostgrestError) =>
    error.code === '23P01' ? t('calendar.errors.overlap') : error.message;

  const load = useCallback(async () => {
    const [events, members, profiles] = await Promise.all([
      supabase
        .from('events')
        .select(
          'id, type, title, period, all_day, status, decision_deadline, requester_id, event_responses(user_id, response)',
        )
        .eq('apartment_id', aptId)
        .in('status', ['pending', 'approved']),
      supabase
        .from('memberships')
        .select('user_id')
        .eq('apartment_id', aptId)
        .eq('role', 'partner')
        .is('left_at', null),
      supabase.from('profiles').select('id, display_name'),
    ]);
    if (events.error) return Alert.alert(t('common.error'), events.error.message);

    const now = new Date();
    setRows(
      (events.data ?? [])
        .map((e: any) => ({ ...e, period: parseRange(e.period), responses: e.event_responses ?? [] }) as Row)
        .filter((e) => e.period.end > now)
        .sort((a, b) => a.period.start.getTime() - b.period.start.getTime()),
    );
    setPartners((members.data ?? []).map((m) => m.user_id));
    setNames(Object.fromEntries((profiles.data ?? []).map((p) => [p.id, p.display_name || '…'])));
  }, [aptId, t]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function rpc(name: string, args: Record<string, unknown>) {
    const { error } = await supabase.rpc(name, args);
    if (error) {
      Alert.alert(t('common.error'), friendlyError(error));
      return false;
    }
    await load();
    return true;
  }

  function confirmCancel(id: string) {
    Alert.alert(t('calendar.cancelEvent'), t('calendar.cancelConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('calendar.cancelEvent'), style: 'destructive', onPress: () => rpc('cancel_event', { ev: id }) },
    ]);
  }

  if (!rows || !session) return <Loading />;
  const me = session.user.id;

  const dayText = (d: Date) => d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const timeText = (d: Date) => d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false });
  const whenText = (e: Row) =>
    e.all_day ? t('calendar.allDay') : `${timeText(e.period.start)}–${timeText(e.period.end)}`;
  const personName = (id: string) => (id === me ? t('home.you') : (names[id] ?? ''));

  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <View style={styles.header}>
        <AppText variant="title">{t('tabs.calendar')}</AppText>
        <Button label={t('calendar.newShort')} size="sm" icon="add" onPress={() => setCreating(true)} />
      </View>

      <FlatList
        data={rows}
        keyExtractor={(e) => e.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <EmptyState
            icon="calendar-outline"
            title={t('calendar.upcoming')}
            body={t('calendar.empty')}
            action={{ label: t('calendar.newEvent'), onPress: () => setCreating(true) }}
          />
        }
        renderItem={({ item: e }) => {
          const action = myAction(e, me, partners);
          const progress = approvalProgress(e, partners);
          const statusText = e.status === 'approved' ? t('calendar.approved') : t('calendar.pending', progress);
          const deadline = new Date(e.decision_deadline);
          return (
            <View style={styles.card}>
              {/* One spoken summary for the event details; the action buttons stay separate. */}
              <View
                style={styles.cardBody}
                accessible
                accessibilityLabel={[
                  t('a11y.eventSummary', {
                    type: t(`calendar.types.${e.type}`),
                    when: `${dayText(e.period.start)}, ${whenText(e)}`,
                    status: statusText,
                  }),
                  e.title,
                  t('calendar.requestedBy', { name: personName(e.requester_id) }),
                  e.status === 'pending'
                    ? t('calendar.autoApprove', { when: `${dayText(deadline)} ${timeText(deadline)}` })
                    : null,
                ]
                  .filter(Boolean)
                  .join('. ')}
              >
                <View style={styles.dateBlock}>
                  <AppText variant="caption" color={colors.brandDark} center>
                    {e.period.start.toLocaleDateString(locale, { weekday: 'short' })}
                  </AppText>
                  <AppText style={styles.dateNum} color={colors.brandDark} center>
                    {e.period.start.getDate()}
                  </AppText>
                  <AppText variant="caption" color={colors.brandDark} center>
                    {e.period.start.toLocaleDateString(locale, { month: 'short' })}
                  </AppText>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.titleRow}>
                    <Ionicons name={TYPE_ICON[e.type]} size={18} color={colors.text} />
                    <AppText variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
                      {e.title || t(`calendar.types.${e.type}`)}
                    </AppText>
                  </View>
                  <View style={styles.metaRow}>
                    <Ionicons name="time-outline" size={14} color={colors.textMuted} />
                    <AppText variant="caption" color={colors.textMuted}>
                      {whenText(e)}
                    </AppText>
                  </View>
                  <View style={styles.metaRow}>
                    <Avatar id={e.requester_id} name={personName(e.requester_id) || '?'} size={20} />
                    <AppText variant="caption" color={colors.textMuted}>
                      {t('calendar.requestedBy', { name: personName(e.requester_id) })}
                    </AppText>
                  </View>
                  <Chip
                    label={statusText}
                    tone={e.status === 'approved' ? 'positive' : 'warning'}
                    icon={e.status === 'approved' ? 'checkmark-circle' : 'hourglass-outline'}
                  />
                  {e.status === 'pending' && (
                    <AppText variant="caption" color={colors.textFaint}>
                      {t('calendar.autoApprove', { when: `${dayText(deadline)} ${timeText(deadline)}` })}
                    </AppText>
                  )}
                </View>
              </View>

              {action === 'respond' && (
                <View style={styles.actions}>
                  <View style={styles.flex}>
                    <Button
                      label={t('calendar.approve')}
                      size="sm"
                      icon="checkmark"
                      onPress={() => rpc('respond_event', { ev: e.id, response: 'approve' })}
                    />
                  </View>
                  <View style={styles.flex}>
                    <Button
                      label={t('calendar.reject')}
                      size="sm"
                      kind="secondary"
                      icon="close"
                      onPress={() => setRejecting(e.id)}
                    />
                  </View>
                </View>
              )}
              {action === 'answered' && (
                <AppText variant="label" color={colors.positive}>
                  {t('calendar.answered')}
                </AppText>
              )}
              {canCancel(e, me) && (
                <Button
                  label={t('calendar.cancelEvent')}
                  size="sm"
                  kind="danger"
                  icon="trash-outline"
                  onPress={() => confirmCancel(e.id)}
                />
              )}
            </View>
          );
        }}
      />

      <NewEventModal
        visible={creating}
        onClose={() => setCreating(false)}
        onSubmit={async (args) => {
          const ok = await rpc('request_event', { apt: aptId, ...args });
          if (ok) setCreating(false);
        }}
      />

      <RejectModal
        visible={rejecting !== null}
        onClose={() => setRejecting(null)}
        onSubmit={async (reason) => {
          const ok = await rpc('respond_event', { ev: rejecting, response: 'reject', reason });
          if (ok) setRejecting(null);
        }}
      />
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------

function nextRoundHour(offsetHours: number) {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + offsetHours);
  return d;
}

function NewEventModal({
  visible,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (args: {
    type: EventType;
    starts: string;
    ends: string;
    all_day: boolean;
    title: string | null;
  }) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [type, setType] = useState<EventType>('guests');
  const [day, setDay] = useState(() => new Date());
  const [allDay, setAllDay] = useState(false);
  const [start, setStart] = useState(() => nextRoundHour(1));
  const [end, setEnd] = useState(() => nextRoundHour(3));
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    const period = buildPeriod(day, start, end, allDay);
    const problem = validateRequest(period);
    if (problem) return Alert.alert(t('common.error'), t(`calendar.errors.${problem}`));
    setBusy(true);
    await onSubmit({
      type,
      starts: period.start.toISOString(),
      ends: period.end.toISOString(),
      all_day: allDay,
      title: title.trim() || null,
    });
    setBusy(false);
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.sheetPage} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.sheet} keyboardShouldPersistTaps="handled">
          <View style={styles.sheetHeader}>
            <AppText variant="title">{t('calendar.newEvent')}</AppText>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t('common.cancel')}
              hitSlop={12}
              style={styles.closeTarget}
            >
              <Ionicons name="close" size={26} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.types} accessibilityRole="radiogroup">
            {EVENT_TYPES.map((value) => {
              const on = type === value;
              return (
                <Pressable
                  key={value}
                  onPress={() => setType(value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={t(`calendar.types.${value}`)}
                  style={[styles.typeTile, on && styles.typeTileOn]}
                >
                  <Ionicons name={TYPE_ICON[value]} size={24} color={on ? colors.onBrand : colors.brandDark} />
                  <AppText variant="label" color={on ? colors.onBrand : colors.text} center>
                    {t(`calendar.types.${value}`)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.formCard}>
            <DateTimeField
              label={t('calendar.day')}
              mode="date"
              value={day}
              onChange={setDay}
              minimumDate={new Date()}
            />
            <View style={styles.divider} />
            <View style={styles.switchRow}>
              <AppText variant="body" importantForAccessibility="no" accessibilityElementsHidden>
                {t('calendar.allDay')}
              </AppText>
              <Switch
                value={allDay}
                onValueChange={setAllDay}
                accessibilityLabel={t('calendar.allDay')}
                trackColor={{ true: colors.brand, false: colors.inputBorder }}
              />
            </View>
            {!allDay && (
              <>
                <View style={styles.divider} />
                <DateTimeField label={t('calendar.from')} mode="time" value={start} onChange={setStart} />
                <View style={styles.divider} />
                <DateTimeField label={t('calendar.to')} mode="time" value={end} onChange={setEnd} />
              </>
            )}
          </View>

          <AppText variant="label">{t('calendar.titleLabel')}</AppText>
          <Input
            value={title}
            onChangeText={setTitle}
            placeholder={t('calendar.titlePlaceholder')}
            label={t('calendar.titleLabel')}
            maxLength={80}
            icon="create-outline"
          />

          <View style={styles.hint}>
            <Ionicons name="information-circle-outline" size={18} color={colors.brandDark} />
            <AppText variant="caption" color={colors.text} style={{ flex: 1 }}>
              {t('calendar.hint')}
            </AppText>
          </View>
          <Button label={t('calendar.submit')} onPress={submit} busy={busy} icon="paper-plane-outline" />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function RejectModal({
  visible,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} onShow={() => setReason('')}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.dialog} accessibilityViewIsModal>
          <AppText variant="heading">{t('calendar.rejectTitle')}</AppText>
          <Input
            value={reason}
            onChangeText={setReason}
            placeholder={t('calendar.rejectPlaceholder')}
            multiline
            autoFocus
          />
          <Button
            label={t('calendar.rejectSubmit')}
            busy={busy}
            disabled={!reason.trim()}
            onPress={async () => {
              setBusy(true);
              await onSubmit(reason.trim());
              setBusy(false);
            }}
          />
          <Button label={t('common.cancel')} kind="ghost" onPress={onClose} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.md,
  },
  list: { paddingHorizontal: space.lg, paddingBottom: 120, gap: space.md },
  card: { ...shadow, backgroundColor: colors.card, borderRadius: radius.card, padding: space.lg, gap: space.md },
  cardBody: { flexDirection: 'row', gap: space.md },
  dateBlock: {
    width: 62,
    borderRadius: radius.tile,
    backgroundColor: colors.brandSoft,
    paddingVertical: space.sm,
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  dateNum: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 32 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actions: { flexDirection: 'row', gap: space.sm },
  sheetPage: { flex: 1, backgroundColor: colors.background },
  sheet: { padding: space.xl, gap: space.md },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  closeTarget: { minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  types: { flexDirection: 'row', gap: space.sm },
  typeTile: {
    flex: 1,
    minHeight: 84,
    borderRadius: radius.tile,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: space.sm,
  },
  typeTileOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  formCard: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
  },
  divider: { height: 1, backgroundColor: colors.border },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 56 },
  hint: { flexDirection: 'row', gap: space.sm, backgroundColor: colors.brandSoft, borderRadius: 14, padding: space.md },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'center', padding: space.xl },
  dialog: { backgroundColor: colors.card, borderRadius: radius.sheet, padding: space.xl, gap: space.md },
});
