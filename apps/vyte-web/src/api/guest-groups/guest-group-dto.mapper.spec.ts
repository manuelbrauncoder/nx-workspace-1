import { TestBed } from '@angular/core/testing';
import { GuestGroupDtoMapper } from './guest-group-dto.mapper';
import { GuestGroupDto } from './guest-group.dto';

const DTO: GuestGroupDto = {
  id: 'gr1',
  name: 'Familie',
  maxCompanions: 2,
  startTime: '18:30',
  maxGuests: 20,
  token: 'token',
  createdAt: '2026-11-11T09:00:00.000Z',
  updatedAt: '2026-11-12T09:00:00.000Z',
};

describe('GuestGroupDtoMapper', () => {
  const mapper = () => TestBed.inject(GuestGroupDtoMapper);

  it('maps every field and turns the times into dates', () => {
    expect(mapper().toModel(DTO)).toEqual({
      ...DTO,
      createdAt: new Date('2026-11-11T09:00:00.000Z'),
      updatedAt: new Date('2026-11-12T09:00:00.000Z'),
    });
  });

  it('keeps what a group does not have as null', () => {
    const bare = { ...DTO, startTime: null, maxGuests: null, token: null };

    expect(mapper().toModel(bare)).toMatchObject({ startTime: null, maxGuests: null, token: null });
  });

  it('maps back to the same DTO', () => {
    expect(mapper().toDto(mapper().toModel(DTO))).toEqual(DTO);
  });

  it('sends a draft with a trimmed name and every field, so a limit can be taken away', () => {
    expect(
      mapper().toDraftDto({
        name: ' Familie ',
        maxCompanions: 1,
        startTime: null,
        maxGuests: null,
      }),
    ).toEqual({ name: 'Familie', maxCompanions: 1, startTime: null, maxGuests: null });
  });
});
