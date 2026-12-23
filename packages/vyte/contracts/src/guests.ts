import { z } from 'zod';
import {
  GUEST_COMPANIONS_MAX,
  GUEST_MESSAGE_MAX_LENGTH,
  GUEST_NAME_MAX_LENGTH,
  GUEST_NOTE_MAX_LENGTH,
  GUESTS_BULK_MAX,
} from './guests-limits';
import { tokenSchema } from './token';

export { tokenSchema };

export const guestNameSchema = z.string().trim().min(1).max(GUEST_NAME_MAX_LENGTH);
// An empty string counts as "no note".
const note = z
  .string()
  .trim()
  .max(GUEST_NOTE_MAX_LENGTH)
  .nullish()
  .transform((value) => value || null);
export const maxCompanionsSchema = z.number().int().min(0).max(GUEST_COMPANIONS_MAX);

/** A group of the same event, `null` = no group. */
const groupId = z.uuid().nullable();

export const guestResponseValueSchema = z.enum(['pending', 'accepted', 'declined']);
export const answeredBySchema = z.enum(['guest', 'host']);

/** The companions of an answer: all of them, and how many of those are children. */
const companionFields = {
  companions: z.number().int().min(0).max(GUEST_COMPANIONS_MAX).default(0),
  childCompanions: z.number().int().min(0).max(GUEST_COMPANIONS_MAX).default(0),
};

/** Children are part of the companions. A decline counts neither, so it is not checked. */
const childrenAreCompanions = (value: {
  response: string;
  companions: number;
  childCompanions: number;
}) => value.response === 'declined' || value.childCompanions <= value.companions;

const childrenError = {
  path: ['childCompanions'],
  message: 'At most as many children as companions',
};

export const createGuestSchema = z.object({
  name: guestNameSchema,
  note: note.default(null),
  maxCompanions: maxCompanionsSchema.default(0),
  groupId: groupId.default(null),
});

/** A pasted list: one guest per name, all with the same allowance and group. */
export const createGuestsBulkSchema = z.object({
  names: z.array(guestNameSchema).min(1).max(GUESTS_BULK_MAX),
  maxCompanions: maxCompanionsSchema.default(0),
  groupId: groupId.default(null),
});

export const updateGuestSchema = z
  .object({ name: guestNameSchema, note, maxCompanions: maxCompanionsSchema, groupId })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'Nothing to update' });

/** An answer a host records for a guest, e.g. one given in person. A decline counts no companions. */
export const hostResponseSchema = z
  .object({
    response: z.enum(['accepted', 'declined']),
    ...companionFields,
  })
  .refine(childrenAreCompanions, childrenError);

export const guestParamsSchema = z.object({ id: z.uuid(), guestId: z.uuid() });

/** The language of the CSV export's headings and answers; German is the default. */
export const guestsExportQuerySchema = z.object({ lang: z.enum(['de', 'en']).default('de') });

/** A guest as the hosts see it, with the token of the personal link. */
export const guestSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  note: z.string().nullable(),
  maxCompanions: z.number().int(),
  token: tokenSchema,
  /** The photo link of the place card; only uploads, never the answer. */
  photoToken: tokenSchema,
  /** The group of the guest: chosen by the hosts, or the one whose shared link they used. */
  groupId: z.uuid().nullable(),
  response: guestResponseValueSchema,
  /** All companions, adults and children. */
  companions: z.number().int(),
  /** How many of the companions are children. */
  childCompanions: z.number().int(),
  /** The allowance was lowered below the companions given; the hosts should tell the guest. */
  companionsReduced: z.boolean(),
  message: z.string().nullable(),
  answeredBy: answeredBySchema.nullable(),
  respondedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const guestResponseSchema = z.object({ guest: guestSchema });
export const guestsResponseSchema = z.object({ guests: z.array(guestSchema) });

/** The answer of a guest through their link. A decline counts no companions. */
export const rsvpSchema = z
  .object({
    response: z.enum(['accepted', 'declined']),
    ...companionFields,
    message: z
      .string()
      .trim()
      .max(GUEST_MESSAGE_MAX_LENGTH)
      .nullish()
      .transform((value) => value || null),
  })
  .refine(childrenAreCompanions, childrenError);

export const rsvpParamsSchema = z.object({ token: tokenSchema });
export const rsvpImageParamsSchema = z.object({ token: tokenSchema, imageId: z.uuid() });

/**
 * Until when answers are open: the deadline, or the start of the event without one. Not the same
 * as `event.startsAt` for a group with a start time of its own.
 */
export const answersUntilSchema = z.iso.datetime();

/**
 * What a guest sees of the event: no guest list, no notes, no emails. Start and end are the ones
 * of the guest's group, if it has its own start time.
 */
export const invitationEventSchema = z.object({
  title: z.string(),
  description: z.string(),
  locationName: z.string().nullable(),
  address: z.string().nullable(),
  allDay: z.boolean(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime().nullable(),
  timeZone: z.string(),
  rsvpDeadline: z.iso.datetime().nullable(),
  images: z.array(
    z.object({
      id: z.uuid(),
      width: z.number().int(),
      height: z.number().int(),
      position: z.number().int(),
    }),
  ),
  /** Names of owner and editors who set one; never an email. */
  hosts: z.array(z.string()),
});

const invitationGuestSchema = z.object({
  name: z.string(),
  maxCompanions: z.number().int(),
  response: guestResponseValueSchema,
  /** All companions, adults and children. */
  companions: z.number().int(),
  /** How many of the companions are children. */
  childCompanions: z.number().int(),
  message: z.string().nullable(),
  respondedAt: z.iso.datetime().nullable(),
});

/** Before and during the event: everything a guest needs. After it: only the title. */
export const invitationSchema = z.discriminatedUnion('past', [
  z.object({
    past: z.literal(false),
    /** Answers are open until the deadline, or until the start without one. */
    open: z.boolean(),
    answersUntil: answersUntilSchema,
    event: invitationEventSchema,
    guest: invitationGuestSchema,
  }),
  z.object({
    past: z.literal(true),
    event: z.object({ title: z.string() }),
  }),
]);

export const invitationResponseSchema = z.object({ invitation: invitationSchema });

/** What a validated request holds. */
export type CreateGuestInput = z.output<typeof createGuestSchema>;
export type CreateGuestsBulkInput = z.output<typeof createGuestsBulkSchema>;
export type UpdateGuestInput = z.output<typeof updateGuestSchema>;
export type HostResponseInput = z.output<typeof hostResponseSchema>;
export type RsvpInput = z.output<typeof rsvpSchema>;

// The wire format as a client sees it. Times are ISO 8601 strings.
export type GuestDto = z.output<typeof guestSchema>;
export type GuestResponseDto = z.output<typeof guestResponseSchema>;
export type GuestsResponseDto = z.output<typeof guestsResponseSchema>;
export type InvitationDto = z.output<typeof invitationSchema>;
export type InvitationResponseDto = z.output<typeof invitationResponseSchema>;
export type CreateGuestDto = z.input<typeof createGuestSchema>;
export type CreateGuestsBulkDto = z.input<typeof createGuestsBulkSchema>;
export type UpdateGuestDto = z.input<typeof updateGuestSchema>;
export type HostResponseDto = z.input<typeof hostResponseSchema>;
export type RsvpDto = z.input<typeof rsvpSchema>;
