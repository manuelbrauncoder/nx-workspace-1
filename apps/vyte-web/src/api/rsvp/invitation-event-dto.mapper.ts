import { DtoMapper } from '../dto-mapper';
import { InvitationEvent, RsvpAnswer } from './invitation';
import { InvitationEventDto, RsvpAnswerDto } from './invitation.dto';

/**
 * What a personal link and a group link have in common. Without dependencies, so the mappers of
 * both create it themselves.
 */
export class InvitationEventDtoMapper extends DtoMapper<InvitationEventDto, InvitationEvent> {
  toModel(dto: InvitationEventDto): InvitationEvent {
    return {
      title: dto.title,
      description: dto.description,
      locationName: dto.locationName,
      address: dto.address,
      allDay: dto.allDay,
      startsAt: new Date(dto.startsAt),
      endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
      timeZone: dto.timeZone,
      rsvpDeadline: dto.rsvpDeadline ? new Date(dto.rsvpDeadline) : null,
      images: dto.images.map((image) => ({ ...image })),
      hosts: [...dto.hosts],
    };
  }

  toDto(event: InvitationEvent): InvitationEventDto {
    return {
      title: event.title,
      description: event.description,
      locationName: event.locationName,
      address: event.address,
      allDay: event.allDay,
      startsAt: event.startsAt.toISOString(),
      endsAt: event.endsAt?.toISOString() ?? null,
      timeZone: event.timeZone,
      rsvpDeadline: event.rsvpDeadline?.toISOString() ?? null,
      images: event.images.map((image) => ({ ...image })),
      hosts: [...event.hosts],
    };
  }

  /** A decline brings nobody. An empty message is sent as `null`, so it removes an earlier one. */
  toAnswerDto(answer: RsvpAnswer): RsvpAnswerDto {
    return {
      response: answer.response,
      companions: answer.response === 'accepted' ? answer.companions : 0,
      childCompanions: answer.response === 'accepted' ? answer.childCompanions : 0,
      message: answer.message.trim() || null,
    };
  }
}
