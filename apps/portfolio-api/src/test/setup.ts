import { resetAuthTables } from '@server/auth/testing/helpers';
import { closeCache, connectCache } from '@server/core/cache';
import { db, pool } from '@server/core/db/db';
import { clearTestCache, closeTestCache } from '@server/core/testing/cache';
import { sql } from 'drizzle-orm';
import { mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { config } from '../config/index.js';

// Connected before the first test, so every request already goes through the cache as in
// production. Needs Redis on localhost:6379 (`docker compose up -d`).
beforeAll(async () => {
  await connectCache();
});

// Every test starts with an empty database, an empty cache and an empty uploads directory.
beforeEach(async () => {
  await resetAuthTables();
  await clearTestCache();
  await db.execute(
    sql`TRUNCATE portfolio_sections, media, contact_messages, legal_pages, page_view_counts, seo CASCADE`,
  );
  await mkdir(config.uploads.dir, { recursive: true });
  for (const file of await readdir(config.uploads.dir)) {
    await rm(path.join(config.uploads.dir, file));
  }
});

afterAll(async () => {
  await pool.end();
  await closeCache();
  await closeTestCache();
  await rm(config.uploads.dir, { recursive: true, force: true });
});
