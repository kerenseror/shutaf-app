import { ActiveMembership, pickStartMembership, sortForSwitcher } from '../apartments';

// Newest first, as app/index.tsx loads them.
const ms: ActiveMembership[] = [
  { apartmentId: 'L1', role: 'landlord', joinedAt: '2026-12-10', name: 'Tower' },
  { apartmentId: 'P2', role: 'partner', joinedAt: '2026-12-05', name: 'Rehavia' },
  { apartmentId: 'P1', role: 'partner', joinedAt: '2026-11-01', name: 'Florentin' },
];

describe('pickStartMembership', () => {
  it('returns to the remembered apartment', () => {
    expect(pickStartMembership(ms, 'P1')).toEqual({ kind: 'partner', membership: ms[2] });
    expect(pickStartMembership(ms, 'L1')).toEqual({ kind: 'landlord' });
  });
  it('falls back to the latest partner apartment when the remembered one is gone', () => {
    expect(pickStartMembership(ms, 'LEFT')).toEqual({ kind: 'partner', membership: ms[1] });
    expect(pickStartMembership(ms, null)).toEqual({ kind: 'partner', membership: ms[1] });
  });
  it('landlord only, or nothing', () => {
    expect(pickStartMembership([ms[0]], null)).toEqual({ kind: 'landlord' });
    expect(pickStartMembership([], 'P1')).toEqual({ kind: 'none' });
  });
});

it('sortForSwitcher puts partner apartments first, by name', () => {
  expect(sortForSwitcher(ms, 'en').map((m) => m.apartmentId)).toEqual(['P1', 'P2', 'L1']);
});
