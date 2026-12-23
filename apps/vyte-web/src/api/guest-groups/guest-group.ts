/** A group of guests of an event, e.g. "Family", as its hosts see it. */
export interface GuestGroup {
  id: string;
  /** For the hosts only, no guest sees it. */
  name: string;
  /** The allowance of a guest who answers through the link. */
  maxCompanions: number;
  /** Local time `HH:mm` on the first day of the event, `null` = the start of the event. */
  startTime: string | null;
  /** The link takes no more answers once the group has this many guests. */
  maxGuests: number | null;
  /** Of the shared page `/join/<token>`, `null` while the link is off. */
  token: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** The fields a host can edit, used for both creating and updating a group. */
export interface GuestGroupDraft {
  name: string;
  maxCompanions: number;
  startTime: string | null;
  maxGuests: number | null;
}

// The limits of the API, so a form can report them before sending.
export { EVENT_GUEST_GROUPS_MAX, GUEST_GROUP_NAME_MAX_LENGTH } from '@vyte/contracts/guests-limits';
