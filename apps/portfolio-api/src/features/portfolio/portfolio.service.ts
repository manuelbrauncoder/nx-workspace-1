import {
  type Language,
  PROJECT_DESCRIPTION_MAX,
  type SectionContent,
  type SectionKey,
  sectionKeys,
} from '@portfolio/contracts/portfolio';
import {
  cacheEnabled,
  cacheGet,
  cacheNextVersion,
  cacheSet,
  cacheVersion,
} from '@server/core/cache';
import { db } from '@server/core/db/db';
import { badRequest, conflict, notFound } from '@server/core/errors';
import { logger } from '@server/core/logger';
import { sanitizeRichText } from '@server/core/rich-text';
import { eq, sql } from 'drizzle-orm';
import {
  assertImagesExist,
  imageIds,
  isObject,
  resolveImages,
  withImages,
} from '../media/media-refs.js';
import { mediaByIds } from '../media/media.service.js';
import { portfolioSections } from './portfolio.table.js';

/** Replaces every `{ de, en }` by the value of one language. */
function localize(value: unknown, lang: Language): unknown {
  if (Array.isArray(value)) return value.map((item) => localize(item, lang));
  if (!isObject(value)) return value;
  const keys = Object.keys(value);
  if (keys.length === 2 && 'de' in value && 'en' in value) return value[lang];
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, localize(item, lang)]),
  );
}

interface ProjectInput {
  title: string;
  description: Record<Language, string>;
}

/** Whether sanitized HTML shows no text, e.g. `<p></p>` or `<p> <br></p>`. */
const hasNoText = (html: string) => html.replace(/<[^>]*>/g, '').trim() === '';

/**
 * The rich-text description of a project, reduced to the allowed formats. Sanitizing re-encodes
 * entities (`&` becomes `&amp;`), so the length is checked again on the stored value.
 */
function sanitizeProject(project: ProjectInput): ProjectInput {
  const description = Object.fromEntries(
    Object.entries(project.description).map(([lang, html]) => {
      const clean = sanitizeRichText(html, 'text').trim();
      if (hasNoText(clean)) {
        throw badRequest(`The description of project "${project.title}" is empty`);
      }
      if (clean.length > PROJECT_DESCRIPTION_MAX) {
        throw badRequest(
          `The description of project "${project.title}" is longer than ${PROJECT_DESCRIPTION_MAX} characters`,
        );
      }
      return [lang, clean];
    }),
  ) as Record<Language, string>;
  return { ...project, description };
}

/** Sanitizes the rich text of a section before it is stored. Only projects have rich text. */
function sanitizeContent(key: SectionKey, content: SectionContent): SectionContent {
  if (key !== 'projects' || !Array.isArray(content['items'])) return content;
  return { ...content, items: (content['items'] as ProjectInput[]).map(sanitizeProject) };
}

/** Removes the drafts (`published: false`) from the projects; a project without the key is public. */
function withoutDrafts(key: SectionKey, content: SectionContent): SectionContent {
  if (key !== 'projects' || !Array.isArray(content['items'])) return content;
  const items = (content['items'] as unknown[]).filter(
    (item) => !isObject(item) || item['published'] !== false,
  );
  return { ...content, items };
}

/**
 * The whole start page. Sections that were not created yet are null. Without `lang` the
 * editor gets both languages, with it every localized value is reduced to one. Draft projects
 * are only included for admins (`includeDrafts`).
 */
export async function getPage(lang?: Language, { includeDrafts = false } = {}) {
  const rows = (await db.select().from(portfolioSections)).map((row) =>
    includeDrafts ? row : { ...row, content: withoutDrafts(row.key, row.content) },
  );
  const media = await mediaByIds(rows.flatMap((row) => imageIds(row.content)));

  const page: Record<string, unknown> = Object.fromEntries(sectionKeys.map((key) => [key, null]));
  for (const row of rows) page[row.key] = withImages(row.content, media);
  return lang ? localize(page, lang) : page;
}

/**
 * Holds the version of the cached page. A change of a section moves it on, so every reader moves
 * to new keys at once and the old ones run out with their lifetime.
 */
const PAGE_VERSION_KEY = 'portfolio:page:version';

/** Redis key of the public page in one version: per language, `all` for both (no `lang`). */
function pageCacheKey(version: number, lang?: Language): string {
  return `portfolio:page:v${version}:${lang ?? 'all'}`;
}

type Page = Awaited<ReturnType<typeof getPage>>;

/** Where the page came from: `off` without a Redis URL, then it always comes from the database. */
export type PageCacheStatus = 'hit' | 'miss' | 'off';

/**
 * Set when a save could not move the version on (Redis unreachable). Until a later attempt
 * succeeds, visitors get the page from the database: the cache may still hold the old one, e.g. a
 * project the admin just unpublished. The API runs as one process, so a flag in memory is enough.
 */
let invalidationPending = false;

/** Moves the cached page to the next version. False when Redis could not do it. */
async function moveToNextVersion(): Promise<boolean> {
  const moved = (await cacheNextVersion(PAGE_VERSION_KEY)) !== undefined;
  invalidationPending = !moved;
  return moved;
}

/**
 * The page visitors see, without drafts, from the cache when it holds it. A miss loads it from
 * the database and stores it. Admins never come here: their page has the drafts.
 *
 * The version is read before the database. If a section changes while this request reads, the
 * page it stores lands on the old version nobody reads any more, instead of hiding the change.
 * Without a version (Redis did not answer) the cache is not used at all.
 */
export async function getPublicPage(
  lang?: Language,
): Promise<{ page: Page; cache: PageCacheStatus }> {
  if (!cacheEnabled()) return { page: await getPage(lang), cache: 'off' };

  const version =
    invalidationPending && !(await moveToNextVersion())
      ? undefined
      : await cacheVersion(PAGE_VERSION_KEY);
  if (version === undefined) return { page: await getPage(lang), cache: 'miss' };

  const key = pageCacheKey(version, lang);
  const cached = await cacheGet<Page>(key);
  if (cached !== undefined) return { page: cached, cache: 'hit' };

  const page = await getPage(lang);
  await cacheSet(key, page);
  return { page, cache: 'miss' };
}

/**
 * Moves the cached page to a new version after a change, the next visitor loads it anew from the
 * database. Not overwritten, so the cache only ever holds what a request read from the database.
 */
async function invalidatePage(): Promise<void> {
  if (!cacheEnabled() || (await moveToNextVersion())) return;
  // Not throttled like the cache's own warnings, saves are rare. Visitors get the page from the
  // database until a later request reaches Redis and moves the version on.
  logger.warn(
    'Start page saved, but its cache could not be invalidated yet. Serving it from the ' +
      'database until Redis answers again',
  );
}

export async function sectionExists(key: SectionKey) {
  const [row] = await db
    .select({ key: portfolioSections.key })
    .from(portfolioSections)
    .where(eq(portfolioSections.key, key));
  return row !== undefined;
}

export async function createSection(key: SectionKey, content: SectionContent) {
  const input = sanitizeContent(key, content);
  await assertImagesExist(input);

  const [row] = await db
    .insert(portfolioSections)
    .values({ key, content: input })
    .onConflictDoNothing()
    .returning({ content: portfolioSections.content });
  if (!row) throw conflict(`The ${key} section already exists, change it with PATCH`);

  await invalidatePage();
  return resolveImages(row.content);
}

/**
 * Changes only the sent fields; arrays and nested objects are replaced as a whole. The merge
 * runs in the database, so two concurrent changes of different fields both survive.
 */
export async function updateSection(key: SectionKey, changes: SectionContent) {
  const patch = sanitizeContent(key, changes);
  await assertImagesExist(patch);

  const [row] = await db
    .update(portfolioSections)
    .set({
      // `||` merges the top-level fields; stripping the nulls removes the cleared ones
      content: sql`jsonb_strip_nulls(${portfolioSections.content} || ${JSON.stringify(patch)}::jsonb)`,
      updatedAt: new Date(),
    })
    .where(eq(portfolioSections.key, key))
    .returning({ content: portfolioSections.content });
  if (!row) throw notFound(`The ${key} section does not exist yet, create it with POST`);

  await invalidatePage();
  return resolveImages(row.content);
}
