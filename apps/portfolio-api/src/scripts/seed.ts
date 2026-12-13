import { closeCache, connectCache } from '@server/core/cache';
import { pool } from '@server/core/db/db';
import { HttpError } from '@server/core/errors';
import { seedLegal } from '../features/legal/legal.seed.js';
import { seedPortfolio } from '../features/portfolio/portfolio.seed.js';
import { seedSeo } from '../features/seo/seo.seed.js';

// Fills the portfolio sections, legal pages and SEO settings that do not exist yet. Run from the
// project root (or /app in the container), optionally with another seed directory as the first
// argument.
const dir = process.argv[2] ?? 'seed';

try {
  // createSection() invalidates the cached start page of a running API, Redis must be connected
  await connectCache();
  const created = [
    ...(await seedPortfolio(dir)),
    ...(await seedLegal(dir)),
    ...((await seedSeo(dir)) ? ['seo'] : []),
  ];
  console.log(
    created.length > 0 ? `Created: ${created.join(', ')}` : 'Nothing to seed, everything exists',
  );
} catch (error) {
  console.error('Seeding failed:', error instanceof HttpError ? error.message : error);
  if (error instanceof HttpError && error.details) console.error(error.details);
  process.exitCode = 1;
} finally {
  // the open connection to Redis would keep the script alive
  await Promise.all([pool.end(), closeCache()]);
}
