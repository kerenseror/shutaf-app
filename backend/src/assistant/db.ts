import pg from 'pg';

/** The part of pg.Pool the assistant uses (tests pass a fake). */
export interface Db {
  query<R extends pg.QueryResultRow = pg.QueryResultRow>(text: string, values?: unknown[]): Promise<pg.QueryResult<R>>;
}

export function createPool(databaseUrl: string): Db {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 5 });
  pool.on('error', (err) => console.error('assistant: idle Postgres client error', err));
  return pool;
}
