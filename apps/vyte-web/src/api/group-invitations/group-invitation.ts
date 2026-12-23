import { InvitationEvent, PastInvitation, RsvpAnswer } from '../rsvp/invitation';

/** What anyone with the link of a group sees. Neither the group nor its guests are named. */
export interface UpcomingGroupInvitation {
  past: false;
  /** Whether answers are still open. `false` after the deadline. */
  open: boolean;
  /** Until when answers are open. */
  answersUntil: Date;
  /** The group or the event takes no more guests, an answer would fail. */
  full: boolean;
  /** How many people whoever answers may bring. */
  maxCompanions: number;
  /** With the start time of the group. */
  event: InvitationEvent;
}

/** What the page of a group link (`/join/<token>`) shows. */
export type GroupInvitation = UpcomingGroupInvitation | PastInvitation;

/** An answer through a group link. The API does not know who opened it, so it comes with a name. */
export interface GroupAnswer extends RsvpAnswer {
  name: string;
}

// The limit of the API, so the form can report it before sending.
export { GUEST_NAME_MAX_LENGTH } from '@vyte/contracts/guests-limits';
