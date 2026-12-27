/**
 * The in-app list of public.notifications (the outbox that RPCs and triggers write;
 * push delivery is the `notify` Edge Function's job). These helpers turn a row into
 * a translation key + params and decide where tapping it leads.
 *
 * Kinds written by the schema (neon/migrations, supabase cron):
 *   expense_split_changed {expense_id, user_id, joined}
 *   payment_marked        {payment_id, amount_minor}
 *   event_rejected        {event_id, reason}
 *   event_reminder        {event_id, deadline}
 *   request_created       {request_id, urgency}
 *   request_message       {request_id}
 *   request_updated       {request_id, status}
 *   bill_reminder         {bill_id, name}
 */

export interface NotificationRow {
  id: number;
  kind: string;
  payload: Record<string, unknown> | null;
  apartment_id: string | null;
  created_at: string;
  read_at: string | null;
}

export interface NotificationText {
  /** A key under `notifications.kinds` in the translation files. */
  key: string;
  params: Record<string, string>;
}

export interface NotificationLabels {
  /** Display name of a user id. */
  name: (userId: string) => string;
  /** Formatted money from minor units. */
  money: (minor: number) => string;
  /** Translated request status. */
  status: (status: string) => string;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** Which sentence to show for a notification. Unknown kinds or broken payloads get a generic line. */
export function describeNotification(row: Pick<NotificationRow, 'kind' | 'payload'>, labels: NotificationLabels): NotificationText {
  const p = row.payload ?? {};
  const generic: NotificationText = { key: 'unknown', params: {} };
  switch (row.kind) {
    case 'expense_split_changed': {
      const user = str(p.user_id);
      const name = user ? labels.name(user) : '…';
      return { key: p.joined === false ? 'expenseLeft' : 'expenseJoined', params: { name } };
    }
    case 'payment_marked': {
      const amount = num(p.amount_minor);
      return amount === null ? { key: 'paymentMarkedNoAmount', params: {} } : { key: 'paymentMarked', params: { amount: labels.money(amount) } };
    }
    case 'event_rejected': {
      const reason = str(p.reason);
      return reason ? { key: 'eventRejectedReason', params: { reason } } : { key: 'eventRejected', params: {} };
    }
    case 'event_reminder':
      return { key: 'eventReminder', params: {} };
    case 'request_created':
      return { key: p.urgency === 'urgent' ? 'requestCreatedUrgent' : 'requestCreated', params: {} };
    case 'request_message':
      return { key: 'requestMessage', params: {} };
    case 'request_updated': {
      const status = str(p.status);
      return status ? { key: 'requestUpdated', params: { status: labels.status(status) } } : { key: 'requestUpdatedNoStatus', params: {} };
    }
    case 'bill_reminder': {
      const name = str(p.name);
      return name ? { key: 'billReminder', params: { name } } : { key: 'billReminderNoName', params: {} };
    }
    default:
      return generic;
  }
}

export type NotificationTarget =
  | { screen: 'partnerRequest'; aptId: string; requestId: string }
  | { screen: 'landlordRequest'; requestId: string }
  | { screen: 'home'; aptId: string }
  | { screen: 'bills'; aptId: string }
  | { screen: 'calendar'; aptId: string };

export type AptRole = 'partner' | 'landlord' | null;

/**
 * Where tapping a notification leads, given my current role in its apartment.
 * Null when there is nowhere sensible to go (unknown kind, or I no longer belong to the apartment).
 */
export function notificationTarget(row: Pick<NotificationRow, 'kind' | 'payload' | 'apartment_id'>, roleIn: (aptId: string) => AptRole): NotificationTarget | null {
  const apt = row.apartment_id;
  if (!apt) return null;
  const role = roleIn(apt);
  if (!role) return null;
  const p = row.payload ?? {};
  switch (row.kind) {
    case 'request_created':
    case 'request_message':
    case 'request_updated': {
      const requestId = str(p.request_id);
      if (!requestId) return null;
      return role === 'landlord' ? { screen: 'landlordRequest', requestId } : { screen: 'partnerRequest', aptId: apt, requestId };
    }
    // A marked payment changes the balance between us, which lives on Home.
    case 'payment_marked':
      return role === 'partner' ? { screen: 'home', aptId: apt } : null;
    case 'expense_split_changed':
    case 'bill_reminder':
      return role === 'partner' ? { screen: 'bills', aptId: apt } : null;
    case 'event_rejected':
    case 'event_reminder':
      return role === 'partner' ? { screen: 'calendar', aptId: apt } : null;
    default:
      return null;
  }
}

export const countUnread = (rows: Pick<NotificationRow, 'read_at'>[]) => rows.filter((r) => !r.read_at).length;
