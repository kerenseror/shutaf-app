import { countUnread, describeNotification, notificationTarget, NotificationLabels } from '../notifications';

const labels: NotificationLabels = {
  name: (id) => (id === 'u1' ? 'Dana' : '?'),
  money: (minor) => `₪${(minor / 100).toFixed(2)}`,
  status: (s) => `[${s}]`,
};
const d = (kind: string, payload: Record<string, unknown> | null = {}) => describeNotification({ kind, payload }, labels);

describe('describeNotification', () => {
  it('describes every kind the schema writes', () => {
    expect(d('expense_split_changed', { user_id: 'u1', joined: true })).toEqual({ key: 'expenseJoined', params: { name: 'Dana' } });
    expect(d('expense_split_changed', { user_id: 'u1', joined: false })).toEqual({ key: 'expenseLeft', params: { name: 'Dana' } });
    expect(d('payment_marked', { amount_minor: 5000 })).toEqual({ key: 'paymentMarked', params: { amount: '₪50.00' } });
    expect(d('payment_marked', { amount_minor: '1250' }).params.amount).toBe('₪12.50');
    expect(d('event_rejected', { reason: 'Exams' })).toEqual({ key: 'eventRejectedReason', params: { reason: 'Exams' } });
    expect(d('event_rejected', { reason: null }).key).toBe('eventRejected');
    expect(d('event_reminder').key).toBe('eventReminder');
    expect(d('request_created', { urgency: 'urgent' }).key).toBe('requestCreatedUrgent');
    expect(d('request_created', { urgency: 'low' }).key).toBe('requestCreated');
    expect(d('request_message').key).toBe('requestMessage');
    expect(d('request_updated', { status: 'handled' })).toEqual({ key: 'requestUpdated', params: { status: '[handled]' } });
    expect(d('bill_reminder', { name: 'Electricity' })).toEqual({ key: 'billReminder', params: { name: 'Electricity' } });
  });
  it('falls back for unknown kinds and broken payloads', () => {
    expect(d('something_new')).toEqual({ key: 'unknown', params: {} });
    expect(d('payment_marked', null).key).toBe('paymentMarkedNoAmount');
    expect(d('request_updated', { status: 3 }).key).toBe('requestUpdatedNoStatus');
    expect(d('bill_reminder', {}).key).toBe('billReminderNoName');
    expect(d('expense_split_changed', {}).params.name).toBe('…');
  });
});

describe('notificationTarget', () => {
  const roles: Record<string, 'partner' | 'landlord'> = { A: 'partner', L: 'landlord' };
  const roleIn = (apt: string) => roles[apt] ?? null;
  const target = (kind: string, apartment_id: string | null, payload: Record<string, unknown> = {}) =>
    notificationTarget({ kind, apartment_id, payload }, roleIn);

  it('opens the request in the right area', () => {
    expect(target('request_updated', 'A', { request_id: 'r1' })).toEqual({ screen: 'partnerRequest', aptId: 'A', requestId: 'r1' });
    expect(target('request_created', 'L', { request_id: 'r2' })).toEqual({ screen: 'landlordRequest', requestId: 'r2' });
    expect(target('request_message', 'A', {})).toBeNull();
  });
  it('opens home, bills and calendar for partners only', () => {
    expect(target('payment_marked', 'A')).toEqual({ screen: 'home', aptId: 'A' });
    expect(target('payment_marked', 'L')).toBeNull();
    expect(target('expense_split_changed', 'A')).toEqual({ screen: 'bills', aptId: 'A' });
    expect(target('bill_reminder', 'A')).toEqual({ screen: 'bills', aptId: 'A' });
    expect(target('bill_reminder', 'L')).toBeNull();
    expect(target('event_reminder', 'A')).toEqual({ screen: 'calendar', aptId: 'A' });
  });
  it('goes nowhere for unknown kinds or apartments I left', () => {
    expect(target('mystery', 'A')).toBeNull();
    expect(target('payment_marked', 'GONE')).toBeNull();
    expect(target('payment_marked', null)).toBeNull();
  });
});

it('countUnread', () => {
  expect(countUnread([{ read_at: null }, { read_at: '2026-12-18T10:00:00Z' }, { read_at: null }])).toBe(2);
});
