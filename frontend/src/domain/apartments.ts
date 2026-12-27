/**
 * Choosing which apartment to open (a user can be a partner in several apartments
 * and a landlord of others, spec §2). Used by app/index.tsx and the apartment switcher.
 */

export type MembershipRole = 'partner' | 'landlord';

export interface ActiveMembership {
  apartmentId: string;
  role: MembershipRole;
  /** Newest first is how app/index.tsx loads them (joined_at desc). */
  joinedAt: string;
  name?: string;
}

export type StartChoice<M extends ActiveMembership = ActiveMembership> =
  | { kind: 'partner'; membership: M }
  | { kind: 'landlord' }
  | { kind: 'none' };

/**
 * Where the app opens:
 * 1. the apartment the user chose last on this device, if they still belong to it;
 * 2. otherwise the most recently joined partner apartment (input order, newest first);
 * 3. otherwise the landlord area if they are a landlord anywhere;
 * 4. otherwise nowhere (onboarding).
 */
export function pickStartMembership<M extends ActiveMembership>(memberships: M[], rememberedId: string | null): StartChoice<M> {
  const remembered = rememberedId ? memberships.find((m) => m.apartmentId === rememberedId) : undefined;
  if (remembered) return remembered.role === 'partner' ? { kind: 'partner', membership: remembered } : { kind: 'landlord' };
  const partner = memberships.find((m) => m.role === 'partner');
  if (partner) return { kind: 'partner', membership: partner };
  if (memberships.some((m) => m.role === 'landlord')) return { kind: 'landlord' };
  return { kind: 'none' };
}

/** Switcher order: partner apartments first, then landlord ones; by name within each group. */
export function sortForSwitcher<M extends ActiveMembership>(memberships: M[], locale?: string): M[] {
  const rank = (m: M) => (m.role === 'partner' ? 0 : 1);
  return [...memberships].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.name ?? '').localeCompare(b.name ?? '', locale) ||
      a.apartmentId.localeCompare(b.apartmentId),
  );
}
