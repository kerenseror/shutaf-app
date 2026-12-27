// Copies the pure modules the backend shares with the app from frontend/ into backend/src/shared/.
// Railway builds the backend from backend/ only, so it can't import ../frontend at build time.
// Run after editing frontend/src/domain/assistant.ts: `npm run sync:shared` (in backend/).
import { copyFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const SHARED = [['../../frontend/src/domain/assistant.ts', '../src/shared/assistant.ts']];

for (const [from, to] of SHARED) {
  const src = join(here, from);
  if (!existsSync(src)) {
    console.error(`sync:shared: ${src} not found (run this from a full checkout of the repo)`);
    process.exit(1);
  }
  copyFileSync(src, join(here, to));
  console.log(`sync:shared: ${from} -> ${to}`);
}
