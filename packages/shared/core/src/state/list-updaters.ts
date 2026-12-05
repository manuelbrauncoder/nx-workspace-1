/**
 * Changes to a loaded list of items with an `id`, for `patchResource()` after a successful
 * write. Each returns a function from the old list to the new one.
 */
interface WithId {
  id: string;
}

/** Puts a new item at the top. */
export const prepend =
  <T>(item: T) =>
  (items: T[]): T[] => [item, ...items];

/** Adds items at the end. */
export const append =
  <T>(...added: T[]) =>
  (items: T[]): T[] => [...items, ...added];

/** Puts a changed item at the top and drops its old entry. */
export const moveToTop =
  <T extends WithId>(item: T) =>
  (items: T[]): T[] => [item, ...items.filter((existing) => existing.id !== item.id)];

/** Replaces the item with the id of `item` and keeps its place. */
export const replaceById =
  <T extends WithId>(item: T) =>
  (items: T[]): T[] =>
    items.map((existing) => (existing.id === item.id ? item : existing));

/** Drops the item with this id. */
export const withoutId =
  <T extends WithId>(id: string) =>
  (items: T[]): T[] =>
    items.filter((item) => item.id !== id);

/** Changes the item with this id and keeps its place. */
export const updateById =
  <T extends WithId>(id: string, change: (item: T) => T) =>
  (items: T[]): T[] =>
    items.map((item) => (item.id === id ? change(item) : item));
