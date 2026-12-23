import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GroupInvitationsApi } from '@api/group-invitations/group-invitations.api';
import { Failure } from '@core/failure/failure';
import { Observable, of, Subject, throwError } from 'rxjs';
import { GroupAnswer, GroupInvitation, UpcomingGroupInvitation } from '../model/invitation';
import { GroupInvitationStore } from './group-invitation.store';

const INVITATION: UpcomingGroupInvitation = {
  past: false,
  open: true,
  answersUntil: new Date('2027-03-13T18:00:00.000Z'),
  full: false,
  maxCompanions: 2,
  event: {
    title: 'Sommerfest',
    description: '',
    locationName: null,
    address: null,
    allDay: false,
    startsAt: new Date('2027-03-13T18:00:00.000Z'),
    endsAt: null,
    timeZone: 'Europe/Berlin',
    rsvpDeadline: null,
    images: [],
    hosts: ['Anna'],
  },
};
const ANSWER: GroupAnswer = {
  name: 'Ada',
  response: 'accepted',
  companions: 1,
  childCompanions: 0,
  message: '',
};

describe('GroupInvitationStore', () => {
  const getByToken = vi.fn<(token: string) => Observable<GroupInvitation>>();
  const answer = vi.fn<(token: string, answer: GroupAnswer) => Observable<string>>();
  let store: GroupInvitationStore;
  const settle = () => TestBed.inject(ApplicationRef).whenStable();

  beforeEach(() => {
    vi.resetAllMocks();
    getByToken.mockReturnValue(of(INVITATION));
    answer.mockReturnValue(of('personal'));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: GroupInvitationsApi,
          useValue: {
            getByToken,
            answer,
            imageUrl: (token: string, id: string) => `images/${token}/${id}`,
            previewImage: (token: string) => ({
              url: `preview/${token}`,
              width: 1200,
              height: 630,
            }),
            calendarUrl: (token: string) => `calendar/${token}`,
          },
        },
        GroupInvitationStore,
      ],
    });
    store = TestBed.inject(GroupInvitationStore);
  });

  it('loads and sends nothing before a token is selected', async () => {
    await settle();

    expect(await store.answer(ANSWER)).toBeUndefined();
    expect(getByToken).not.toHaveBeenCalled();
    expect(answer).not.toHaveBeenCalled();
    expect(store.imageUrl('i1')).toBeUndefined();
    expect(store.previewImage()).toBeUndefined();
    expect(store.calendarUrl()).toBeUndefined();
  });

  it('loads the invitation of the token and gives its addresses', async () => {
    store.select('tok');
    await settle();

    expect(getByToken).toHaveBeenCalledExactlyOnceWith('tok');
    expect(store.invitation()).toEqual(INVITATION);
    expect(store.invitationState().loadingState).toBe('success');
    expect(store.imageUrl('i1')).toBe('images/tok/i1');
    expect(store.calendarUrl()).toBe('calendar/tok');
    expect(store.previewImage()).toEqual({ url: 'preview/tok', width: 1200, height: 630 });
  });

  it('exposes a failed load as a state and loads again on request', async () => {
    getByToken.mockReturnValue(throwError(() => new Failure('not-found', 'Unknown token')));
    store.select('bad');
    await settle();

    expect(store.invitation()).toBeUndefined();
    expect(store.invitationState().failure?.kind).toBe('not-found');

    getByToken.mockReturnValue(of(INVITATION));
    store.reload();
    await settle();
    expect(store.invitation()).toEqual(INVITATION);
  });

  it('gives the token of the personal link', async () => {
    store.select('tok');
    await settle();

    expect(await store.answer(ANSWER)).toBe('personal');

    expect(answer).toHaveBeenCalledExactlyOnceWith('tok', ANSWER);
    expect(store.answerMutationState().loadingState).toBe('success');
  });

  it('sends one request while another runs, and none after the guest exists', async () => {
    const response = new Subject<string>();
    answer.mockReturnValue(response);
    store.select('tok');
    await settle();

    const first = store.answer(ANSWER);
    expect(await store.answer(ANSWER)).toBeUndefined();
    response.next('personal');

    expect(await first).toBe('personal');
    expect(await store.answer(ANSWER)).toBe('personal');
    expect(answer).toHaveBeenCalledTimes(1);
  });

  it('reads the invitation again after a conflict, without the loading state', async () => {
    store.select('tok');
    await settle();
    answer.mockReturnValue(throwError(() => new Failure('conflict', 'Full')));
    const again = new Subject<GroupInvitation>();
    getByToken.mockReturnValue(again);

    const sent = store.answer(ANSWER);
    await Promise.resolve();
    expect(store.invitationState().loadingState).toBe('success');
    await vi.waitFor(() => expect(getByToken).toHaveBeenCalledTimes(2));
    again.next({ ...INVITATION, full: true });

    expect(await sent).toBeUndefined();
    expect(store.invitation()).toMatchObject({ full: true });
    expect(store.answerMutationState().failure?.kind).toBe('conflict');
  });

  it('keeps the invitation and the conflict when reading again fails', async () => {
    store.select('tok');
    await settle();
    answer.mockReturnValue(throwError(() => new Failure('conflict', 'Full')));
    getByToken.mockReturnValue(throwError(() => new Failure('network', 'Offline')));

    await store.answer(ANSWER);

    expect(store.invitation()).toEqual(INVITATION);
    expect(store.answerMutationState().failure?.kind).toBe('conflict');
  });

  it('keeps the invitation after another failure and can send again', async () => {
    store.select('tok');
    await settle();
    answer.mockReturnValueOnce(throwError(() => new Failure('network', 'Offline')));

    expect(await store.answer(ANSWER)).toBeUndefined();
    expect(store.answerMutationState().failure?.kind).toBe('network');
    expect(getByToken).toHaveBeenCalledTimes(1);

    expect(await store.answer(ANSWER)).toBe('personal');
  });

  it('forgets the answer with a new token', async () => {
    store.select('tok');
    await store.answer(ANSWER);

    store.select('other');
    expect(store.answerMutationState().loadingState).toBe('idle');
    await store.answer(ANSWER);
    expect(answer).toHaveBeenLastCalledWith('other', ANSWER);
  });
});
