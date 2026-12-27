/**
 * The free "basic assistant" (US-28 without AI): used unless AI mode is on (EXPO_PUBLIC_AI_ASSISTANT).
 * It matches the question to an intent by keywords (Hebrew + English) and answers from the
 * apartment's own data, read by the app under the user's RLS (src/lib/basicAssistant.ts).
 * No server, no model, no cost. It never invents data: every answer is built from the rows given.
 *
 * Pure: no React Native imports. Texts come from `assistant.basic.*` in he.json / en.json
 * through the injected `t`.
 */

import type { Period } from './calendar';
import type { Transfer } from './netting';
import { netPositions } from './netting';
import { requestTitle } from './requests';

// ---------------------------------------------------------------------------
// Intents
// ---------------------------------------------------------------------------

export const BASIC_INTENTS = [
  'myBalance',
  'balances',
  'shopping',
  'events',
  'requests',
  'recentExpenses',
  'help',
] as const;
export type KnownIntent = (typeof BASIC_INTENTS)[number];
export type BasicIntent = KnownIntent | 'unknown';

/** [keyword or phrase, weight]. Phrases (several words) should weigh more than single words. */
type Keyword = readonly [string, number];

/**
 * Keywords per intent, already in normalized form (lowercase, no niqqud, no punctuation).
 * Hebrew words match after up to two prefix letters (ו, ה, ב, ל, מ, ש, כ) and with any suffix;
 * English words match as whole words, allowing only -s/-es/-d/-ed/-ing ("owe" → "owes", "owed",
 * "owing"; never "owner"), so "hi" doesn't match "his" and "list" doesn't match "listen".
 */
export const INTENT_KEYWORDS: Record<KnownIntent, readonly Keyword[]> = {
  myBalance: [
    ['כמה אני חייב', 4],
    ['אני חייב', 3],
    ['חייב לי', 3],
    ['חייבת לי', 3],
    ['חייבים לי', 3],
    ['המאזן שלי', 3],
    ['המצב שלי', 3],
    ['החוב שלי', 3],
    ['החובות שלי', 3],
    ['i owe', 3],
    ['owe me', 3],
    ['owes me', 3],
    ['do i owe', 4],
    ['my balance', 3],
    ['my debt', 3],
  ],
  balances: [
    ['מי חייב', 3],
    ['חייב', 2],
    ['חוב', 2],
    ['מאזן', 2],
    ['יתרה', 2],
    ['לשלם', 2],
    ['להחזיר', 1],
    ['להעביר', 1],
    ['כסף', 1],
    ['owe', 2],
    ['balance', 2],
    ['debt', 2],
    ['settle', 2],
    ['money', 1],
    ['pay', 2],
  ],
  shopping: [
    ['רשימת קניות', 3],
    ['מה חסר', 3],
    ['קניות', 2],
    ['לקנות', 2],
    ['חסר', 2],
    ['סופר', 2],
    ['מצרכים', 2],
    ['נגמר', 2],
    ['צריך', 1],
    ['רשימה', 1],
    ['shopping list', 3],
    ['shopping', 2],
    ['buy', 2],
    ['missing', 2],
    ['grocery', 2],
    ['groceries', 2],
    ['need', 1],
    ['list', 1],
  ],
  events: [
    ['לוח שנה', 3],
    ['לוח השנה', 3],
    ['מה מתוכנן', 3],
    ['אירוע', 2],
    ['מתוכנן', 2],
    ['אורחים', 2],
    ['מסיבה', 2],
    ['יומן', 2],
    ['שבת', 1],
    ['השבוע', 1],
    ['event', 2],
    ['calendar', 2],
    ['planned', 2],
    ['party', 2],
    ['parties', 2],
    ['guest', 2],
    ['schedule', 2],
    ['week', 1],
  ],
  requests: [
    ['בעל הבית', 3],
    ['בעל הדירה', 3],
    ['בעלת הבית', 3],
    ['בעלת הדירה', 3],
    ['תקלה', 2],
    ['תקלות', 2],
    ['פניה', 2],
    ['פניות', 2],
    ['בקשה', 2],
    ['בקשות', 2],
    ['תיקון', 2],
    ['לתקן', 2],
    ['שבור', 2],
    ['נזילה', 2],
    ['שרברב', 2],
    ['אינסטלטור', 2],
    ['חשמלאי', 2],
    ['טכנאי', 2],
    ['repair', 2],
    ['landlord', 2],
    ['owner', 2],
    ['plumber', 2],
    ['electrician', 2],
    ['technician', 2],
    ['reply', 1],
    ['request', 2],
    ['maintenance', 2],
    ['broken', 2],
    ['fix', 1],
    ['leak', 2],
  ],
  recentExpenses: [
    ['מה הוצאנו', 4],
    ['הוצאות', 2],
    ['הוצאה', 2],
    ['הוצאנו', 2],
    ['הוצאתי', 2],
    ['שילמנו', 2],
    ['חשבון', 2],
    ['expense', 2],
    ['spent', 2],
    ['spend', 2],
    ['purchase', 2],
    ['bill', 2],
  ],
  help: [
    ['מה אתה יודע', 4],
    ['מה את יודעת', 4],
    ['מה אפשר לשאול', 4],
    ['what can you', 4],
    ['what do you know', 4],
    ['שבת שלום', 3],
    ['עזרה', 3],
    ['help', 3],
    // Greetings weigh 2: they beat a weak word like "שבת" or "week", but not a real question.
    ['שלום', 2],
    ['היי', 2],
    ['hello', 2],
    ['hi', 2],
    ['hey', 2],
  ],
};

/** Order used to break a tie between equal scores (more specific first). */
const PRIORITY: readonly KnownIntent[] = BASIC_INTENTS;

const FINAL_LETTERS_RE = /[ךםןףץ]/g;
const unfinal = (s: string) => s.replace(FINAL_LETTERS_RE, (c) => FINAL_LETTERS[c]);
const NIQQUD = /[\u0591-\u05C7]/g;
const FINAL_LETTERS: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
const HEBREW = /[\u05D0-\u05EA]/;
const HEBREW_PREFIX = '[ובהלמשכ]{0,2}';
const ENGLISH_SUFFIX = '(?:s|es|d|ed|ing)?';

/**
 * Normalize for matching: lowercase, drop niqqud and punctuation (incl. Hebrew geresh/gershayim
 * and maqaf), collapse spaces. Final letters are kept here; matchForm() evens them out for matching.
 */
export function normalizeText(text: string): string {
  // No String.normalize and no \p{…} classes: keep it safe on Hermes. Niqqud are separate code points.
  return text
    .replace(/[\u05BE\u05C0\u05C3\u05C6]/g, ' ') // maqaf, paseq, sof pasuq, nun hafukha: punctuation
    .replace(NIQQUD, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u00C0-\u024F\u05D0-\u05EA\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Spelling-insensitive form used only for matching: a doubled yod or vav counts as one, so
 * "חייב" matches "חַיָּב" (niqqud spelling) and "פנייה" matches "פניה"; final letters count as
 * regular ones, so "צריך" matches "צריכה" and "חשבון" matches "חשבונות".
 */
const matchForm = (s: string) => unfinal(s.replace(/יי/g, 'י').replace(/וו/g, 'ו'));

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const keywordPatterns = new Map<string, RegExp>();
function keywordPattern(keyword: string): RegExp {
  let re = keywordPatterns.get(keyword);
  if (!re) {
    if (HEBREW.test(keyword)) {
      re = new RegExp(`(?:^| )${HEBREW_PREFIX}${escapeRe(matchForm(keyword))}`);
    } else {
      // A final "e" may drop before -ing ("settle" → "settling", "owe" → "owing").
      const stem = keyword.endsWith('e') ? `(?:${escapeRe(keyword)}|${escapeRe(keyword.slice(0, -1))}(?=ing))` : escapeRe(keyword);
      // Very short words ("hi") take no suffix, so "hi" never matches "his".
      re = new RegExp(`(?:^| )${stem}${keyword.length >= 3 ? ENGLISH_SUFFIX : ''}(?= |$)`);
    }
    keywordPatterns.set(keyword, re);
  }
  return re;
}

/** Levenshtein distance, stopping early once it is over `max`. */
export function editDistance(a: string, b: string, max = 1): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Typo-light: a single word one edit away from a keyword of 5+ letters (after Hebrew prefixes). */
function fuzzyHit(tokens: readonly string[], keyword: string): boolean {
  if (keyword.includes(' ') || keyword.length < 5) return false;
  const k = matchForm(keyword);
  return tokens.some((tok) => {
    const candidates = [tok];
    if (HEBREW.test(keyword)) for (let n = 1; n <= 2 && n < tok.length; n++) candidates.push(tok.slice(n));
    return candidates.some((c) => {
      const w = c;
      // Compare with the same length as the keyword too, so a suffix ("expences" → "expenses") is fine.
      // English allows only a short suffix here, like the exact match does.
      const maxExtra = HEBREW.test(keyword) ? Infinity : 3;
      return (
        editDistance(w, k) <= 1 ||
        (w.length > k.length && w.length - k.length <= maxExtra && editDistance(w.slice(0, k.length), k) <= 1)
      );
    });
  });
}

export interface IntentMatch {
  intent: BasicIntent;
  /** Score per intent that scored above 0 (for tests and debugging). */
  scores: Partial<Record<KnownIntent, number>>;
}

/** Pick the intent of a question. Exact keyword hits count their weight, a typo hit counts 1. */
export function matchIntent(question: string): IntentMatch {
  const text = matchForm(normalizeText(question));
  const scores: Partial<Record<KnownIntent, number>> = {};
  if (!text) return { intent: 'unknown', scores };
  const tokens = text.split(' ');
  for (const intent of BASIC_INTENTS) {
    let score = 0;
    for (const [keyword, weight] of INTENT_KEYWORDS[intent]) {
      if (keywordPattern(keyword).test(text)) score += weight;
      else if (fuzzyHit(tokens, keyword)) score += 1;
    }
    if (score > 0) scores[intent] = score;
  }
  // "How much do I owe" is a balance question about me: it also gets the general balance score,
  // so it beats "balances" whenever one of its phrases matched.
  if (scores.myBalance) scores.myBalance += scores.balances ?? 0;

  let best: BasicIntent = 'unknown';
  let bestScore = 0;
  for (const intent of PRIORITY) {
    const s = scores[intent] ?? 0;
    if (s > bestScore) {
      best = intent;
      bestScore = s;
    }
  }
  return { intent: best, scores };
}

// ---------------------------------------------------------------------------
// Data the answers are built from (fetched by src/lib/basicAssistant.ts)
// ---------------------------------------------------------------------------

export interface BalancesData {
  pairs: Transfer[];
}

export interface ShoppingData {
  items: { name: string }[];
}

export interface BasicEvent {
  type: string;
  title: string | null;
  period: Period;
  all_day: boolean;
  status: string;
}

export interface EventsData {
  events: BasicEvent[];
}

export interface RequestsData {
  requests: { description: string; status: string; urgency: string }[];
}

export interface ExpensesData {
  expenses: { description: string; amount_minor: number; payer_id: string }[];
}

/** Days ahead the "events" answer covers. */
export const EVENTS_WINDOW_DAYS = 7;
/** Longest list in a reply; the rest is summarized as "and N more". */
export const MAX_LIST_ITEMS = 8;
/** How many recent expenses the answer lists. */
export const RECENT_EXPENSES = 8;

/** Events still active (pending or approved) that overlap [now, now + days), soonest first. */
export function eventsInWindow<T extends BasicEvent>(events: readonly T[], now: Date, days = EVENTS_WINDOW_DAYS): T[] {
  const until = now.getTime() + days * 24 * 60 * 60 * 1000;
  return events
    .filter((e) => (e.status === 'pending' || e.status === 'approved') && e.period.end > now && e.period.start.getTime() < until)
    .sort((a, b) => a.period.start.getTime() - b.period.start.getTime());
}

/**
 * The tstzrange literal for the events query: rows whose period overlaps it end after `now`
 * and start before the window ends (PostgREST `ov`, so the filter runs in the database).
 */
export function eventsWindowRange(now: Date, days = EVENTS_WINDOW_DAYS): string {
  const until = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  return `[${now.toISOString()},${until.toISOString()})`;
}

/** The first `max` items and how many were left out. */
export function capList<T>(items: readonly T[], max = MAX_LIST_ITEMS): { shown: T[]; more: number } {
  return { shown: items.slice(0, max), more: Math.max(0, items.length - max) };
}

// ---------------------------------------------------------------------------
// Answers
// ---------------------------------------------------------------------------

export type Translate = (key: string, params?: Record<string, unknown>) => string;

export interface AnswerContext {
  /** The signed-in user's id. */
  me: string;
  t: Translate;
  /** Display name of another user. */
  name: (userId: string) => string;
  /** Money from minor units, in the apartment's currency (formatMoney). */
  money: (minor: number) => string;
  /** When an event happens, e.g. "Thu 24.12, 18:00–22:00" or "Thu 24.12, all day". */
  when: (period: Period, allDay: boolean) => string;
}

/** A screen the reply can offer to open. */
export type BasicScreen = 'home' | 'shopping' | 'calendar' | 'requests' | 'bills';

export interface BasicReply {
  text: string;
  /** "Open screen" button under the reply. */
  screen?: BasicScreen;
  /** Show the example-question chips under the reply (help / unknown). */
  suggestions?: boolean;
}

export const INTENT_SCREEN: Record<KnownIntent, BasicScreen | undefined> = {
  myBalance: 'home',
  balances: 'home',
  shopping: 'shopping',
  events: 'calendar',
  requests: 'requests',
  recentExpenses: 'bills',
  help: undefined,
};

const K = 'assistant.basic';

function list(lines: string[], more: number, t: Translate): string {
  const out = lines.map((l) => `• ${l}`);
  if (more > 0) out.push(t(`${K}.andMore`, { count: more }));
  return out.join('\n');
}

function pairLine(p: Transfer, ctx: AnswerContext): string {
  const amount = ctx.money(p.amountMinor);
  if (p.fromId === ctx.me) return ctx.t(`${K}.youOwe`, { name: ctx.name(p.toId), amount });
  if (p.toId === ctx.me) return ctx.t(`${K}.owesYou`, { name: ctx.name(p.fromId), amount });
  return ctx.t(`${K}.owes`, { from: ctx.name(p.fromId), to: ctx.name(p.toId), amount });
}

function myBottomLine(pairs: Transfer[], ctx: AnswerContext): string | null {
  if (!pairs.some((p) => p.fromId === ctx.me || p.toId === ctx.me)) return null;
  const net = netPositions(pairs)[ctx.me] ?? 0;
  if (net > 0) return ctx.t(`${K}.netOwedToYou`, { amount: ctx.money(net) });
  if (net < 0) return ctx.t(`${K}.netYouOwe`, { amount: ctx.money(-net) });
  return ctx.t(`${K}.netEven`);
}

export function answerBalances(data: BalancesData, ctx: AnswerContext, meOnly: boolean): BasicReply {
  const open = data.pairs.filter((p) => p.amountMinor > 0 && p.fromId !== p.toId);
  const mineFirst = (p: Transfer) => (p.fromId === ctx.me || p.toId === ctx.me ? 0 : 1);
  const relevant = (meOnly ? open.filter((p) => mineFirst(p) === 0) : open)
    .slice()
    .sort((a, b) => mineFirst(a) - mineFirst(b) || b.amountMinor - a.amountMinor);
  const screen: BasicScreen = 'home';
  if (relevant.length === 0) {
    return { text: ctx.t(meOnly ? `${K}.balancesNoneMine` : `${K}.balancesNone`), screen };
  }
  const { shown, more } = capList(relevant);
  const parts = [
    ctx.t(meOnly ? `${K}.balancesMineTitle` : `${K}.balancesTitle`),
    list(shown.map((p) => pairLine(p, ctx)), more, ctx.t),
  ];
  const bottom = myBottomLine(open, ctx);
  if (bottom) parts.push(bottom);
  return { text: parts.join('\n'), screen };
}

export function answerShopping(data: ShoppingData, ctx: AnswerContext): BasicReply {
  const items = data.items.map((i) => i.name.trim()).filter(Boolean);
  if (items.length === 0) return { text: ctx.t(`${K}.shoppingNone`), screen: 'shopping' };
  const { shown, more } = capList(items);
  return {
    text: [ctx.t(`${K}.shoppingTitle`, { count: items.length }), list(shown, more, ctx.t)].join('\n'),
    screen: 'shopping',
  };
}

export function answerEvents(data: EventsData, ctx: AnswerContext, now: Date): BasicReply {
  const events = eventsInWindow(data.events, now);
  if (events.length === 0) return { text: ctx.t(`${K}.eventsNone`, { days: EVENTS_WINDOW_DAYS }), screen: 'calendar' };
  const { shown, more } = capList(events);
  const lines = shown.map((e) => {
    const type = ctx.t(`calendar.types.${e.type}`);
    const what = e.title?.trim() ? ctx.t(`${K}.eventWithTitle`, { type, title: e.title.trim() }) : type;
    const status = ctx.t(e.status === 'approved' ? `${K}.eventApproved` : `${K}.eventPending`);
    return ctx.t(`${K}.eventLine`, { when: ctx.when(e.period, e.all_day), what, status });
  });
  return {
    text: [ctx.t(`${K}.eventsTitle`, { count: events.length, days: EVENTS_WINDOW_DAYS }), list(lines, more, ctx.t)].join('\n'),
    screen: 'calendar',
  };
}

export function answerRequests(data: RequestsData, ctx: AnswerContext): BasicReply {
  const open = data.requests.filter((r) => r.status !== 'handled');
  if (open.length === 0) return { text: ctx.t(`${K}.requestsNone`), screen: 'requests' };
  // Urgent first; otherwise keep the order given (newest first).
  const sorted = open
    .map((r, i) => ({ r, i }))
    .sort((a, b) => Number(b.r.urgency === 'urgent') - Number(a.r.urgency === 'urgent') || a.i - b.i)
    .map(({ r }) => r);
  const { shown, more } = capList(sorted);
  const lines = shown.map((r) =>
    ctx.t(r.urgency === 'urgent' ? `${K}.requestLineUrgent` : `${K}.requestLine`, {
      title: requestTitle(r.description) || '…',
      status: ctx.t(`requests.status.${r.status}`),
    }),
  );
  return {
    text: [ctx.t(`${K}.requestsTitle`, { count: open.length }), list(lines, more, ctx.t)].join('\n'),
    screen: 'requests',
  };
}

export function answerExpenses(data: ExpensesData, ctx: AnswerContext): BasicReply {
  const rows = data.expenses.slice(0, RECENT_EXPENSES);
  if (rows.length === 0) return { text: ctx.t(`${K}.expensesNone`), screen: 'bills' };
  const lines = rows.map((e) =>
    ctx.t(e.payer_id === ctx.me ? `${K}.expenseLineYou` : `${K}.expenseLine`, {
      description: e.description.trim() || '…',
      amount: ctx.money(e.amount_minor),
      name: ctx.name(e.payer_id),
    }),
  );
  return {
    text: [ctx.t(`${K}.expensesTitle`, { count: rows.length }), list(lines, 0, ctx.t)].join('\n'),
    screen: 'bills',
  };
}

const TOPICS = ['topicBalances', 'topicShopping', 'topicEvents', 'topicRequests', 'topicExpenses'] as const;

export function answerHelp(ctx: AnswerContext, understood: boolean): BasicReply {
  return {
    text: [
      ctx.t(understood ? `${K}.helpTitle` : `${K}.unknownTitle`),
      list(TOPICS.map((k) => ctx.t(`${K}.${k}`)), 0, ctx.t),
    ].join('\n'),
    suggestions: true,
  };
}

/** Which data an intent needs (so the app fetches only that). */
export type BasicDataKind = 'balances' | 'shopping' | 'events' | 'requests' | 'expenses' | null;

export function dataFor(intent: BasicIntent): BasicDataKind {
  switch (intent) {
    case 'myBalance':
    case 'balances':
      return 'balances';
    case 'shopping':
      return 'shopping';
    case 'events':
      return 'events';
    case 'requests':
      return 'requests';
    case 'recentExpenses':
      return 'expenses';
    default:
      return null;
  }
}

export type BasicData =
  | { kind: 'balances'; data: BalancesData }
  | { kind: 'shopping'; data: ShoppingData }
  | { kind: 'events'; data: EventsData }
  | { kind: 'requests'; data: RequestsData }
  | { kind: 'expenses'; data: ExpensesData }
  | { kind: null };

/** Build the reply for an intent from the data fetched for it. */
export function buildBasicAnswer(intent: BasicIntent, fetched: BasicData, ctx: AnswerContext, now: Date = new Date()): BasicReply {
  switch (fetched.kind) {
    case 'balances':
      return answerBalances(fetched.data, ctx, intent === 'myBalance');
    case 'shopping':
      return answerShopping(fetched.data, ctx);
    case 'events':
      return answerEvents(fetched.data, ctx, now);
    case 'requests':
      return answerRequests(fetched.data, ctx);
    case 'expenses':
      return answerExpenses(fetched.data, ctx);
    default:
      return answerHelp(ctx, intent === 'help');
  }
}
