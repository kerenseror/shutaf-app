import type { AssistantSnapshot } from '../shared/assistant.js';
import type { Db } from './db.js';

// Reads one apartment's data as the server. DATABASE_URL connects as
// neondb_owner, which owns the tables, so RLS does NOT apply here: every query below
// MUST filter by the apartment id, and isActivePartner() MUST pass before loadSnapshot().

/** Same rule as public.is_partner(apt), with the user id from the verified JWT. */
export async function isActivePartner(pool: Db, apartmentId: string, userId: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    `select 1 from public.memberships
      where apartment_id = $1 and user_id = $2::uuid and role = 'partner' and left_at is null`,
    [apartmentId, userId],
  );
  return (rowCount ?? 0) > 0;
}

/** Event times are shown in `tz` (the apartments table has no time zone column yet). */
export async function loadSnapshot(pool: Db, apartmentId: string, userId: string, tz: string): Promise<AssistantSnapshot | null> {
  const [apt, partners, balances, shopping, events, requests, today] = await Promise.all([
    pool.query<{ name: string; currency: string; language: string }>(
      'select name, currency, language from public.apartments where id = $1',
      [apartmentId],
    ),
    // Partners who left are kept so old debts still have a name.
    pool.query<{ id: string; name: string; left: boolean }>(
      `select m.user_id::text as id, coalesce(nullif(p.display_name, ''), '?') as name, m.left_at is not null as left
         from public.memberships m
         left join public.profiles p on p.id = m.user_id
        where m.apartment_id = $1 and m.role = 'partner'
        order by m.joined_at`,
      [apartmentId],
    ),
    pool.query<{ debtor: string; creditor: string; amount_minor: string }>(
      `select debtor::text, creditor::text, amount_minor::text
         from public.pair_balances where apartment_id = $1
        order by amount_minor desc limit 30`,
      [apartmentId],
    ),
    pool.query<{ name: string }>(
      `select name from public.shopping_items
        where apartment_id = $1 and status = 'open'
        order by created_at limit 50`,
      [apartmentId],
    ),
    pool.query<{ type: string; title: string | null; start: string; end: string; all_day: boolean; status: string }>(
      `select type, title, all_day, status,
              to_char(lower(period) at time zone $2, 'YYYY-MM-DD HH24:MI') as start,
              to_char(upper(period) at time zone $2, 'YYYY-MM-DD HH24:MI') as "end"
         from public.events
        where apartment_id = $1 and status in ('pending', 'approved')
          and period && tstzrange(now(), now() + interval '14 days')
        order by lower(period) limit 30`,
      [apartmentId, tz],
    ),
    pool.query<{ category: string; urgency: string; status: string; title: string; visit_at: string | null }>(
      `select category, urgency, status,
              left(split_part(description, E'\\n', 1), 60) as title,
              to_char(visit_at at time zone $2, 'YYYY-MM-DD HH24:MI') as visit_at
         from public.maintenance_requests
        where apartment_id = $1 and status in ('new', 'in_progress')
        order by created_at desc limit 30`,
      [apartmentId, tz],
    ),
    pool.query<{ today: string }>(`select to_char(now() at time zone $1, 'YYYY-MM-DD (Dy)') as today`, [tz]),
  ]);

  const a = apt.rows[0];
  if (!a) return null;
  return {
    apartment: { name: a.name, currency: a.currency, language: a.language === 'en' ? 'en' : 'he' },
    meId: userId,
    partners: partners.rows.map((p) => ({ id: p.id, name: p.left ? `${p.name} (left the apartment)` : p.name })),
    // amount_minor is a bigint sum: read as text, then Number (safe: amounts are far below 2^53).
    balances: balances.rows.map((b) => ({ debtor: b.debtor, creditor: b.creditor, amountMinor: Number(b.amount_minor) })),
    openShopping: shopping.rows.map((s) => s.name),
    events: events.rows.map((e) => ({
      type: e.type,
      title: e.title,
      start: e.start,
      end: e.end,
      allDay: e.all_day,
      status: e.status,
    })),
    requests: requests.rows.map((r) => ({
      category: r.category,
      urgency: r.urgency,
      status: r.status,
      title: r.title,
      visitAt: r.visit_at,
    })),
    today: today.rows[0]?.today ?? new Date().toISOString().slice(0, 10),
  };
}
