import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '@core/config/app-config';
import { firstValueFrom } from 'rxjs';
import { GroupInvitationDto } from './group-invitation.dto';
import { GroupInvitationsApi } from './group-invitations.api';

const GROUP = 'https://api.example.com/group-invitations/t%2F1';
const DTO: GroupInvitationDto = {
  past: false,
  open: true,
  answersUntil: '2027-06-12T16:00:00.000Z',
  full: false,
  maxCompanions: 2,
  event: {
    title: 'Sommerfest',
    description: '',
    locationName: null,
    address: null,
    allDay: false,
    startsAt: '2027-06-12T16:00:00.000Z',
    endsAt: null,
    timeZone: 'Europe/Berlin',
    rsvpDeadline: null,
    images: [],
    hosts: ['Ada'],
  },
};

describe('GroupInvitationsApi', () => {
  let api: GroupInvitationsApi;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: 'https://api.example.com' } },
      ],
    });
    api = TestBed.inject(GroupInvitationsApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('loads the invitation of a token and maps it', async () => {
    const invitation = firstValueFrom(api.getByToken('t/1'));
    const request = backend.expectOne(GROUP);
    request.flush({ invitation: DTO });

    expect(request.request.method).toBe('GET');
    expect(await invitation).toMatchObject({
      past: false,
      maxCompanions: 2,
      event: { startsAt: new Date('2027-06-12T16:00:00.000Z') },
    });
  });

  it('sends an answer with POST and gives the token of the new guest', async () => {
    const guestToken = firstValueFrom(
      api.answer('t/1', {
        name: 'Grace',
        response: 'accepted',
        companions: 1,
        childCompanions: 0,
        message: '',
      }),
    );
    const request = backend.expectOne(GROUP);
    request.flush({ guest: { token: 'personal' } });

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'Grace',
      response: 'accepted',
      companions: 1,
      childCompanions: 0,
      message: null,
    });
    expect(await guestToken).toBe('personal');
  });

  it('builds the addresses of an image, the calendar file and the preview', () => {
    expect(api.imageUrl('t/1', 'i/1')).toBe(`${GROUP}/images/i%2F1`);
    expect(api.calendarUrl('t/1')).toBe(`${GROUP}/calendar`);
    expect(api.previewImage('t/1')).toEqual({ url: `${GROUP}/preview`, width: 1200, height: 630 });
  });
});
