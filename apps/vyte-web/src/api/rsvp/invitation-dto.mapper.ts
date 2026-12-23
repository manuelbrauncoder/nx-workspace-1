import { Service } from '@angular/core';
import { DtoMapper } from '../dto-mapper';
import { Invitation, RsvpAnswer } from './invitation';
import { InvitationEventDtoMapper } from './invitation-event-dto.mapper';
import { InvitationDto, RsvpAnswerDto } from './invitation.dto';

@Service()
export class InvitationDtoMapper extends DtoMapper<InvitationDto, Invitation> {
  private readonly _event = new InvitationEventDtoMapper();

  toModel(dto: InvitationDto): Invitation {
    if (dto.past) {
      return { past: true, event: { title: dto.event.title } };
    }
    const { event, guest } = dto;
    return {
      past: false,
      open: dto.open,
      answersUntil: new Date(dto.answersUntil),
      event: this._event.toModel(event),
      guest: {
        name: guest.name,
        maxCompanions: guest.maxCompanions,
        response: guest.response,
        companions: guest.companions,
        childCompanions: guest.childCompanions,
        message: guest.message,
        respondedAt: guest.respondedAt ? new Date(guest.respondedAt) : null,
      },
    };
  }

  toDto(invitation: Invitation): InvitationDto {
    if (invitation.past) {
      return { past: true, event: { title: invitation.event.title } };
    }
    const { event, guest } = invitation;
    return {
      past: false,
      open: invitation.open,
      answersUntil: invitation.answersUntil.toISOString(),
      event: this._event.toDto(event),
      guest: {
        name: guest.name,
        maxCompanions: guest.maxCompanions,
        response: guest.response,
        companions: guest.companions,
        childCompanions: guest.childCompanions,
        message: guest.message,
        respondedAt: guest.respondedAt?.toISOString() ?? null,
      },
    };
  }

  toAnswerDto(answer: RsvpAnswer): RsvpAnswerDto {
    return this._event.toAnswerDto(answer);
  }
}
