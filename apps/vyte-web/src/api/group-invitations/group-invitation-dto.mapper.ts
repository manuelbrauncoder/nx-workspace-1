import { Service } from '@angular/core';
import { DtoMapper } from '../dto-mapper';
import { InvitationEventDtoMapper } from '../rsvp/invitation-event-dto.mapper';
import { GroupAnswer, GroupInvitation } from './group-invitation';
import { GroupAnswerDto, GroupInvitationDto } from './group-invitation.dto';

@Service()
export class GroupInvitationDtoMapper extends DtoMapper<GroupInvitationDto, GroupInvitation> {
  private readonly _event = new InvitationEventDtoMapper();

  toModel(dto: GroupInvitationDto): GroupInvitation {
    if (dto.past) {
      return { past: true, event: { title: dto.event.title } };
    }
    return {
      past: false,
      open: dto.open,
      answersUntil: new Date(dto.answersUntil),
      full: dto.full,
      maxCompanions: dto.maxCompanions,
      event: this._event.toModel(dto.event),
    };
  }

  toDto(invitation: GroupInvitation): GroupInvitationDto {
    if (invitation.past) {
      return { past: true, event: { title: invitation.event.title } };
    }
    return {
      past: false,
      open: invitation.open,
      answersUntil: invitation.answersUntil.toISOString(),
      full: invitation.full,
      maxCompanions: invitation.maxCompanions,
      event: this._event.toDto(invitation.event),
    };
  }

  toAnswerDto(answer: GroupAnswer): GroupAnswerDto {
    return { name: answer.name.trim(), ...this._event.toAnswerDto(answer) };
  }
}
