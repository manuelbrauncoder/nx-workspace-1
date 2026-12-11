import { type SectionKey, sectionInputSchemas, sectionKeys } from '@portfolio/contracts/portfolio';
import { parse } from '@server/core/validate';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { uploadSeedImages } from '../media/media.seed.js';
import { createSection, sectionExists } from './portfolio.service.js';

/**
 * Creates every section that does not exist yet from `<dir>/portfolio.json`; image files are
 * relative to `dir`. Existing sections are left alone, so it is safe to run again.
 */
export async function seedPortfolio(dir: string): Promise<SectionKey[]> {
  const seed = JSON.parse(await readFile(path.join(dir, 'portfolio.json'), 'utf8')) as Record<
    string,
    unknown
  >;

  const created: SectionKey[] = [];
  for (const key of sectionKeys) {
    if (!(key in seed) || (await sectionExists(key))) continue;
    const input = parse(sectionInputSchemas[key], await uploadSeedImages(seed[key], dir));
    await createSection(key, input);
    created.push(key);
  }
  return created;
}
