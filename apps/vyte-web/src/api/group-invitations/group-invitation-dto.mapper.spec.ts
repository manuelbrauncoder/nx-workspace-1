import { GroupInvitationDtoMapper } from './group-invitation-dto.mapper';
import { GroupInvitationDto } from './group-invitation.dto';

const DTO: GroupInvitationDto = {
  past: false,
  open: true,
  answersUntil: '2027-06-01T21:59:59.000Z',
  full: false,
  maxCompanions: 3,
  event: {
    title: 'Sommerfest',
    description: '<p>Kommt vorbei</p>',
    locationName: 'Alte Mühle',
    address: null,
    allDay: false,
    startsAt: '2027-06-12T16:00:00.000Z',
    endsAt: '2027-06-12T22:00:00.000Z',
    timeZone: 'Europe/Berlin',
    rsvpDeadline: '2027-06-01T21:59:59.000Z',
    images: [{ id: 'i1', width: 1600, height: 900, position: 0 }],
    hosts: ['Ada', 'Linus'],
  },
};
const PAST_DTO: GroupInvitationDto = { past: true, event: { title: 'Sommerfest' } };

describe('GroupInvitationDtoMapper', () => {
  const mapper = new GroupInvitationDtoMapper();

  it('converts the timestamps of an upcoming event into dates', () => {
    expect(mapper.toModel(DTO)).toMatchObject({
      past: false,
      open: true,
      full: false,
      maxCompanions: 3,
      answersUntil: new Date('2027-06-01T21:59:59.000Z'),
      event: {
        startsAt: new Date('2027-06-12T16:00:00.000Z'),
        endsAt: new Date('2027-06-12T22:00:00.000Z'),
        rsvpDeadline: new Date('2027-06-01T21:59:59.000Z'),
      },
    });
  });

  it('keeps only the title of a past event', () => {
    expect(mapper.toModel(PAST_DTO)).toEqual({ past: true, event: { title: 'Sommerfest' } });
  });

  it('converts an invitation back into its DTO', () => {
    const open: GroupInvitationDto = {
      ...DTO,
      full: true,
      event: { ...DTO.event, endsAt: null, rsvpDeadline: null },
    };

    for (const dto of [DTO, open, PAST_DTO]) {
      expect(mapper.toDto(mapper.toModel(dto))).toEqual(dto);
    }
  });

  it('trims name and message of an answer', () => {
    expect(
      mapper.toAnswerDto({
        name: ' Grace ',
        response: 'accepted',
        companions: 2,
        childCompanions: 1,
        message: ' Bis dann ',
      }),
    ).toEqual({
      name: 'Grace',
      response: 'accepted',
      companions: 2,
      childCompanions: 1,
      message: 'Bis dann',
    });
  });

  it('sends a decline without companions and an empty message as null', () => {
    expect(
      mapper.toAnswerDto({
        name: 'Grace',
        response: 'declined',
        companions: 2,
        childCompanions: 1,
        message: ' ',
      }),
    ).toEqual({
      name: 'Grace',
      response: 'declined',
      companions: 0,
      childCompanions: 0,
      message: null,
    });
  });
});
