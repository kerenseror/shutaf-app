import { buildAddExpenseArgs, ExpenseDraft, monthStart, myShare, parseAmount, parseDbTimestamp, validateExpense } from '../expenses';

const partners = ['b', 'a', 'c'];
const draft = (over: Partial<ExpenseDraft> = {}): ExpenseDraft => ({
  description: 'Pizza',
  amountText: '90',
  payerId: 'a',
  split: 'split',
  participantIds: ['a', 'b', 'c'],
  categoryId: null,
  ...over,
});

describe('parseAmount', () => {
  it('parses whole and decimal amounts', () => {
    expect(parseAmount('12')).toBe(1200);
    expect(parseAmount(' 12.5 ')).toBe(1250);
    expect(parseAmount('1,234.50')).toBe(123450);
  });
  it('accepts a decimal comma', () => {
    expect(parseAmount('12,5')).toBe(1250);
    expect(parseAmount('12,50')).toBe(1250);
  });
  it('rejects empty, zero, negative and garbage', () => {
    for (const bad of ['', '0', '0.00', '-5', 'abc', '1.234', '12..5']) expect(parseAmount(bad)).toBeNull();
  });
});

describe('validateExpense', () => {
  it('accepts a valid draft', () => {
    expect(validateExpense(draft(), partners)).toBeNull();
  });
  it('needs a description', () => {
    expect(validateExpense(draft({ description: '   ' }), partners)).toBe('description');
  });
  it('needs a positive amount', () => {
    expect(validateExpense(draft({ amountText: '0' }), partners)).toBe('amount');
    expect(validateExpense(draft({ amountText: '' }), partners)).toBe('amount');
  });
  it('needs an active partner as payer', () => {
    expect(validateExpense(draft({ payerId: 'z' }), partners)).toBe('payer');
  });
  it('needs at least one active participant when splitting', () => {
    expect(validateExpense(draft({ participantIds: [] }), partners)).toBe('participants');
    expect(validateExpense(draft({ participantIds: ['gone'] }), partners)).toBe('participants');
  });
  it('does not need participants for open-to-join or a shared category', () => {
    expect(validateExpense(draft({ split: 'opt_in', participantIds: [] }), partners)).toBeNull();
    expect(validateExpense(draft({ categoryId: 'cat', participantIds: [] }), partners)).toBeNull();
  });
});

describe('buildAddExpenseArgs', () => {
  it('uses share_mode all when everyone takes part', () => {
    expect(buildAddExpenseArgs('apt', draft({ description: ' Pizza ' }), partners)).toEqual({
      apt: 'apt',
      description: 'Pizza',
      amount_minor: 9000,
      kind: 'spontaneous',
      share_mode: 'all',
      participant_ids: null,
      category_id: null,
      payer_id: 'a',
    });
  });
  it('uses selected with a sorted, de-duplicated subset', () => {
    const args = buildAddExpenseArgs('apt', draft({ participantIds: ['c', 'a', 'c', 'gone'] }), partners);
    expect(args.share_mode).toBe('selected');
    expect(args.participant_ids).toEqual(['a', 'c']);
  });
  it('lets the payer pay for others without taking part', () => {
    const args = buildAddExpenseArgs('apt', draft({ payerId: 'a', participantIds: ['b'] }), partners);
    expect(args).toMatchObject({ share_mode: 'selected', participant_ids: ['b'], payer_id: 'a' });
  });
  it('uses opt_in for open-to-join', () => {
    const args = buildAddExpenseArgs('apt', draft({ split: 'opt_in' }), partners);
    expect(args).toMatchObject({ share_mode: 'opt_in', participant_ids: null, category_id: null });
  });
  it('a shared category forces all', () => {
    const args = buildAddExpenseArgs('apt', draft({ categoryId: 'cat', split: 'opt_in', participantIds: ['b'] }), partners);
    expect(args).toMatchObject({ share_mode: 'all', participant_ids: null, category_id: 'cat' });
  });
  it('throws on an invalid draft', () => {
    expect(() => buildAddExpenseArgs('apt', draft({ amountText: '-1' }), partners)).toThrow();
  });
});

describe('monthStart', () => {
  it('formats the first day of the month', () => {
    expect(monthStart(new Date(2026, 11, 18))).toBe('2026-12-01');
    expect(monthStart(new Date(2027, 0, 31))).toBe('2027-01-01');
  });
});

describe('myShare', () => {
  it('finds my share, or null', () => {
    const shares = [
      { user_id: 'a', share_minor: '3000' },
      { user_id: 'b', share_minor: 3000 },
    ];
    expect(myShare(shares, 'a')).toBe(3000);
    expect(myShare(shares, 'z')).toBeNull();
  });
});

describe('parseDbTimestamp', () => {
  it('reads PostgREST timestamps with microseconds and short offsets', () => {
    expect(parseDbTimestamp('2026-12-18T10:05:00.123456+00:00')?.toISOString()).toBe('2026-12-18T10:05:00.123Z');
    expect(parseDbTimestamp('2026-12-18 12:05:00+02')?.toISOString()).toBe('2026-12-18T10:05:00.000Z');
  });
  it('returns null for garbage', () => {
    expect(parseDbTimestamp('not a date')).toBeNull();
  });
});
