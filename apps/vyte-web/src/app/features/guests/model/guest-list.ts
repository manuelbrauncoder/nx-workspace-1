import { EventCounts, Guest, GuestGroup, GuestResponse } from './guest';

/** Which guests the list shows: all, or those with one answer. */
export type GuestFilter = 'all' | GuestResponse;

/** Which group the list shows: every guest, those without a group, or the id of one group. */
export type GuestGroupFilter = string;
export const ALL_GROUPS = 'all';
/** Also the choice "no group" of the select in the dialogs, whose options cannot be `null`. */
export const NO_GROUP = 'none';

/** By name, the newest answers first, or group by group. */
export type GuestSort = 'name' | 'answered' | 'group';

/** Guests on one page of the list. */
export const GUEST_PAGE_SIZE = 25;

const GUEST_FILTERS: readonly GuestFilter[] = ['all', 'accepted', 'declined', 'pending'];
const GUEST_SORTS: readonly GuestSort[] = ['name', 'answered', 'group'];

/** The filter of a query parameter, `all` for anything else. */
export function toGuestFilter(value: string | undefined): GuestFilter {
  return GUEST_FILTERS.find((filter) => filter === value) ?? 'all';
}

/** The group filter of a query parameter, all for anything else, e.g. a deleted group. */
export function toGroupFilter(
  value: string | undefined,
  groups: readonly GuestGroup[],
): GuestGroupFilter {
  const known = groups.length > 0 && (value === NO_GROUP || groups.some(({ id }) => id === value));
  return value && known ? value : ALL_GROUPS;
}

/** The sort of a query parameter, `name` for anything else. */
export function toGuestSort(value: string | undefined): GuestSort {
  return GUEST_SORTS.find((sort) => sort === value) ?? 'name';
}

/** How many pages a list of `total` entries takes, at least one. */
export function countPages(total: number, size = GUEST_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / size));
}

/** A page number within 1 and `pageCount`, also for a page that no longer exists. */
export function clampPage(page: number, pageCount: number): number {
  return Math.min(Math.max(1, Number.isFinite(page) ? Math.trunc(page) : 1), pageCount);
}

/** The entries of one page, counted from 1. */
export function pageOf<T>(items: readonly T[], page: number, size = GUEST_PAGE_SIZE): T[] {
  return items.slice((page - 1) * size, page * size);
}

/** The numbers of the guest list overview (spec section 5), counted from the guests. */
export function countGuests(guests: readonly Guest[]): EventCounts {
  const counts: EventCounts = {
    invited: 0,
    coming: 0,
    comingChildren: 0,
    declined: 0,
    pending: 0,
    atMost: 0,
  };
  for (const guest of guests) {
    counts.invited += 1;
    counts.atMost += 1 + guest.maxCompanions;
    if (guest.response === 'accepted') {
      counts.coming += 1 + guest.companions;
      counts.comingChildren += guest.childCompanions;
    } else {
      counts[guest.response] += 1;
    }
  }
  return counts;
}

/** Lower case and without accents, so "jose" finds "José". */
function searchable(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase()
    .trim();
}

/** The guests with the answer of the filter who, or whose group, have the query in their name. */
export function filterGuests(
  guests: readonly Guest[],
  filter: GuestFilter,
  query: string,
  groups: readonly GuestGroup[] = [],
): Guest[] {
  const needle = searchable(query);
  const found = new Set(
    groups.filter(({ name }) => searchable(name).includes(needle)).map(({ id }) => id),
  );
  return guests.filter(
    (guest) =>
      (filter === 'all' || guest.response === filter) &&
      (needle === '' ||
        searchable(guest.name).includes(needle) ||
        (guest.groupId !== null && found.has(guest.groupId))),
  );
}

/** The guests of one group, of no group, or all of them. */
export function filterByGroup(guests: readonly Guest[], filter: GuestGroupFilter): Guest[] {
  return guests.filter(({ groupId }) => filter === ALL_GROUPS || (groupId ?? NO_GROUP) === filter);
}

/** A new list, sorted by name. */
export function sortGroups(groups: readonly GuestGroup[], locale: string): GuestGroup[] {
  return [...groups].sort((a, b) => a.name.localeCompare(b.name, locale, { sensitivity: 'base' }));
}

/**
 * A new list in the order of `sort`. Guests without an answer come last when sorting by it, those
 * without a group last when sorting by group.
 */
export function sortGuests(
  guests: readonly Guest[],
  sort: GuestSort,
  locale: string,
  groups: readonly GuestGroup[] = [],
): Guest[] {
  const byName = (a: Guest, b: Guest) =>
    a.name.localeCompare(b.name, locale, { sensitivity: 'base' });
  if (sort === 'name') {
    return [...guests].sort(byName);
  }
  if (sort === 'group') {
    // By position, so two groups of the same name do not mix.
    const positions = new Map(sortGroups(groups, locale).map(({ id }, index) => [id, index]));
    const position = ({ groupId }: Guest) =>
      (groupId === null ? undefined : positions.get(groupId)) ?? groups.length;
    return [...guests].sort((a, b) => position(a) - position(b) || byName(a, b));
  }
  return [...guests].sort((a, b) => {
    if (!a.respondedAt || !b.respondedAt) {
      return a.respondedAt ? -1 : b.respondedAt ? 1 : byName(a, b);
    }
    return b.respondedAt.getTime() - a.respondedAt.getTime() || byName(a, b);
  });
}

/** One name per line, without empty lines and surrounding spaces. */
export function parseNames(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

/** Address of the personal page of a guest, for the hosts to copy and pass on. */
export function guestLinkUrl(siteUrl: string, token: string): string {
  return `${siteUrl}/rsvp/${encodeURIComponent(token)}`;
}

/** Address of the shared page of a group. */
export function groupLinkUrl(siteUrl: string, token: string): string {
  return `${siteUrl}/join/${encodeURIComponent(token)}`;
}
