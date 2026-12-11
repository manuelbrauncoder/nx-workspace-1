import { Portfolio, Seo } from './media';

/** A place of the site that shows an image. */
export type MediaUsage =
  { place: 'about' } | { place: 'seo' } | { place: 'projects'; project: string };

/**
 * Where the stored content shows each image, by media id. An id that is missing is unused. These
 * are the references the backend checks before it deletes an image.
 */
export function mediaUsages(
  portfolio: Portfolio | undefined,
  seo: Seo | undefined,
): Map<string, MediaUsage[]> {
  const usages = new Map<string, MediaUsage[]>();
  const add = (id: string, usage: MediaUsage) => usages.set(id, [...(usages.get(id) ?? []), usage]);

  if (portfolio?.about) {
    add(portfolio.about.image.id, { place: 'about' });
  }
  for (const project of portfolio?.projects?.items ?? []) {
    // Once per project, even if it shows the same file twice.
    for (const id of new Set(project.images.map((image) => image.id))) {
      add(id, { place: 'projects', project: project.title });
    }
  }
  if (seo?.ogImage) {
    add(seo.ogImage.id, { place: 'seo' });
  }
  return usages;
}
