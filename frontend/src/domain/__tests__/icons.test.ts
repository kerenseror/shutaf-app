import { expenseIcon, productEmoji, suggestProducts } from '../icons';

describe('productEmoji', () => {
  it('finds a picture from the name', () => {
    expect(productEmoji('חלב 3%')).toBe('🥛');
    expect(productEmoji('נייר טואלט')).toBe('🧻');
    expect(productEmoji('סבון כלים')).toBe('🧴');
    expect(productEmoji('Eggs')).toBe('🥚');
  });
  it('falls back to a bag', () => {
    expect(productEmoji('משהו אחר')).toBe('🛍️');
  });
});

describe('expenseIcon', () => {
  it('matches bills and common expenses', () => {
    expect(expenseIcon('חשמל')).toBe('flash-outline');
    expect(expenseIcon('ארנונה')).toBe('business-outline');
    expect(expenseIcon('ועד בית')).toBe('key-outline');
    expect(expenseIcon('קנייה בסופר')).toBe('cart-outline');
    expect(expenseIcon('פיצה')).toBe('pizza-outline');
    expect(expenseIcon('אינסטלטור')).toBe('construct-outline');
  });
  it('falls back to a receipt', () => {
    expect(expenseIcon('מתנה')).toBe('receipt-outline');
  });
});

describe('suggestProducts', () => {
  it('suggests bought items first, then common ones, without what is on the list', () => {
    expect(suggestProducts(['חלב', ' קפה '], ['קפה', 'לחם', 'לחם'], ['קפה', 'אורז', 'פסטה'], 3)).toEqual([
      'לחם',
      'אורז',
      'פסטה',
    ]);
  });
});
