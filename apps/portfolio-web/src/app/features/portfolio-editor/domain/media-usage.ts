import { Portfolio } from './portfolio';

/** A place of the start page that shows an image. */
export type MediaUsage =
  { section: 'about' } | { section: 'seo' } | { section: 'projects'; project: string };

/**
 * Where the stored content shows each image, by media id. An id that is missing is unused. These
 * are the references the backend checks before it deletes an image.
 */
export function mediaUsages(portfolio: Portfolio): Map<string, MediaUsage[]> {
  const usages = new Map<string, MediaUsage[]>();
  const add = (id: string, usage: MediaUsage) => usages.set(id, [...(usages.get(id) ?? []), usage]);

  if (portfolio.about) {
    add(portfolio.about.image.id, { section: 'about' });
  }
  for (const project of portfolio.projects?.items ?? []) {
    // Once per project, even if it shows the same file twice.
    for (const id of new Set(project.images.map((image) => image.id))) {
      add(id, { section: 'projects', project: project.title });
    }
  }
  if (portfolio.seo?.ogImage) {
    add(portfolio.seo.ogImage.id, { section: 'seo' });
  }
  return usages;
}
