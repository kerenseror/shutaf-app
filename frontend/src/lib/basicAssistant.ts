import {
  AnswerContext,
  BasicData,
  BasicDataKind,
  BasicReply,
  buildBasicAnswer,
  dataFor,
  eventsWindowRange,
  formatMoney,
  matchIntent,
  parseRange,
  Period,
  RECENT_EXPENSES,
  serverErrorKey,
  Translate,
} from '@/domain';
import { db } from '@/lib/db';

/**
 * The free basic assistant (no AI, no server function): used unless AI mode is on (EXPO_PUBLIC_AI_ASSISTANT, see assistantEndpoint()).
 * Matches the question to an intent (src/domain/basicAssistant.ts) and reads only the data that
 * intent needs, with `db` under the user's own RLS — the same tables and views other screens use.
 */

/** A failed read. `key` is a translation key from serverErrorKey (shown in an ErrorBox). */
export class BasicAssistantError extends Error {
  constructor(public key: string) {
    super(key);
  }
}

type Result<T> = { data: T | null; error: { message: string; code?: string } | null };

function check<T>(res: Result<T>): T {
  if (res.error) throw new BasicAssistantError(serverErrorKey(res.error));
  return res.data as T;
}

async function loadNames(): Promise<Record<string, string>> {
  // RLS: only people I share an apartment with. Names are a nicety: a failure falls back to "…".
  const res = await db.from('profiles').select('id, display_name');
  return Object.fromEntries((res.data ?? []).map((p: any) => [p.id, p.display_name || '…']));
}

async function loadCurrency(aptId: string): Promise<string> {
  const apt = check(await db.from('apartments').select('currency').eq('id', aptId).single());
  return (apt as { currency?: string } | null)?.currency ?? 'ILS';
}

interface Extras {
  names: Record<string, string>;
  currency: string;
}

async function fetchData(aptId: string, kind: BasicDataKind): Promise<{ fetched: BasicData; extras: Extras }> {
  const none: Extras = { names: {}, currency: 'ILS' };
  switch (kind) {
    case 'balances': {
      const [balances, names, currency] = await Promise.all([
        db.from('pair_balances').select('debtor, creditor, amount_minor').eq('apartment_id', aptId),
        loadNames(),
        loadCurrency(aptId),
      ]);
      const rows = check(balances) ?? [];
      return {
        fetched: {
          kind,
          data: {
            pairs: rows.map((b: any) => ({ fromId: b.debtor, toId: b.creditor, amountMinor: Number(b.amount_minor) })),
          },
        },
        extras: { names, currency },
      };
    }
    case 'shopping': {
      const rows =
        check(
          await db
            .from('shopping_items')
            .select('name')
            .eq('apartment_id', aptId)
            .eq('status', 'open')
            .order('created_at', { ascending: true }),
        ) ?? [];
      return { fetched: { kind, data: { items: rows as { name: string }[] } }, extras: none };
    }
    case 'events': {
      // Same statuses as calendar.tsx (pending and approved). The database keeps only events that
      // end after now and start within the window (range overlap); the domain sorts and re-checks.
      const rows =
        check(
          await db
            .from('events')
            .select('type, title, period, all_day, status')
            .eq('apartment_id', aptId)
            .in('status', ['pending', 'approved'])
            .overlaps('period', eventsWindowRange(new Date())),
        ) ?? [];
      const events = rows.map((e: any) => ({ ...e, period: parseRange(e.period) }));
      return { fetched: { kind, data: { events } }, extras: none };
    }
    case 'requests': {
      const rows =
        check(
          await db
            .from('maintenance_requests')
            .select('description, status, urgency, created_at')
            .eq('apartment_id', aptId)
            .neq('status', 'handled')
            .order('created_at', { ascending: false }),
        ) ?? [];
      return { fetched: { kind, data: { requests: rows as any[] } }, extras: none };
    }
    case 'expenses': {
      const [expenses, names, currency] = await Promise.all([
        db
          .from('expenses')
          .select('description, amount_minor, payer_id, created_at')
          .eq('apartment_id', aptId)
          .order('created_at', { ascending: false })
          .limit(RECENT_EXPENSES),
        loadNames(),
        loadCurrency(aptId),
      ]);
      const rows = check(expenses) ?? [];
      return {
        fetched: {
          kind,
          data: { expenses: rows.map((e: any) => ({ ...e, amount_minor: Number(e.amount_minor) })) },
        },
        extras: { names, currency },
      };
    }
    default:
      return { fetched: { kind: null }, extras: none };
  }
}

/** Answers a question locally from the apartment's data. Throws BasicAssistantError on a failed read. */
export async function askBasicAssistant(
  aptId: string,
  me: string,
  question: string,
  t: Translate,
  language: string,
): Promise<BasicReply> {
  const { intent } = matchIntent(question);
  let result: Awaited<ReturnType<typeof fetchData>>;
  try {
    result = await fetchData(aptId, dataFor(intent));
  } catch (e) {
    if (e instanceof BasicAssistantError) throw e;
    throw new BasicAssistantError(serverErrorKey({ message: e instanceof Error ? e.message : String(e) }));
  }
  const { fetched, extras } = result;
  const locale = language === 'en' ? 'en-US' : 'he-IL';
  const day = (d: Date) => d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'numeric' });
  const time = (d: Date) => d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false });
  const ctx: AnswerContext = {
    me,
    t,
    name: (id) => extras.names[id] ?? '…',
    money: (minor) => formatMoney(minor, extras.currency, language),
    when: (period: Period, allDay: boolean) =>
      allDay
        ? `${day(period.start)}, ${t('assistant.basic.allDay')}`
        : `${day(period.start)}, ${time(period.start)}–${time(period.end)}`,
  };
  return buildBasicAnswer(intent, fetched, ctx);
}
