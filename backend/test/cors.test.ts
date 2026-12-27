import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { config } from './helpers.js';

const noDeps = { db: null, verifyToken: null, askAi: null };
const app = createApp(config({ CORS_ORIGINS: 'https://shutaf.up.railway.app, http://localhost:8081/' }), noDeps);

describe('CORS', () => {
  it('echoes an allowed origin (list is trimmed, trailing slash ignored)', async () => {
    for (const origin of ['https://shutaf.up.railway.app', 'http://localhost:8081']) {
      const res = await app.request('/health', { headers: { Origin: origin } });
      expect(res.headers.get('access-control-allow-origin')).toBe(origin);
      expect(res.headers.get('access-control-allow-credentials')).toBeNull();
    }
  });

  it('gives no CORS header to other origins', async () => {
    const res = await app.request('/health', { headers: { Origin: 'https://evil.example' } });
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('answers the preflight for the assistant', async () => {
    const res = await app.request('/api/assistant', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://shutaf.up.railway.app',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization, content-type',
      },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe('https://shutaf.up.railway.app');
    expect(res.headers.get('access-control-allow-headers')).toContain('authorization');
  });

  it('no CORS_ORIGINS = nobody', async () => {
    const res = await createApp(config(), noDeps).request('/health', { headers: { Origin: 'http://localhost:8081' } });
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });
});
