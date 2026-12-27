import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { DateTimeField } from '@/components/DateTimeField';
import { Button, Card, Chip, EmptyState, ErrorBox, IconName, Input, Loading, SectionHeader } from '@/components/ui';
import {
  canReply,
  landlordNextStatuses,
  MAX_REQUEST_MESSAGE,
  normalizeMessage,
  parseDbTimestamp,
  RequestCategory,
  RequestStatus,
  requestTitle,
  RequestUrgency,
  sortRequests,
  serverErrorKey,
} from '@/domain';
import { db, DbError } from '@/lib/db';
import { useSession } from '@/lib/session';
import { colors, MIN_TOUCH, radius, shadow, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { ReactNode, useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  I18nManager,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

// Landlord requests (spec §8, US-24 – US-27), shared by the partner area and the landlord area.
// - list: public.maintenance_requests (RLS requests_select: partners and the landlord of the apartment)
// - thread: public.request_messages (RLS messages_select / messages_insert; closed once handled)
// - status and visit time: public.update_request(req, new_status, new_visit_at), landlord only
// TODO (US-24): photos and videos (public.request_media + the "request-media" bucket) have no UI yet.

export type RequestRole = 'partner' | 'landlord';

export interface RequestRow {
  id: string;
  apartment_id: string;
  opened_by: string;
  category: RequestCategory;
  urgency: RequestUrgency;
  description: string;
  status: RequestStatus;
  visit_at: string | null;
  created_at: string;
  closed_at: string | null;
}

const REQUEST_COLUMNS = 'id, apartment_id, opened_by, category, urgency, description, status, visit_at, created_at, closed_at';

export const CATEGORY_ICON: Record<RequestCategory, IconName> = {
  plumbing: 'water-outline',
  electricity: 'flash-outline',
  appliances: 'tv-outline',
  doors_windows: 'grid-outline',
  other: 'construct-outline',
};

const STATUS_TONE = { new: 'brand', in_progress: 'warning', handled: 'positive' } as const;
const STATUS_ICON: Record<RequestStatus, IconName> = {
  new: 'mail-unread-outline',
  in_progress: 'hammer-outline',
  handled: 'checkmark-circle',
};

function useDates() {
  const { i18n } = useTranslation();
  const locale = i18n.language === 'en' ? 'en-US' : 'he-IL';
  const day = (iso: string | null) =>
    (iso && parseDbTimestamp(iso)?.toLocaleDateString(locale, { day: 'numeric', month: 'short' })) || '';
  const dateTime = (iso: string | null) =>
    (iso &&
      parseDbTimestamp(iso)?.toLocaleString(locale, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })) ||
    '';
  return { day, dateTime };
}

/** Category, urgency and status as text chips (never color alone). */
function RequestChips({ request }: { request: RequestRow }) {
  const { t } = useTranslation();
  return (
    <View style={styles.chips}>
      <Chip
        label={t(`requests.status.${request.status}`)}
        tone={STATUS_TONE[request.status]}
        icon={STATUS_ICON[request.status]}
      />
      <Chip label={t(`requests.category.${request.category}`)} icon={CATEGORY_ICON[request.category]} />
      {request.urgency !== 'normal' && (
        <Chip
          label={t(`requests.urgency.${request.urgency}`)}
          tone={request.urgency === 'urgent' ? 'negative' : 'neutral'}
          icon={request.urgency === 'urgent' ? 'alert-circle' : 'time-outline'}
        />
      )}
    </View>
  );
}

function RequestCard({ request, onPress }: { request: RequestRow; onPress: () => void }) {
  const { t } = useTranslation();
  const { day, dateTime } = useDates();
  const title = requestTitle(request.description);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('a11y.requestRow', {
        title,
        category: t(`requests.category.${request.category}`),
        urgency: t(`requests.urgency.${request.urgency}`),
        status: t(`requests.status.${request.status}`),
        date: day(request.created_at),
      })}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.cardTop}>
        <View style={styles.cardIcon}>
          <Ionicons name={CATEGORY_ICON[request.category]} size={20} color={colors.brandDark} />
        </View>
        <AppText variant="bodyStrong" style={{ flex: 1 }} numberOfLines={2}>
          {title}
        </AppText>
        <Ionicons name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.textFaint} />
      </View>
      <RequestChips request={request} />
      <AppText variant="caption" color={colors.textMuted}>
        {day(request.created_at)}
        {request.visit_at && request.status !== 'handled' ? ` · ${t('requests.visitAt', { date: dateTime(request.visit_at) })}` : ''}
      </AppText>
    </Pressable>
  );
}

/**
 * The requests of one apartment: open ones first (urgent first), then handled ones.
 * `header` is rendered above the list (e.g. the partner's "new request" button).
 */
export function RequestList({
  aptId,
  role,
  onOpen,
  header,
}: {
  aptId: string;
  role: RequestRole;
  onOpen: (requestId: string) => void;
  header?: ReactNode;
}) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<RequestRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await db
      .from('maintenance_requests')
      .select(REQUEST_COLUMNS)
      .eq('apartment_id', aptId)
      .order('created_at', { ascending: false });
    if (error) {
      setFailed(true);
      return;
    }
    setFailed(false);
    setRows(sortRequests((data ?? []) as RequestRow[]));
  }, [aptId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (failed && !rows) {
    return (
      <View style={styles.center}>
        <ErrorBox message={t('requests.loadFailed')} />
        <Button label={t('common.retry')} kind="secondary" icon="refresh" onPress={load} />
      </View>
    );
  }
  if (!rows) return <Loading />;

  const open = rows.filter((r) => r.status !== 'handled');
  const closed = rows.filter((r) => r.status === 'handled');

  return (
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
      {header}
      {failed && (
        <View style={{ gap: space.sm }}>
          <ErrorBox message={t('requests.loadFailed')} />
          <Button label={t('common.retry')} kind="secondary" size="sm" icon="refresh" onPress={load} />
        </View>
      )}
      {rows.length === 0 ? (
        <EmptyState
          icon="construct-outline"
          title={t('requests.emptyTitle')}
          body={role === 'partner' ? t('requests.emptyBody') : t('requests.emptyBodyLandlord')}
        />
      ) : (
        <>
          {open.length > 0 && <SectionHeader title={t('requests.openSection', { count: open.length })} />}
          {open.map((r) => (
            <RequestCard key={r.id} request={r} onPress={() => onOpen(r.id)} />
          ))}
          {closed.length > 0 && <SectionHeader title={t('requests.closedSection', { count: closed.length })} />}
          {closed.map((r) => (
            <RequestCard key={r.id} request={r} onPress={() => onOpen(r.id)} />
          ))}
        </>
      )}
    </ScrollView>
  );
}

interface Message {
  id: string;
  author_id: string;
  body: string;
  created_at: string;
  landlord_contacts: { name: string; trade: string | null; phone: string } | null;
}

interface Detail {
  request: RequestRow;
  messages: Message[];
  names: Record<string, string>;
}

/** Turn a server error into something friendly. RLS refusing a reply means the request was closed meanwhile. */
function friendly(error: DbError, t: (key: string) => string): string {
  const text = error.message ?? '';
  if (text.includes('handled request is closed') || error.code === '42501') return t('requests.errors.closed');
  return t(serverErrorKey(error));
}

/** Next round quarter hour from now, for the visit time picker. */
function nextQuarter(): Date {
  const d = new Date();
  d.setSeconds(0, 0);
  d.setMinutes(Math.ceil((d.getMinutes() + 1) / 15) * 15);
  return d;
}

/**
 * One request with its status and message thread. Partners and the landlord both reply;
 * only the landlord sees the status / visit-time controls (update_request checks it again).
 */
export function RequestDetail({ requestId, role }: { requestId: string; role: RequestRole }) {
  const { t } = useTranslation();
  const { session } = useSession();
  const { day, dateTime } = useDates();
  const scrollRef = useRef<ScrollView>(null);
  const inputRef = useRef<TextInput>(null);
  const me = session?.user.id ?? '';

  const [data, setData] = useState<Detail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [text, setText] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [updating, setUpdating] = useState<RequestStatus | 'visit' | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [updated, setUpdated] = useState(false);
  const [confirmHandled, setConfirmHandled] = useState(false);
  const [visit, setVisit] = useState<Date>(nextQuarter);

  const load = useCallback(async () => {
    const [req, msgs, profiles] = await Promise.all([
      db.from('maintenance_requests').select(REQUEST_COLUMNS).eq('id', requestId).maybeSingle(),
      db
        .from('request_messages')
        .select('id, author_id, body, created_at, landlord_contacts(name, trade, phone)')
        .eq('request_id', requestId)
        .order('created_at', { ascending: true }),
      db.from('profiles').select('id, display_name'), // RLS: people I share an apartment with (incl. the landlord)
    ]);
    if (req.error || msgs.error) {
      setLoadError(t('requests.loadFailed'));
      return;
    }
    if (!req.data) {
      setLoadError(t('requests.errors.notFound'));
      return;
    }
    setLoadError(null);
    const request = req.data as RequestRow;
    setData({
      request,
      messages: (msgs.data ?? []) as unknown as Message[],
      names: Object.fromEntries((profiles.data ?? []).map((p) => [p.id, p.display_name || '…'])),
    });
    const existing = request.visit_at ? parseDbTimestamp(request.visit_at) : null;
    if (existing) setVisit(existing);
  }, [requestId, t]);

  // Tab screens stay mounted: start clean when a different request is opened.
  useFocusEffect(
    useCallback(() => {
      setData(null);
      setText('');
      setSendError(null);
      setUpdateError(null);
      setUpdated(false);
      setVisit(nextQuarter());
      load();
    }, [load]),
  );

  if (loadError && !data) {
    return (
      <View style={styles.center}>
        <ErrorBox message={loadError} />
        <Button label={t('common.retry')} kind="secondary" icon="refresh" onPress={load} />
      </View>
    );
  }
  if (!data || !session) return <Loading />;

  const { request } = data;
  const name = (id: string) => (id === me ? t('home.you') : (data.names[id] ?? '…'));
  const open = canReply(request.status);
  const next = role === 'landlord' ? landlordNextStatuses(request.status) : [];

  async function send() {
    if (sending) return;
    const body = normalizeMessage(text);
    if (!body) return;
    setSending(true);
    setSendError(null);
    // author_id defaults to auth.uid(); RLS messages_insert also requires the request not to be handled.
    const { error } = await db.from('request_messages').insert({ request_id: requestId, body });
    setSending(false);
    if (error) {
      setSendError(friendly(error, t));
      load();
      return;
    }
    setText('');
    await load();
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  }

  async function update(status: RequestStatus, visitAt: Date | null, busyKey: RequestStatus | 'visit') {
    setUpdating(busyKey);
    setUpdateError(null);
    setUpdated(false);
    const { error } = await db.rpc('update_request', {
      req: requestId,
      new_status: status,
      new_visit_at: visitAt ? visitAt.toISOString() : null,
    });
    setUpdating(null);
    if (error) setUpdateError(friendly(error, t));
    else setUpdated(true);
    load();
  }

  function choose(status: RequestStatus) {
    if (status === 'handled') setConfirmHandled(true);
    else update(status, null, status);
  }

  return (
    <KeyboardAvoidingView
      style={styles.page}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <ScrollView
        ref={scrollRef}
        style={styles.page}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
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
        {!!loadError && <ErrorBox message={loadError} />}

        <Card>
          <AppText variant="heading">{requestTitle(request.description)}</AppText>
          <RequestChips request={request} />
          <AppText variant="body">{request.description}</AppText>
          <View style={styles.meta}>
            <Avatar id={request.opened_by} name={data.names[request.opened_by] ?? '?'} size={22} />
            <AppText variant="caption" color={colors.textMuted} style={{ flex: 1 }}>
              {t('requests.openedBy', { name: name(request.opened_by), date: day(request.created_at) })}
            </AppText>
          </View>
          {request.visit_at && (
            <View style={styles.meta}>
              <Ionicons name="calendar-outline" size={18} color={colors.brandDark} />
              <AppText variant="bodyStrong" color={colors.brandDark}>
                {t('requests.visitAt', { date: dateTime(request.visit_at) })}
              </AppText>
            </View>
          )}
        </Card>

        {role === 'landlord' && next.length > 0 && (
          <Card>
            <AppText variant="heading">{t('requests.landlordActions')}</AppText>
            {next.map((s) => (
              <Button
                key={s}
                label={s === 'handled' ? t('requests.markHandled') : t('requests.markInProgress')}
                kind={s === 'handled' ? 'primary' : 'secondary'}
                icon={STATUS_ICON[s]}
                busy={updating === s}
                disabled={updating !== null}
                onPress={() => choose(s)}
              />
            ))}
            <AppText variant="label" style={{ marginTop: space.sm }}>
              {t('requests.visitTitle')}
            </AppText>
            <DateTimeField label={t('requests.visitDate')} mode="date" value={visit} onChange={setVisit} minimumDate={new Date()} />
            <DateTimeField label={t('requests.visitTime')} mode="time" value={visit} onChange={setVisit} />
            <Button
              label={t('requests.saveVisit')}
              kind="secondary"
              icon="calendar-outline"
              busy={updating === 'visit'}
              disabled={updating !== null}
              onPress={() => update(request.status, visit, 'visit')}
            />
            {!!updateError && <ErrorBox message={updateError} />}
            {updated && (
              <View style={styles.meta} accessibilityLiveRegion="polite">
                <Ionicons name="checkmark-circle" size={18} color={colors.positive} />
                <AppText variant="caption" color={colors.positive}>
                  {t('requests.updated')}
                </AppText>
              </View>
            )}
          </Card>
        )}
        {role === 'landlord' && next.length === 0 && !!updateError && <ErrorBox message={updateError} />}

        <SectionHeader title={t('requests.thread')} />
        {data.messages.length === 0 && (
          <AppText variant="body" color={colors.textMuted}>
            {t('requests.threadEmpty')}
          </AppText>
        )}
        {data.messages.map((m) => {
          const mine = m.author_id === me;
          const c = m.landlord_contacts;
          return (
            <View
              key={m.id}
              style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther]}
              accessible
              accessibilityLabel={t('a11y.message', { name: name(m.author_id), body: m.body, date: dateTime(m.created_at) })}
            >
              {!mine && (
                <AppText variant="label" color={colors.brandDark}>
                  {name(m.author_id)}
                </AppText>
              )}
              <AppText variant="body">{m.body}</AppText>
              {c && (
                <Pressable
                  onPress={() => Linking.openURL(`tel:${c.phone}`)}
                  accessibilityRole="link"
                  accessibilityLabel={t('requests.contact', { name: c.trade ? `${c.name} (${c.trade})` : c.name, phone: c.phone })}
                  style={styles.contact}
                >
                  <Ionicons name="call-outline" size={16} color={colors.brand} />
                  <AppText variant="label" color={colors.brand}>
                    {t('requests.contact', { name: c.trade ? `${c.name} (${c.trade})` : c.name, phone: c.phone })}
                  </AppText>
                </Pressable>
              )}
              <AppText variant="caption" color={colors.textMuted}>
                {dateTime(m.created_at)}
              </AppText>
            </View>
          );
        })}
      </ScrollView>

      <View style={styles.footer}>
        {open ? (
          <>
            {!!sendError && <ErrorBox message={sendError} />}
            <View style={styles.sendRow}>
              <View style={{ flex: 1 }}>
                <Input
                  inputRef={inputRef}
                  value={text}
                  onChangeText={(v) => {
                    setText(v);
                    setSendError(null);
                  }}
                  placeholder={t('requests.messagePlaceholder')}
                  label={t('requests.messageLabel')}
                  maxLength={MAX_REQUEST_MESSAGE}
                  multiline
                />
              </View>
              <Button
                label={t('requests.send')}
                icon="send"
                busy={sending}
                disabled={!normalizeMessage(text)}
                onPress={send}
              />
            </View>
          </>
        ) : (
          <View style={styles.meta}>
            <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />
            <AppText variant="caption" color={colors.textMuted} style={{ flex: 1 }}>
              {t('requests.closedNote')}
            </AppText>
          </View>
        )}
      </View>

      <Modal visible={confirmHandled} transparent animationType="fade" onRequestClose={() => setConfirmHandled(false)}>
        <View style={styles.backdrop}>
          <View style={styles.dialog} accessibilityViewIsModal>
            <AppText variant="heading">{t('requests.handledConfirmTitle')}</AppText>
            <AppText variant="body" color={colors.textMuted}>
              {t('requests.handledConfirmBody')}
            </AppText>
            <Button
              label={t('requests.markHandled')}
              icon="checkmark-circle"
              onPress={() => {
                setConfirmHandled(false);
                update('handled', null, 'handled');
              }}
            />
            <Button label={t('common.cancel')} kind="ghost" onPress={() => setConfirmHandled(false)} />
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.lg, gap: space.md, paddingBottom: 140 },
  center: { flex: 1, backgroundColor: colors.background, padding: space.xl, gap: space.md, justifyContent: 'center' },
  card: { ...shadow, backgroundColor: colors.card, borderRadius: radius.card, padding: space.lg, gap: space.sm, minHeight: MIN_TOUCH },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  cardIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  bubble: { maxWidth: '88%', borderRadius: 18, padding: space.md, gap: 2 },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: colors.brandSoft },
  bubbleOther: { alignSelf: 'flex-start', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  contact: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: MIN_TOUCH },
  footer: {
    padding: space.md,
    gap: space.sm,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  sendRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  backdrop: { flex: 1, backgroundColor: colors.backdrop, justifyContent: 'center', padding: space.xl },
  dialog: { backgroundColor: colors.sheet, borderRadius: radius.sheet, padding: space.xl, gap: space.md },
});
