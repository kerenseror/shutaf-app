import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { defaultAssistantDeps, handleAssistant, type AssistantDeps } from './assistant/handler.js';
import { proxyAuth } from './authProxy.js';
import type { Config } from './config.js';

/**
 * The Shutaf backend (Railway service `backend`):
 *   GET  /health          → { ok, env, commit }
 *   ALL  /api/auth/*      → Neon Auth same-origin proxy for the web app (src/authProxy.ts)
 *   POST /api/assistant   → the AI assistant (src/assistant/handler.ts)
 * The web app reaches it through the frontend server (same origin, /api/* is forwarded);
 * the phone app calls /api/assistant on the backend's public domain.
 */
export function createApp(config: Config, deps: AssistantDeps = defaultAssistantDeps(config)) {
  const app = new Hono();

  // CORS only matters for browsers calling the backend's own domain directly. The web app
  // normally goes through the frontend server (same origin), and the phone app sends no Origin.
  // No credentials: the auth cookie is never meant to be sent cross-site.
  app.use(
    '*',
    cors({
      origin: (origin) => (config.corsOrigins.includes(origin) ? origin : null),
      allowMethods: ['GET', 'POST', 'OPTIONS'],
      allowHeaders: ['authorization', 'content-type'],
      exposeHeaders: ['x-ratelimit-remaining', 'retry-after'],
      maxAge: 600,
    }),
  );

  app.get('/health', (c) => c.json({ ok: true, env: config.env, commit: config.commit }));

  app.all('/api/auth/*', (c) => proxyAuth(c.req.raw, config));

  app.post('/api/assistant', (c) => handleAssistant(c.req.raw, config, deps));
  app.all('/api/assistant', (c) => c.json({ error: 'method_not_allowed', message: 'Use POST' }, 405));

  app.notFound((c) => c.json({ error: 'not_found', message: 'No such route' }, 404));
  app.onError((err, c) => {
    console.error('backend: unhandled error', err);
    return c.json({ error: 'server_error', message: 'Something went wrong' }, 500);
  });
  return app;
}
