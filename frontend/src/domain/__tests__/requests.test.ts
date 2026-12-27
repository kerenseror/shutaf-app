import {
  buildRequestInsert,
  canReply,
  countOpenRequests,
  landlordNextStatuses,
  MAX_REQUEST_DESCRIPTION,
  MAX_REQUEST_MESSAGE,
  normalizeMessage,
  requestTitle,
  sortRequests,
  validateRequestDraft,
} from '../requests';

describe('validateRequestDraft', () => {
  it('needs a category and a description', () => {
    expect(validateRequestDraft({ category: null, urgency: 'normal', description: 'Leak' })).toBe('category');
    expect(validateRequestDraft({ category: 'plumbing', urgency: 'normal', description: '   ' })).toBe('description');
    expect(validateRequestDraft({ category: 'plumbing', urgency: 'urgent', description: 'Leak' })).toBeNull();
  });
  it('rejects a category the schema does not allow', () => {
    expect(validateRequestDraft({ category: 'garden' as never, urgency: 'low', description: 'x' })).toBe('category');
  });
});

describe('buildRequestInsert', () => {
  it('builds the row RLS expects (no opened_by / status: the defaults fill them)', () => {
    expect(buildRequestInsert('apt1', { category: 'electricity', urgency: 'low', description: '  No power \n' })).toEqual({
      apartment_id: 'apt1',
      category: 'electricity',
      urgency: 'low',
      description: 'No power',
    });
  });
  it('caps the description', () => {
    const row = buildRequestInsert('a', { category: 'other', urgency: 'normal', description: 'x'.repeat(2000) });
    expect(row.description).toHaveLength(MAX_REQUEST_DESCRIPTION);
  });
  it('throws without a category', () => {
    expect(() => buildRequestInsert('a', { category: null, urgency: 'normal', description: 'x' })).toThrow();
  });
});

describe('requestTitle', () => {
  it('uses the first non-empty line', () => {
    expect(requestTitle('\n  Boiler broken  \nSince Monday')).toBe('Boiler broken');
  });
  it('shortens long lines', () => {
    const title = requestTitle('a'.repeat(100), 10);
    expect(title).toHaveLength(10);
    expect(title.endsWith('…')).toBe(true);
  });
  it('is empty for an empty description', () => {
    expect(requestTitle('  \n ')).toBe('');
  });
});

describe('status rules', () => {
  it('handled is final', () => {
    expect(landlordNextStatuses('new')).toEqual(['in_progress', 'handled']);
    expect(landlordNextStatuses('in_progress')).toEqual(['handled']);
    expect(landlordNextStatuses('handled')).toEqual([]);
    expect(canReply('in_progress')).toBe(true);
    expect(canReply('handled')).toBe(false);
  });
  it('counts open requests', () => {
    expect(countOpenRequests([{ status: 'new' }, { status: 'handled' }, { status: 'in_progress' }])).toBe(2);
  });
});

describe('normalizeMessage', () => {
  it('trims and refuses empty text', () => {
    expect(normalizeMessage('  hi ')).toBe('hi');
    expect(normalizeMessage('   ')).toBeNull();
    expect(normalizeMessage('y'.repeat(5000))).toHaveLength(MAX_REQUEST_MESSAGE);
  });
});

describe('sortRequests', () => {
  it('puts open requests first, urgent first, then newest', () => {
    const rows = [
      { id: 'a', status: 'handled' as const, urgency: 'urgent' as const, created_at: '2026-12-10 10:00:00+00' },
      { id: 'b', status: 'new' as const, urgency: 'normal' as const, created_at: '2026-12-01T10:00:00+00:00' },
      { id: 'c', status: 'in_progress' as const, urgency: 'urgent' as const, created_at: '2026-11-01T10:00:00+00:00' },
      { id: 'd', status: 'new' as const, urgency: 'normal' as const, created_at: '2026-12-05T10:00:00.123456+00:00' },
      { id: 'e', status: 'handled' as const, urgency: 'low' as const, created_at: '2026-12-12T10:00:00+00:00' },
    ];
    expect(sortRequests(rows).map((r) => r.id)).toEqual(['c', 'd', 'b', 'e', 'a']);
  });
});
