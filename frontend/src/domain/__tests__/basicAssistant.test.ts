import i18next from 'i18next';
import en from '../../lib/i18n/en.json';
import he from '../../lib/i18n/he.json';
import {
  AnswerContext,
  BasicEvent,
  buildBasicAnswer,
  capList,
  dataFor,
  editDistance,
  eventsInWindow,
  eventsWindowRange,
  matchIntent,
  normalizeText,
} from '../basicAssistant';

const intent = (q: string) => matchIntent(q).intent;

describe('normalizeText', () => {
  it('lowercases, strips punctuation and niqqud, collapses spaces', () => {
    expect(normalizeText('  Who OWES   whom?!  ')).toBe('who owes whom');
    expect(normalizeText('מִי חַיָּב לְמִי?')).toBe('מי חיב למי');
    expect(normalizeText('מה-חסר, בקניות...')).toBe('מה חסר בקניות');
    expect(normalizeText('בעה"ב')).toBe('בעה ב');
    expect(normalizeText('מה\u05BEחסר')).toBe('מה חסר');
    expect(normalizeText('')).toBe('');
  });
});

describe('editDistance', () => {
  it('counts single edits and stops early', () => {
    expect(editDistance('shoping', 'shopping')).toBe(1);
    expect(editDistance('calender', 'calendar')).toBe(1);
    expect(editDistance('abc', 'xyz')).toBeGreaterThan(1);
    expect(editDistance('a', 'abcd')).toBeGreaterThan(1);
  });
});

describe('matchIntent', () => {
  it('understands Hebrew phrasings', () => {
    expect(intent('מי חייב למי?')).toBe('balances');
    expect(intent('מִי חַיָּב לְמִי?')).toBe('balances');
    expect(intent('יש פנייה חדשה?')).toBe('requests');
    expect(intent('יש חובות פתוחים בדירה?')).toBe('balances');
    expect(intent('מה המאזן?')).toBe('balances');
    expect(intent('כמה אני חייב?')).toBe('myBalance');
    expect(intent('כמה אני חייבת לדנה')).toBe('myBalance');
    expect(intent('מי חייב לי כסף?')).toBe('myBalance');
    expect(intent('מה חסר בקניות?')).toBe('shopping');
    expect(intent('מה צריך לקנות')).toBe('shopping');
    expect(intent('תראה לי את הרשימה')).toBe('shopping');
    expect(intent('מה מתוכנן השבוע?')).toBe('events');
    expect(intent('יש מסיבה בקרוב?')).toBe('events');
    expect(intent('מתי מגיעים אורחים')).toBe('events');
    expect(intent('מה בלוח השנה')).toBe('events');
    expect(intent('יש פניות פתוחות לבעל הבית?')).toBe('requests');
    expect(intent('מה עם התיקון של הדוד')).toBe('requests');
    expect(intent('דיווחתי על תקלה')).toBe('requests');
    expect(intent('מה ההוצאות האחרונות?')).toBe('recentExpenses');
    expect(intent('מה הוצאנו החודש')).toBe('recentExpenses');
    expect(intent('עזרה')).toBe('help');
    expect(intent('מה אתה יודע לעשות?')).toBe('help');
  });

  it('understands English phrasings', () => {
    expect(intent('Who owes whom?')).toBe('balances');
    expect(intent("What's the balance?")).toBe('balances');
    expect(intent('How much do I owe?')).toBe('myBalance');
    expect(intent('Does anyone owe me money?')).toBe('myBalance');
    expect(intent("What's missing from the shopping list?")).toBe('shopping');
    expect(intent('What do we need to buy')).toBe('shopping');
    expect(intent("What's planned this week?")).toBe('events');
    expect(intent('Any events on the calendar?')).toBe('events');
    expect(intent('Any open landlord requests?')).toBe('requests');
    expect(intent('The sink needs a repair')).toBe('requests');
    expect(intent('What were the latest expenses?')).toBe('recentExpenses');
    expect(intent('How much have we spent')).toBe('recentExpenses');
    expect(intent('fixed bills')).toBe('recentExpenses');
    expect(intent('help')).toBe('help');
    expect(intent('What can you do?')).toBe('help');
  });

  it('tolerates light typos', () => {
    expect(intent('shoping list')).toBe('shopping');
    expect(intent('calender')).toBe('events');
    expect(intent('expences')).toBe('recentExpenses');
    expect(intent('landlrd')).toBe('requests');
    expect(intent('בקשות לתקון')).toBe('requests');
  });

  it('handles mixed languages', () => {
    expect(intent('מה ה-shopping list?')).toBe('shopping');
    expect(intent('who owes למי')).toBe('balances');
  });

  it('picks the best score when several intents match', () => {
    // "השבוע" is a weak time word; "הוצאנו" is a strong expenses word.
    expect(intent('מה הוצאנו השבוע')).toBe('recentExpenses');
    const m = matchIntent('מה הוצאנו השבוע');
    expect(m.scores.events).toBeGreaterThan(0);
  });

  it('routes the follow-up phrasings from review', () => {
    expect(intent('אני צריכה לשלם למישהו?')).toBe('balances');
    expect(intent('Do I need to pay anyone?')).toBe('balances');
    expect(intent('צריך לשלם')).toBe('balances');
    expect(intent('do we need milk?')).toBe('shopping');
    expect(intent('נגמר החלב?')).toBe('shopping');
    expect(intent('צריך חלב')).toBe('shopping');
    expect(intent('מה המצב שלי?')).toBe('myBalance');
    expect(intent('מתי מגיע השרברב?')).toBe('requests');
    expect(intent('החשמלאי בא היום?')).toBe('requests');
    expect(intent('צריך טכנאי למזגן')).toBe('requests');
    expect(intent('אנחנו צריכים חלב?')).toBe('shopping');
    expect(intent('יש חשבונות חדשים?')).toBe('recentExpenses');
    expect(intent('When is the plumber coming?')).toBe('requests');
  });

  it('treats greetings as help', () => {
    expect(intent('שבת שלום')).toBe('help');
    expect(intent('שלום')).toBe('help');
    expect(intent('hi')).toBe('help');
    expect(intent('hey there')).toBe('help');
    // A greeting before a real question doesn't hide it.
    expect(intent('שלום, מה חסר בקניות?')).toBe('shopping');
    expect(intent('hi, who owes whom?')).toBe('balances');
    expect(intent('hi! what is planned this week?')).toBe('events');
  });

  it('matches English keywords as whole words only', () => {
    expect(intent('did the owner reply?')).toBe('requests');
    expect(matchIntent('did the owner reply?').scores.balances).toBeUndefined();
    expect(matchIntent('his').scores.help).toBeUndefined();
    expect(matchIntent('listen').scores.shopping).toBeUndefined();
    expect(matchIntent('weekend').scores.events).toBeUndefined();
    // Simple suffixes still count.
    expect(intent('who owes money')).toBe('balances');
    expect(intent('what is owed')).toBe('balances');
    expect(intent('are we settling up')).toBe('balances');
    expect(intent('any lists')).toBe('shopping');
    expect(intent('buying stuff')).toBe('shopping');
    expect(intent('events')).toBe('events');
    expect(intent('fixed bills')).toBe('recentExpenses');
  });

  it('returns unknown when nothing matches', () => {
    expect(intent('מה מזג האוויר?')).toBe('unknown');
    expect(intent('tell me a joke')).toBe('unknown');
    expect(intent('   ?! ')).toBe('unknown');
    expect(intent('')).toBe('unknown');
  });
});

describe('dataFor', () => {
  it('fetches only what the intent needs', () => {
    expect(dataFor('myBalance')).toBe('balances');
    expect(dataFor('balances')).toBe('balances');
    expect(dataFor('shopping')).toBe('shopping');
    expect(dataFor('events')).toBe('events');
    expect(dataFor('requests')).toBe('requests');
    expect(dataFor('recentExpenses')).toBe('expenses');
    expect(dataFor('help')).toBeNull();
    expect(dataFor('unknown')).toBeNull();
  });
});

describe('eventsWindowRange', () => {
  it('is the [now, now + 7 days) range for the database overlap filter', () => {
    expect(eventsWindowRange(NOW_RANGE)).toBe('[2026-12-18T10:00:00.000Z,2026-12-25T10:00:00.000Z)');
    expect(eventsWindowRange(NOW_RANGE, 1)).toBe('[2026-12-18T10:00:00.000Z,2026-12-19T10:00:00.000Z)');
  });
});
const NOW_RANGE = new Date('2026-12-18T10:00:00Z');

describe('capList', () => {
  it('caps and counts the rest', () => {
    expect(capList([1, 2, 3], 8)).toEqual({ shown: [1, 2, 3], more: 0 });
    expect(capList([1, 2, 3, 4, 5], 2)).toEqual({ shown: [1, 2], more: 3 });
    expect(capList([], 8)).toEqual({ shown: [], more: 0 });
  });
});

// ---------------------------------------------------------------------------
// Answers, with the real translation files
// ---------------------------------------------------------------------------

const i18n = i18next.createInstance();
void i18n.init({
  resources: { he: { translation: he }, en: { translation: en } },
  lng: 'he',
  fallbackLng: false,
  interpolation: { escapeValue: false },
  initImmediate: false,
});

const NAMES: Record<string, string> = { me: 'אורי', dana: 'דנה', yoni: 'יוני', u4: 'רון' };
const NOW = new Date('2026-12-18T10:00:00Z');

function ctx(lng: 'he' | 'en' = 'he'): AnswerContext {
  return {
    me: 'me',
    t: (key, params) => i18n.getFixedT(lng)(key, params) as string,
    name: (id) => NAMES[id] ?? '…',
    money: (minor) => `₪${(minor / 100).toFixed(2)}`,
    when: (p, allDay) => `${p.start.toISOString().slice(5, 10)}${allDay ? ' all-day' : ''}`,
  };
}

const answer = (intentName: Parameters<typeof buildBasicAnswer>[0], fetched: Parameters<typeof buildBasicAnswer>[1], lng: 'he' | 'en' = 'he') =>
  buildBasicAnswer(intentName, fetched, ctx(lng), NOW);

describe('translations', () => {
  it('have the same assistant.basic keys in he and en', () => {
    const base = (o: object) =>
      Object.keys(o)
        .map((k) => k.replace(/_(one|two|many|other)$/, ''))
        .filter((k, i, a) => a.indexOf(k) === i)
        .sort();
    expect(base(he.assistant.basic)).toEqual(base(en.assistant.basic));
    expect(Object.keys(he.assistant.basic.screens).sort()).toEqual(Object.keys(en.assistant.basic.screens).sort());
  });
});

describe('balances answers', () => {
  const pairs = [
    { fromId: 'me', toId: 'dana', amountMinor: 1667 },
    { fromId: 'yoni', toId: 'me', amountMinor: 500 },
    { fromId: 'yoni', toId: 'dana', amountMinor: 2000 },
  ];

  it('lists everyone, mine first, with my bottom line', () => {
    const r = answer('balances', { kind: 'balances', data: { pairs } });
    expect(r.screen).toBe('home');
    const lines = r.text.split('\n');
    expect(lines[0]).toBe('מי חייב למי:');
    expect(lines[1]).toBe('• את/ה חייב/ת לדנה ₪16.67');
    expect(lines[2]).toBe('• יוני חייב/ת לך ₪5.00');
    expect(lines[3]).toBe('• יוני חייב/ת לדנה ₪20.00');
    expect(lines[4]).toBe('בשורה התחתונה את/ה חייב/ת ₪11.67.');
  });

  it('focuses on me for "how much do I owe"', () => {
    const r = answer('myBalance', { kind: 'balances', data: { pairs } }, 'en');
    expect(r.text).toBe('Your debts:\n• You owe דנה ₪16.67\n• יוני owes you ₪5.00\nBottom line: you owe ₪11.67.');
    expect(r.text).not.toContain('₪20.00');
  });

  it('says when I am owed or even', () => {
    expect(answer('myBalance', { kind: 'balances', data: { pairs: [{ fromId: 'dana', toId: 'me', amountMinor: 300 }] } }).text).toContain(
      'בשורה התחתונה חייבים לך ₪3.00.',
    );
    const even = [
      { fromId: 'me', toId: 'dana', amountMinor: 300 },
      { fromId: 'yoni', toId: 'me', amountMinor: 300 },
    ];
    expect(answer('myBalance', { kind: 'balances', data: { pairs: even } }, 'en').text).toContain("Bottom line: you're even.");
  });

  it('has empty states (no emoji)', () => {
    expect(answer('balances', { kind: 'balances', data: { pairs: [] } }).text).toBe('אין חובות פתוחים — כולם מאוזנים.');
    expect(answer('balances', { kind: 'balances', data: { pairs: [{ fromId: 'me', toId: 'dana', amountMinor: 0 }] } }, 'en').text).toBe(
      'No open debts — everyone is settled up.',
    );
    const othersOnly = [{ fromId: 'yoni', toId: 'dana', amountMinor: 100 }];
    expect(answer('myBalance', { kind: 'balances', data: { pairs: othersOnly } }).text).toBe('אין לך חובות פתוחים — את/ה מאוזן/ת.');
    // Others' debts with none of mine: no bottom line about me.
    expect(answer('balances', { kind: 'balances', data: { pairs: othersOnly } }).text).toBe('מי חייב למי:\n• יוני חייב/ת לדנה ₪1.00');
  });

  it('caps a long list', () => {
    const many = Array.from({ length: 11 }, (_, i) => ({ fromId: `x${i}`, toId: 'dana', amountMinor: 100 + i }));
    const lines = answer('balances', { kind: 'balances', data: { pairs: many } }, 'en').text.split('\n');
    expect(lines.filter((l) => l.startsWith('• '))).toHaveLength(8);
    expect(lines[lines.length - 1]).toBe('and 3 more');
  });
});

describe('shopping answers', () => {
  it('lists open items with a plural title', () => {
    expect(answer('shopping', { kind: 'shopping', data: { items: [{ name: 'חלב' }] } }).text).toBe('חסר מוצר אחד ברשימה:\n• חלב');
    const two = answer('shopping', { kind: 'shopping', data: { items: [{ name: 'Milk' }, { name: 'Eggs' }] } }, 'en');
    expect(two).toEqual({ text: '2 items on the shopping list:\n• Milk\n• Eggs', screen: 'shopping' });
    expect(answer('shopping', { kind: 'shopping', data: { items: [{ name: 'חלב' }, { name: 'ביצים' }] } }).text.split('\n')[0]).toBe(
      'חסרים 2 מוצרים ברשימה:',
    );
  });

  it('caps at 8 with "and N more"', () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ name: `item${i}` }));
    const text = answer('shopping', { kind: 'shopping', data: { items } }).text;
    expect(text.split('\n')[0]).toBe('חסרים 12 מוצרים ברשימה:');
    expect(text).toContain('• item7');
    expect(text).not.toContain('item8');
    expect(text.endsWith('ועוד 4')).toBe(true);
  });

  it('has an empty state', () => {
    expect(answer('shopping', { kind: 'shopping', data: { items: [] } }).text).toBe('רשימת הקניות ריקה — לא חסר כלום כרגע.');
    expect(answer('shopping', { kind: 'shopping', data: { items: [{ name: '  ' }] } }, 'en').text).toBe(
      'The shopping list is empty — nothing is missing right now.',
    );
  });
});

describe('events answers', () => {
  const ev = (start: string, end: string, extra: Partial<BasicEvent> = {}): BasicEvent => ({
    type: 'party',
    title: null,
    period: { start: new Date(start), end: new Date(end) },
    all_day: false,
    status: 'approved',
    ...extra,
  });

  it('keeps only active events in the next 7 days, soonest first', () => {
    const events = [
      ev('2026-12-22T18:00:00Z', '2026-12-22T22:00:00Z', { title: 'B' }),
      ev('2026-12-19T18:00:00Z', '2026-12-19T22:00:00Z', { title: 'A' }),
      ev('2026-12-26T18:00:00Z', '2026-12-26T22:00:00Z', { title: 'too far' }),
      ev('2026-12-17T18:00:00Z', '2026-12-17T22:00:00Z', { title: 'past' }),
      ev('2026-12-18T08:00:00Z', '2026-12-18T12:00:00Z', { title: 'now' }),
      ev('2026-12-20T18:00:00Z', '2026-12-20T22:00:00Z', { title: 'rejected', status: 'rejected' }),
    ];
    expect(eventsInWindow(events, NOW).map((e) => e.title)).toEqual(['now', 'A', 'B']);
  });

  it('describes type, title, time and status', () => {
    const events = [
      ev('2026-12-19T18:00:00Z', '2026-12-19T22:00:00Z', { title: 'יום הולדת' }),
      ev('2026-12-21T00:00:00Z', '2026-12-22T00:00:00Z', { type: 'guests', all_day: true, status: 'pending' }),
    ];
    const r = answer('events', { kind: 'events', data: { events } });
    expect(r.screen).toBe('calendar');
    expect(r.text).toBe(
      'יש 2 אירועים ב-7 הימים הקרובים:\n• 12-19 — מסיבה: יום הולדת (מאושר)\n• 12-21 all-day — אירוח אורחים (ממתין לאישור)',
    );
    const one = answer('events', { kind: 'events', data: { events: events.slice(0, 1) } }, 'en');
    expect(one.text.split('\n')[0]).toBe('1 event in the next 7 days:');
  });

  it('has an empty state', () => {
    expect(answer('events', { kind: 'events', data: { events: [] } }).text).toBe('אין אירועים מתוכננים ב-7 הימים הקרובים.');
    expect(answer('events', { kind: 'events', data: { events: [] } }, 'en').text).toBe('Nothing is planned in the next 7 days.');
  });
});

describe('requests answers', () => {
  it('lists open requests, urgent first, by their title', () => {
    const requests = [
      { description: 'המזגן מטפטף\nכבר שבוע', status: 'new', urgency: 'normal' },
      { description: 'הדוד לא עובד', status: 'in_progress', urgency: 'urgent' },
      { description: 'closed one', status: 'handled', urgency: 'urgent' },
    ];
    const r = answer('requests', { kind: 'requests', data: { requests } });
    expect(r.screen).toBe('requests');
    expect(r.text).toBe('יש 2 פניות פתוחות לבעל הדירה:\n• הדוד לא עובד (דחוף, בטיפול)\n• המזגן מטפטף (חדשה)');
  });

  it('has an empty state', () => {
    expect(answer('requests', { kind: 'requests', data: { requests: [] } }, 'en').text).toBe('No open landlord requests.');
  });
});

describe('expenses answers', () => {
  it('lists recent expenses with who paid', () => {
    const expenses = [
      { description: 'פיצה', amount_minor: 12000, payer_id: 'dana' },
      { description: 'Electricity', amount_minor: 45050, payer_id: 'me' },
    ];
    expect(answer('recentExpenses', { kind: 'expenses', data: { expenses } }).text).toBe(
      '2 ההוצאות האחרונות:\n• פיצה: ₪120.00, שילם/ה דנה\n• Electricity: ₪450.50, שילמת',
    );
    const en1 = answer('recentExpenses', { kind: 'expenses', data: { expenses: expenses.slice(1) } }, 'en');
    expect(en1).toEqual({ text: 'The latest expense:\n• Electricity: ₪450.50, paid by you', screen: 'bills' });
  });

  it('has an empty state', () => {
    expect(answer('recentExpenses', { kind: 'expenses', data: { expenses: [] } }).text).toBe('עוד לא נרשמו הוצאות בדירה.');
  });
});

describe('wording fixes', () => {
  it('has "שילמת" without "את/ה" and "Open the home screen" in English', () => {
    expect(he.assistant.basic.expenseLineYou).toBe('{{description}}: {{amount}}, שילמת');
    const t = i18n.getFixedT('en');
    expect(t('assistant.basic.openScreen', { screen: t('assistant.basic.screens.home') })).toBe('Open the home screen');
  });
});

describe('help and unknown', () => {
  it('lists what the assistant can answer and offers the chips', () => {
    const help = answer('help', { kind: null });
    expect(help.suggestions).toBe(true);
    expect(help.screen).toBeUndefined();
    expect(help.text.split('\n')[0]).toBe('אני עוזר בסיסי שעונה מהנתונים של הדירה. אפשר לשאול אותי:');
    expect(help.text.split('\n')).toHaveLength(6);

    const unknown = answer('unknown', { kind: null }, 'en');
    expect(unknown.suggestions).toBe(true);
    expect(unknown.text.startsWith("I didn't understand that.")).toBe(true);
    expect(unknown.text).toContain('• Which landlord requests are still open');
  });

  it('never leaves a translation key in the text', () => {
    for (const lng of ['he', 'en'] as const) {
      for (const text of [
        answer('help', { kind: null }, lng).text,
        answer('balances', { kind: 'balances', data: { pairs: [{ fromId: 'me', toId: 'dana', amountMinor: 1 }] } }, lng).text,
        answer('requests', { kind: 'requests', data: { requests: [{ description: 'x', status: 'new', urgency: 'urgent' }] } }, lng).text,
      ]) {
        expect(text).not.toMatch(/assistant\.|calendar\.|requests\./);
      }
    }
  });
});
