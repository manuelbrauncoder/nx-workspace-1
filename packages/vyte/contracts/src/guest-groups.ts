import { z } from 'zod';
import {
  answersUntilSchema,
  guestNameSchema,
  invitationEventSchema,
  maxCompanionsSchema,
  rsvpSchema,
} from './guests';
import { EVENT_GUESTS_MAX, GUEST_GROUP_NAME_MAX_LENGTH } from './guests-limits';
import { tokenSchema } from './token';

const groupFields = {
  name: z.string().trim().min(1).max(GUEST_GROUP_NAME_MAX_LENGTH),
  maxCompanions: maxCompanionsSchema,
  /** Local time `HH:mm` on the first day of the event; `null` = the start of the event. */
  startTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Must be a time like 18:30' })
    .nullable(),
  /**
   * The link takes no more answers once the group has this many guests; `null` = only the limit of
   * the event. Hosts can still add guests to the group.
   */
  maxGuests: z.number().int().min(1).max(EVENT_GUESTS_MAX).nullable(),
};

/** A group of guests, e.g. "Family", with a shared link they can answer through. */
export const createGuestGroupSchema = z.object({
  ...groupFields,
  maxCompanions: groupFields.maxCompanions.default(0),
  startTime: groupFields.startTime.default(null),
  maxGuests: groupFields.maxGuests.default(null),
});

export const updateGuestGroupSchema = z
  .object(groupFields)
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'Nothing to update' });

export const guestGroupParamsSchema = z.object({ id: z.uuid(), groupId: z.uuid() });

/** A group as the hosts see it. */
export const guestGroupSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  /** The allowance a guest gets when answering through the link. */
  maxCompanions: z.number().int(),
  startTime: z.string().nullable(),
  /** How many guests the group may have before the link closes. */
  maxGuests: z.number().int().nullable(),
  /** The shared link, `null` while it is off. */
  token: tokenSchema.nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const guestGroupResponseSchema = z.object({ group: guestGroupSchema });
export const guestGroupsResponseSchema = z.object({ groups: z.array(guestGroupSchema) });

export const groupInvitationParamsSchema = z.object({ token: tokenSchema });
export const groupInvitationImageParamsSchema = z.object({
  token: tokenSchema,
  imageId: z.uuid(),
});

/** What anyone with the group link sees: no name of the group, no guests. After the event only the title. */
export const groupInvitationSchema = z.discriminatedUnion('past', [
  z.object({
    past: z.literal(false),
    /** Answers are open until the deadline, or until the start of the event without one. */
    open: z.boolean(),
    answersUntil: answersUntilSchema,
    /** The group or the event takes no more guests, so an answer would fail. */
    full: z.boolean(),
    maxCompanions: z.number().int(),
    event: invitationEventSchema,
  }),
  z.object({
    past: z.literal(true),
    event: z.object({ title: z.string() }),
  }),
]);

export const groupInvitationResponseSchema = z.object({ invitation: groupInvitationSchema });

/** An answer through the group link: the one of a personal link, plus the name. */
export const groupAnswerSchema = rsvpSchema.safeExtend({ name: guestNameSchema });

/** The personal link of the guest the answer created. */
export const groupAnswerResponseSchema = z.object({ guest: z.object({ token: tokenSchema }) });

/** What a validated request holds. */
export type CreateGuestGroupInput = z.output<typeof createGuestGroupSchema>;
export type UpdateGuestGroupInput = z.output<typeof updateGuestGroupSchema>;
export type GroupAnswerInput = z.output<typeof groupAnswerSchema>;

// The wire format as a client sees it. Times are ISO 8601 strings.
export type GuestGroupDto = z.output<typeof guestGroupSchema>;
export type GuestGroupResponseDto = z.output<typeof guestGroupResponseSchema>;
export type GuestGroupsResponseDto = z.output<typeof guestGroupsResponseSchema>;
export type GroupInvitationDto = z.output<typeof groupInvitationSchema>;
export type GroupInvitationResponseDto = z.output<typeof groupInvitationResponseSchema>;
export type GroupAnswerResponseDto = z.output<typeof groupAnswerResponseSchema>;
export type CreateGuestGroupDto = z.input<typeof createGuestGroupSchema>;
export type UpdateGuestGroupDto = z.input<typeof updateGuestGroupSchema>;
export type GroupAnswerDto = z.input<typeof groupAnswerSchema>;
