/**
 * Turn a server error (a Postgres RAISE from one of our RPCs, an RLS refusal, a
 * constraint, or a network failure) into a translation key, so screens never show
 * raw English server text. The messages matched here are the RAISE EXCEPTION texts
 * in neon/migrations (init + 20261218000100_hardening). Keep them in sync: when an
 * RPC gets a new RAISE, add it here and to `serverErrors` in he.json / en.json.
 */

export interface ServerError {
  message?: string | null;
  code?: string | null;
}

/** [substring of the RAISE message, translation key]. First match wins. */
export const SERVER_ERROR_MESSAGES: readonly (readonly [string, string])[] = [
  // apartments
  ['Sign in first', 'serverErrors.signIn'],
  ['Invalid code', 'serverErrors.invalidCode'],
  ['already in this apartment with a different role', 'serverErrors.otherRole'],
  ['Hand over your fixed bills', 'serverErrors.handOverBills'],
  // expenses and bills
  ['Not a partner in this apartment', 'serverErrors.notPartner'],
  ['Payer is not a partner', 'serverErrors.payerNotPartner'],
  ['Unknown category', 'serverErrors.unknownCategory'],
  ['at least one participant', 'serverErrors.noParticipants'],
  ['Every participant must be a partner', 'serverErrors.participantNotPartner'],
  ['not open to join', 'serverErrors.notOpenToJoin'],
  ['buyer cannot leave', 'serverErrors.buyerCannotLeave'],
  ['Only the responsible partner', 'serverErrors.billNotResponsible'],
  ['already has an amount for this month', 'serverErrors.billAlreadyEntered'],
  ['does not belong to this apartment', 'serverErrors.unknownBill'],
  ['A bill amount needs a month', 'serverErrors.invalidData'],
  ['A payment must be positive', 'serverErrors.paymentPositive'],
  ['Cannot pay yourself', 'serverErrors.payYourself'],
  // shopping
  ['Choose at least one item', 'shopping.errors.items'],
  ['not open items of this apartment', 'shopping.errors.stale'],
  // calendar
  ['An event must be in the future', 'serverErrors.eventPast'],
  ['no longer pending', 'serverErrors.eventNotPending'],
  ['Only the requester can', 'serverErrors.notRequester'],
  // landlord requests
  ['Only the landlord can update', 'serverErrors.notLandlord'],
  ['A handled request is closed', 'requests.errors.closed'],
  ['Invalid status change', 'serverErrors.invalidStatus'],
  // generic RPC refusal (keep last: other messages may contain "allowed")
  ['Not allowed', 'serverErrors.notAllowed'],
];

/** Postgres SQLSTATE codes we can explain without knowing the RPC. */
const CODES: Record<string, string> = {
  '42501': 'serverErrors.notAllowed', // RLS / missing grant
  '23P01': 'calendar.errors.overlap', // events no_overlap
  '23505': 'serverErrors.duplicate', // unique violation
  '23514': 'serverErrors.invalidData', // check constraint
  '23502': 'serverErrors.invalidData', // not null
  '22P02': 'serverErrors.invalidData', // bad input syntax
};

const NETWORK = /network request failed|failed to fetch|networkerror|load failed|timed? ?out/i;

export const GENERIC_ERROR_KEY = 'common.error';

/** The translation key for a server error. Unknown errors get the generic "something went wrong". */
export function serverErrorKey(error: ServerError | null | undefined): string {
  if (!error) return GENERIC_ERROR_KEY;
  const message = typeof error.message === 'string' ? error.message : '';
  for (const [needle, key] of SERVER_ERROR_MESSAGES) {
    if (message.includes(needle)) return key;
  }
  if (error.code && CODES[error.code]) return CODES[error.code];
  if (NETWORK.test(message)) return 'serverErrors.network';
  return GENERIC_ERROR_KEY;
}
