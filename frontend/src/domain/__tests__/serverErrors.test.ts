import { readFileSync } from 'fs';
import { join } from 'path';
import { GENERIC_ERROR_KEY, SERVER_ERROR_MESSAGES, serverErrorKey } from '../serverErrors';

const root = join(__dirname, '..', '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const he = JSON.parse(read('src/lib/i18n/he.json'));
const en = JSON.parse(read('src/lib/i18n/en.json'));
const lookup = (dict: Record<string, unknown>, key: string) =>
  key.split('.').reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), dict);

describe('serverErrorKey', () => {
  it('maps the RPC messages to translation keys', () => {
    expect(serverErrorKey({ message: 'Not a partner in this apartment', code: 'P0001' })).toBe('serverErrors.notPartner');
    expect(serverErrorKey({ message: 'Only the responsible partner can enter this bill' })).toBe('serverErrors.billNotResponsible');
    expect(serverErrorKey({ message: 'This bill already has an amount for this month' })).toBe('serverErrors.billAlreadyEntered');
    expect(serverErrorKey({ message: 'Choose at least one item' })).toBe('shopping.errors.items');
    expect(serverErrorKey({ message: 'Some items are not open items of this apartment' })).toBe('shopping.errors.stale');
    expect(serverErrorKey({ message: 'Invalid status change: in_progress -> new' })).toBe('serverErrors.invalidStatus');
    expect(serverErrorKey({ message: 'A handled request is closed' })).toBe('requests.errors.closed');
    expect(serverErrorKey({ message: 'Not allowed' })).toBe('serverErrors.notAllowed');
  });

  it('falls back to SQLSTATE codes, then network, then the generic message', () => {
    expect(serverErrorKey({ message: 'new row violates row-level security policy for table "shopping_items"', code: '42501' })).toBe(
      'serverErrors.notAllowed',
    );
    expect(serverErrorKey({ message: 'conflicting key value violates exclusion constraint "no_overlap"', code: '23P01' })).toBe(
      'calendar.errors.overlap',
    );
    expect(serverErrorKey({ message: 'duplicate key value', code: '23505' })).toBe('serverErrors.duplicate');
    expect(serverErrorKey({ message: 'TypeError: Network request failed' })).toBe('serverErrors.network');
    expect(serverErrorKey({ message: 'TypeError: Failed to fetch' })).toBe('serverErrors.network');
    expect(serverErrorKey({ message: 'something nobody expected', code: 'XX000' })).toBe(GENERIC_ERROR_KEY);
    expect(serverErrorKey({ message: '' })).toBe(GENERIC_ERROR_KEY);
    expect(serverErrorKey({})).toBe(GENERIC_ERROR_KEY);
    expect(serverErrorKey(null)).toBe(GENERIC_ERROR_KEY);
  });

  it('a message wins over its code (RAISE uses P0001, RLS 42501)', () => {
    expect(serverErrorKey({ message: 'A handled request is closed', code: '42501' })).toBe('requests.errors.closed');
  });

  it('every key it can return exists in both languages', () => {
    const keys = new Set([GENERIC_ERROR_KEY, 'serverErrors.network', 'serverErrors.duplicate', 'serverErrors.invalidData', 'calendar.errors.overlap']);
    for (const [, key] of SERVER_ERROR_MESSAGES) keys.add(key);
    for (const key of keys) {
      expect([key, typeof lookup(he, key)]).toEqual([key, 'string']);
      expect([key, typeof lookup(en, key)]).toEqual([key, 'string']);
    }
  });

  it('knows every RAISE message in the Neon migrations', () => {
    // neon/ stays at the repo root (the DB source of truth), next to frontend/.
    const files = ['../neon/migrations/20261213000000_init.sql', '../neon/migrations/20261218000100_hardening.sql'];
    const raised = files.flatMap((f) => [...read(f).matchAll(/raise exception '((?:[^']|'')+)'/gi)].map((m) => m[1].replace(/''/g, "'")));
    expect(raised.length).toBeGreaterThan(20);
    // A message with % placeholders is matched by its fixed start.
    const unknown = raised.filter((msg) => serverErrorKey({ message: msg.split('%')[0] }) === GENERIC_ERROR_KEY);
    expect(unknown).toEqual([]);
  });
});
