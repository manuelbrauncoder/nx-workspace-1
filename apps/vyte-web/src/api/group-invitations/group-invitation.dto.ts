// The wire format is defined once in the contract with the API. Types only, so Zod stays out of
// the bundle.
export type {
  GroupAnswerDto,
  GroupAnswerResponseDto,
  GroupInvitationDto,
  GroupInvitationResponseDto,
} from '@vyte/contracts/guest-groups';
