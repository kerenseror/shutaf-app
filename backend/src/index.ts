import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { readConfig } from './config.js';

const config = readConfig();
const app = createApp(config);

// No hostname = Node's default: all IPv6 and IPv4 addresses ("::") when the machine has IPv6,
// else 0.0.0.0. Railway's private network (backend.railway.internal) may resolve to IPv6.
// HOST overrides it (e.g. HOST=127.0.0.1 to keep a local backend private).
const server = serve({ fetch: app.fetch, port: config.port, hostname: process.env.HOST || undefined }, (info) => {
  console.log(
    `shutaf-backend listening on port ${info.port} (env ${config.env}; auth proxy ${config.neonAuthUrl ? 'on' : 'OFF: set NEON_AUTH_URL'}; assistant ${config.ai ? config.ai.kind : 'not configured'})`,
  );
});

const shutdown = () => server.close(() => process.exit(0));
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
