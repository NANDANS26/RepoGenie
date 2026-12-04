/**
 * Vitest Global Setup
 * Isolates all test cache writes away from production .repogenie_cache/.
 */

import { mkdirSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const isolatedTestCache = join(tmpdir(), `repogenie-test-cache-${process.pid}`);
mkdirSync(isolatedTestCache, { recursive: true });
process.env.REPOGENIE_CACHE_DIR = isolatedTestCache;
