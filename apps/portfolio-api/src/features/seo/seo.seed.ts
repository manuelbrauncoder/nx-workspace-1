import { seoInputSchema } from '@portfolio/contracts/seo';
import { parse } from '@server/core/validate';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { uploadSeedImages } from '../media/media.seed.js';
import { saveSeo, seoExists } from './seo.service.js';

/**
 * Saves the SEO settings from `<dir>/seo.json` unless they exist; the image file is relative to
 * `dir`. Returns whether it saved them, so it is safe to run again.
 */
export async function seedSeo(dir: string): Promise<boolean> {
  if (await seoExists()) return false;
  const seed: unknown = JSON.parse(await readFile(path.join(dir, 'seo.json'), 'utf8'));
  await saveSeo(parse(seoInputSchema, await uploadSeedImages(seed, dir)));
  return true;
}
