import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { config } from './helpers.js';

const noDeps = { db: null, verifyToken: null, askAi: null };

describe('GET /health', () => {
  it('answers ok with env and commit from Railway', async () => {
    const app = createApp(config({ RAILWAY_ENVIRONMENT_NAME: 'dev', RAILWAY_GIT_COMMIT_SHA: 'abc123' }), noDeps);
    const res = await app.request('/health');
    expect(res.status).toBe(200);
    expect((await res.json()) as any).toEqual({ ok: true, env: 'dev', commit: 'abc123' });
  });

  it('defaults to env "local" and commit null', async () => {
    const res = await createApp(config(), noDeps).request('/health');
    expect((await res.json()) as any).toEqual({ ok: true, env: 'local', commit: null });
  });

  it('unknown routes are JSON 404', async () => {
    const res = await createApp(config(), noDeps).request('/nope');
    expect(res.status).toBe(404);
    expect(((await res.json()) as any).error).toBe('not_found');
  });
});
