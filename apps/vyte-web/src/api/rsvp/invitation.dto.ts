import type { InvitationDto } from '@vyte/contracts/guests';

// The wire format is defined once in the contract with the API. Types only, so Zod stays out of
// the bundle.
export type {
  InvitationDto,
  InvitationResponseDto,
  RsvpDto as RsvpAnswerDto,
} from '@vyte/contracts/guests';

/** The event of an invitation that is not over yet. */
export type InvitationEventDto = Extract<InvitationDto, { past: false }>['event'];
