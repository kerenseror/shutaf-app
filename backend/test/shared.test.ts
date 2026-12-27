import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// backend/src/shared/assistant.ts is a COPY of frontend/src/domain/assistant.ts (Railway builds
// backend/ alone, so it can't import ../frontend). Fix a failure with `npm run sync:shared`.
const here = dirname(fileURLToPath(import.meta.url));
const pairs = [['../../frontend/src/domain/assistant.ts', '../src/shared/assistant.ts']];

describe('shared code', () => {
  for (const [source, copy] of pairs) {
    const src = join(here, source);
    it.skipIf(!existsSync(src))(`${copy} is identical to ${source}`, () => {
      const a = readFileSync(src, 'utf8');
      const b = readFileSync(join(here, copy), 'utf8');
      expect(b === a, 'backend copy drifted: run `npm run sync:shared` in backend/').toBe(true);
    });
  }
});
