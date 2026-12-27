import { Minor, toMinor } from './money';

/**
 * Helpers for the add-expense form and the expenses list (spec §4.2, US-9 – US-11).
 * The server (public.add_expense / public.add_bill_amount) enforces every rule;
 * these helpers only validate the form and shape the RPC arguments.
 */

export const MAX_DESCRIPTION = 80;

/**
 * Parse what the user typed in the amount field into minor units.
 * Accepts "12", "12.5", "1,234.50" and a decimal comma ("12,5" → 1250).
 * Returns null for anything that is not a positive amount.
 */
export function parseAmount(text: string): Minor | null {
  let t = text.trim().replace(/\s/g, '');
  if (/^\d+,\d{1,2}$/.test(t)) t = t.replace(',', '.'); // decimal comma, not a thousands separator
  try {
    const minor = toMinor(t);
    return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
  } catch {
    return null;
  }
}

/** How the form splits the expense: between the chosen partners, or "open to join". */
export type SplitChoice = 'split' | 'opt_in';

export interface ExpenseDraft {
  description: string;
  amountText: string;
  payerId: string;
  split: SplitChoice;
  /** For 'split': who takes part. Ignored for 'opt_in' and when a shared category is chosen. */
  participantIds: string[];
  /** A shared category (always split between everyone). */
  categoryId: string | null;
}

export type ExpenseProblem = 'description' | 'amount' | 'payer' | 'participants';

/** The first thing wrong with the form, or null when it can be sent. */
export function validateExpense(draft: ExpenseDraft, activePartnerIds: string[]): ExpenseProblem | null {
  if (!draft.description.trim()) return 'description';
  if (parseAmount(draft.amountText) === null) return 'amount';
  if (!activePartnerIds.includes(draft.payerId)) return 'payer';
  if (draft.split === 'split' && !draft.categoryId) {
    const chosen = draft.participantIds.filter((id) => activePartnerIds.includes(id));
    if (chosen.length === 0) return 'participants';
  }
  return null;
}

/** Arguments for public.add_expense(apt, description, amount_minor, kind, share_mode, participant_ids, category_id, payer_id). */
export interface AddExpenseArgs {
  apt: string;
  description: string;
  amount_minor: Minor;
  kind: 'spontaneous';
  share_mode: 'all' | 'selected' | 'opt_in';
  participant_ids: string[] | null;
  category_id: string | null;
  payer_id: string;
}

/**
 * Turn a valid draft into add_expense arguments. Everyone chosen → 'all' (so the
 * server uses its own list of active partners); a subset → 'selected'.
 * A shared category always means 'all' (the server forces it too).
 */
export function buildAddExpenseArgs(aptId: string, draft: ExpenseDraft, activePartnerIds: string[]): AddExpenseArgs {
  const problem = validateExpense(draft, activePartnerIds);
  if (problem) throw new Error(`Invalid expense: ${problem}`);
  const base = {
    apt: aptId,
    description: draft.description.trim().slice(0, MAX_DESCRIPTION),
    amount_minor: parseAmount(draft.amountText) as Minor,
    kind: 'spontaneous' as const,
    payer_id: draft.payerId,
  };
  if (draft.categoryId) return { ...base, share_mode: 'all', participant_ids: null, category_id: draft.categoryId };
  if (draft.split === 'opt_in') return { ...base, share_mode: 'opt_in', participant_ids: null, category_id: null };

  const chosen = Array.from(new Set(draft.participantIds.filter((id) => activePartnerIds.includes(id)))).sort();
  const everyone = activePartnerIds.every((id) => chosen.includes(id));
  return everyone
    ? { ...base, share_mode: 'all', participant_ids: null, category_id: null }
    : { ...base, share_mode: 'selected', participant_ids: chosen, category_id: null };
}

/** The first day of the date's month as "YYYY-MM-01" (local time), for fixed_bills / bill_month. */
export function monthStart(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${m}-01`;
}

/** The user's share in an expense, or null when they don't take part in it. */
export function myShare(shares: { user_id: string; share_minor: number | string }[], me: string): Minor | null {
  const mine = shares.find((s) => s.user_id === me);
  return mine ? Number(mine.share_minor) : null;
}

/**
 * Parse a timestamptz as PostgREST returns it ("2026-12-18T10:05:00.123456+00:00",
 * or "2026-12-18 10:05:00+00"). Hermes rejects more than 3 fractional digits and
 * short offsets, so normalize first. Returns null if it still can't be read.
 */
export function parseDbTimestamp(text: string): Date | null {
  const iso = text
    .trim()
    .replace(' ', 'T')
    .replace(/(\.\d{3})\d+/, '$1')
    .replace(/([+-]\d{2})$/, '$1:00');
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}
