import { MAX_DESCRIPTION } from '../expenses';
import {
  buildCompleteShoppingArgs,
  FinishDraft,
  findOpenDuplicate,
  MAX_ITEM_NAME,
  normalizeItemName,
  shoppingDescription,
  validateFinish,
} from '../shopping';

const open = [
  { id: 'i1', name: 'Milk' },
  { id: 'i2', name: 'Bread' },
  { id: 'i3', name: 'Toilet paper' },
];
const draft = (over: Partial<FinishDraft> = {}): FinishDraft => ({
  itemIds: ['i1', 'i2'],
  totalText: '42.50',
  split: 'all',
  ...over,
});

describe('normalizeItemName', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeItemName('  dish   soap ')).toBe('dish soap');
    expect(normalizeItemName('חלב\n3%')).toBe('חלב 3%');
  });
  it('rejects empty names', () => {
    expect(normalizeItemName('')).toBeNull();
    expect(normalizeItemName('   \n ')).toBeNull();
  });
  it('caps the length', () => {
    expect(normalizeItemName('x'.repeat(100))).toHaveLength(MAX_ITEM_NAME);
  });
});

describe('findOpenDuplicate', () => {
  it('matches ignoring case and spacing', () => {
    expect(findOpenDuplicate('  milk ', open)).toEqual(open[0]);
    expect(findOpenDuplicate('toilet   PAPER', open)).toEqual(open[2]);
  });
  it('returns null when there is no match or no name', () => {
    expect(findOpenDuplicate('eggs', open)).toBeNull();
    expect(findOpenDuplicate('  ', open)).toBeNull();
  });
});

describe('validateFinish', () => {
  const ids = open.map((i) => i.id);
  it('accepts a valid draft', () => {
    expect(validateFinish(draft(), ids)).toBeNull();
  });
  it('needs at least one open item', () => {
    expect(validateFinish(draft({ itemIds: [] }), ids)).toBe('items');
    expect(validateFinish(draft({ itemIds: ['gone'] }), ids)).toBe('items');
  });
  it('needs a positive total', () => {
    expect(validateFinish(draft({ totalText: '' }), ids)).toBe('amount');
    expect(validateFinish(draft({ totalText: '0' }), ids)).toBe('amount');
    expect(validateFinish(draft({ totalText: 'abc' }), ids)).toBe('amount');
  });
});

describe('shoppingDescription', () => {
  it('lists the item names after the prefix', () => {
    expect(shoppingDescription('Shopping', ['Milk', 'Bread'])).toBe('Shopping: Milk, Bread');
  });
  it('falls back to the prefix', () => {
    expect(shoppingDescription('קניות', [])).toBe('קניות');
  });
  it('never exceeds MAX_DESCRIPTION', () => {
    const d = shoppingDescription('Shopping', Array.from({ length: 30 }, (_, i) => `item ${i}`));
    expect(d.length).toBeLessThanOrEqual(MAX_DESCRIPTION);
    expect(d.endsWith('…')).toBe(true);
  });
});

describe('buildCompleteShoppingArgs', () => {
  it('builds the RPC arguments with exactly the SQL parameter names', () => {
    expect(buildCompleteShoppingArgs('apt', draft({ split: 'opt_in' }), open, 'Shopping')).toEqual({
      apt: 'apt',
      item_ids: ['i1', 'i2'],
      total_minor: 4250,
      share_mode: 'opt_in',
      description: 'Shopping: Milk, Bread',
    });
  });
  it('drops items that are no longer open and duplicates', () => {
    const args = buildCompleteShoppingArgs('apt', draft({ itemIds: ['i2', 'gone', 'i2'] }), open, 'S');
    expect(args.item_ids).toEqual(['i2']);
    expect(args.description).toBe('S: Bread');
  });
  it('throws on an invalid draft', () => {
    expect(() => buildCompleteShoppingArgs('apt', draft({ totalText: '' }), open, 'S')).toThrow();
  });
});
