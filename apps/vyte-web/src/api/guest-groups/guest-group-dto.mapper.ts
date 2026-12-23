import { Service } from '@angular/core';
import { DtoMapper } from '../dto-mapper';
import { GuestGroup, GuestGroupDraft } from './guest-group';
import { CreateGuestGroupDto, GuestGroupDto } from './guest-group.dto';

@Service()
export class GuestGroupDtoMapper extends DtoMapper<GuestGroupDto, GuestGroup> {
  toModel(dto: GuestGroupDto): GuestGroup {
    return {
      id: dto.id,
      name: dto.name,
      maxCompanions: dto.maxCompanions,
      startTime: dto.startTime,
      maxGuests: dto.maxGuests,
      token: dto.token,
      createdAt: new Date(dto.createdAt),
      updatedAt: new Date(dto.updatedAt),
    };
  }

  toDto(group: GuestGroup): GuestGroupDto {
    return {
      id: group.id,
      name: group.name,
      maxCompanions: group.maxCompanions,
      startTime: group.startTime,
      maxGuests: group.maxGuests,
      token: group.token,
      createdAt: group.createdAt.toISOString(),
      updatedAt: group.updatedAt.toISOString(),
    };
  }

  /** Creating and updating send every editable field. */
  toDraftDto(draft: GuestGroupDraft): CreateGuestGroupDto {
    return {
      name: draft.name.trim(),
      maxCompanions: draft.maxCompanions,
      startTime: draft.startTime,
      maxGuests: draft.maxGuests,
    };
  }
}
