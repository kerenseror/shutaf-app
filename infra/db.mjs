// Apply neon/migrations/*.sql in order and run neon/tests/rls_and_rules_test.sql, with `pg`
// (no psql needed, works on Windows). Used by neon-setup.mjs; can also run on its own:
//
//   DATABASE_URL=postgresql://... node infra/db.mjs migrate   (or: test, or: migrate test)
//
// Idempotent: applied files are recorded in shutaf_private.schema_migrations (a schema the
// Data API does not expose). Each file runs in its own transaction.
// Baseline: a branch made from production already has the schema but no record table. Then
// the files in BASELINE (applied to production by hand on 13.12 and 18.12) are recorded as
// applied without running them; every later file runs normally.

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { c, fail, ok, REPO, warn } from './lib.mjs';

export const BASELINE = ['20261213000000_init.sql', '20261218000100_hardening.sql'];

const MIGRATIONS = join(REPO, 'neon', 'migrations');
const TEST_FILE = join(REPO, 'neon', 'tests', 'rls_and_rules_test.sql');

function client(databaseUrl) {
  return new pg.Client({ connectionString: databaseUrl, application_name: 'shutaf-infra' });
}

/** @returns {Promise<string[]>} names of the files applied now */
export async function migrate(databaseUrl, { dir = MIGRATIONS, baseline = BASELINE } = {}) {
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  const db = client(databaseUrl);
  await db.connect();
  try {
    const { rows: had } = await db.query(
      `select to_regclass('shutaf_private.schema_migrations') is not null as tracked,
              to_regclass('public.apartments') is not null as has_schema`,
    );
    await db.query(`create schema if not exists shutaf_private;
      revoke all on schema shutaf_private from public;
      create table if not exists shutaf_private.schema_migrations (
        name text primary key,
        applied_at timestamptz not null default now(),
        baseline boolean not null default false
      );
      revoke all on shutaf_private.schema_migrations from public;`);
    if (!had[0].tracked && had[0].has_schema) {
      for (const name of baseline.filter((b) => files.includes(b))) {
        await db.query(
          'insert into shutaf_private.schema_migrations (name, baseline) values ($1, true) on conflict do nothing',
          [name],
        );
        warn(`baseline: ${name} is already in this branch (copied from production), recorded without running`);
      }
    }
    const { rows } = await db.query('select name from shutaf_private.schema_migrations');
    const done = new Set(rows.map((r) => r.name));
    const applied = [];
    for (const name of files) {
      if (done.has(name)) {
        console.log(c.dim(`  = ${name} (already applied)`));
        continue;
      }
      const sql = readFileSync(join(dir, name), 'utf8');
      try {
        await db.query('begin');
        await db.query(sql);
        await db.query('insert into shutaf_private.schema_migrations (name) values ($1)', [name]);
        await db.query('commit');
        ok(`applied ${name}`);
        applied.push(name);
      } catch (e) {
        await db.query('rollback').catch(() => undefined);
        fail(`${name} failed: ${e.message}`);
        throw e;
      }
    }
    return applied;
  } finally {
    await db.end();
  }
}

/** Runs the SQL rule tests. They end with RAISE EXCEPTION 'ALL TESTS PASSED' (which rolls back). */
export async function runTests(databaseUrl, file = TEST_FILE) {
  const db = client(databaseUrl);
  await db.connect();
  try {
    await db.query(readFileSync(file, 'utf8'));
    fail('the tests finished without "ALL TESTS PASSED"');
    return false;
  } catch (e) {
    if (String(e.message).includes('ALL TESTS PASSED')) {
      ok('ALL TESTS PASSED');
      return true;
    }
    fail(`SQL tests failed: ${e.message}`);
    return false;
  } finally {
    await db.end();
  }
}

// CLI
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const url = process.env.DATABASE_URL;
  const actions = process.argv.slice(2);
  if (!url || !actions.length || actions.some((a) => a !== 'migrate' && a !== 'test')) {
    console.error('Usage: DATABASE_URL=postgresql://... node infra/db.mjs migrate|test [test]');
    process.exit(2);
  }
  let good = true;
  try {
    if (actions.includes('migrate')) await migrate(url);
    if (actions.includes('test')) good = await runTests(url);
  } catch {
    good = false;
  }
  process.exit(good ? 0 : 1);
}
