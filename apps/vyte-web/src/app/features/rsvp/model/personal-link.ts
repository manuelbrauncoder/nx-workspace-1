/** The personal link of a guest, as they save it to change their answer later. */
export function personalLinkUrl(siteUrl: string, token: string): string {
  return `${siteUrl}/rsvp/${encodeURIComponent(token)}`;
}

/** Navigation `info` that tells the personal page the guest just answered through a group link. */
export const ANSWERED_THROUGH_GROUP = 'answered-through-group';
