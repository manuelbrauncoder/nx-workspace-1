import { ApplicationRef, RESPONSE_INIT, signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Failure } from '@core/failure/failure';
import { loadI18nScopes } from '@core/i18n/testing/provide-i18n-testing';
import { SeoService } from '@core/seo/seo.service';
import { AsyncState, failed, idle, loading, success } from '@core/state/async-state';
import { GroupInvitation, InvitationEvent, UpcomingGroupInvitation } from '../../model/invitation';
import { ANSWERED_THROUGH_GROUP } from '../../model/personal-link';
import { GroupInvitationStore } from '../../state/group-invitation.store';
import { rsvpI18n } from '../rsvp/rsvp.i18n';
import { Join } from './join';
import { joinI18n } from './join.i18n';

const EVENT: InvitationEvent = {
  title: 'Sommerfest',
  description: '<p>Wir grillen im Garten</p>',
  locationName: 'Alte Mühle',
  address: 'Mühlweg 1\n12345 Musterstadt',
  allDay: false,
  startsAt: new Date('2027-03-13T18:00:00.000Z'),
  endsAt: null,
  timeZone: 'Europe/Berlin',
  rsvpDeadline: null,
  images: [{ id: 'i1', width: 1600, height: 900, position: 0 }],
  hosts: ['Anna'],
};

const invitation = (overrides: Partial<UpcomingGroupInvitation> = {}): UpcomingGroupInvitation => ({
  past: false,
  open: true,
  answersUntil: new Date('2027-03-01T22:59:00.000Z'),
  full: false,
  maxCompanions: 2,
  event: EVENT,
  ...overrides,
});

const PREVIEW = {
  url: 'https://api.example.com/group-invitations/tok/preview',
  width: 1200,
  height: 630,
};

describe('Join', () => {
  const select = vi.fn();
  const reload = vi.fn();
  const answer = vi.fn();
  const setPage = vi.fn();
  const navigate = vi.fn();
  const settle = () => TestBed.inject(ApplicationRef).whenStable();

  beforeEach(() => vi.resetAllMocks());

  async function render(
    current: GroupInvitation | undefined,
    options: { state?: AsyncState; answerMutationState?: AsyncState } = {},
  ) {
    const response: ResponseInit = {};
    TestBed.configureTestingModule({
      providers: [
        {
          provide: GroupInvitationStore,
          useValue: {
            select,
            reload,
            answer,
            invitation: signal(current),
            invitationState: signal(options.state ?? (current ? success() : loading())),
            answerMutationState: signal(options.answerMutationState ?? idle()),
            previewImage: () => PREVIEW,
            imageUrl: (id: string) => `https://api.example.com/group-invitations/tok/images/${id}`,
            calendarUrl: () => 'https://api.example.com/group-invitations/tok/calendar',
          },
        },
        { provide: SeoService, useValue: { setPage } },
        { provide: RESPONSE_INIT, useValue: response },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockImplementation(navigate);
    await loadI18nScopes(rsvpI18n, joinI18n);
    const fixture = TestBed.createComponent(Join);
    fixture.componentRef.setInput('token', 'tok');
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const store = TestBed.inject(GroupInvitationStore) as unknown as {
      invitation: WritableSignal<GroupInvitation | undefined>;
      answerMutationState: WritableSignal<AsyncState>;
    };
    return { element, store, response };
  }

  const heading = (element: HTMLElement) => element.querySelector('h1')?.textContent?.trim();

  async function type(element: HTMLElement, selector: string, value: string): Promise<void> {
    const control = element.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
    control.value = value;
    control.dispatchEvent(new Event('input'));
    await settle();
  }

  async function choose(element: HTMLElement, label: string): Promise<void> {
    Array.from(element.querySelectorAll<HTMLLabelElement>('label.form-radio-group__option'))
      .find((candidate) => candidate.textContent?.includes(label))!
      .click();
    await settle();
  }

  const press = (element: HTMLElement) =>
    element.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));

  async function submit(element: HTMLElement): Promise<void> {
    press(element);
    await settle();
  }

  it('selects the token of the route', async () => {
    await render(undefined);

    expect(select).toHaveBeenCalledWith('tok');
  });

  it('previews the shared link with title, date, place and cover', async () => {
    await render(invitation());

    expect(setPage).toHaveBeenLastCalledWith({
      title: 'Sommerfest',
      description: expect.stringMatching(/2027, Alte Mühle\./),
      image: { ...PREVIEW, alt: 'Titelbild: Sommerfest' },
    });
  });

  it('shows the invitation with the form and the deadline', async () => {
    const { element } = await render(invitation());

    expect(heading(element)).toBe('Sommerfest');
    expect(element.textContent).toContain('Du bist eingeladen!');
    expect(element.textContent).toContain('Anna will mit dir feiern.');
    expect(element.textContent).toContain('ab 19:00 Uhr');
    expect(element.textContent).toContain('Wir grillen im Garten');
    expect(element.querySelector('.rsvp__cover img')?.getAttribute('src')).toBe(
      'https://api.example.com/group-invitations/tok/images/i1',
    );
    expect(element.querySelector('a[download]')?.getAttribute('href')).toBe(
      'https://api.example.com/group-invitations/tok/calendar',
    );
    expect(element.querySelector('form')?.textContent).toContain('Sag bis Mo., 1. März 2027');
    expect(element.querySelector('form')?.textContent).toContain('Schon geantwortet?');
    expect(element.querySelector('input[autocomplete="name"]')).not.toBeNull();
  });

  describe('answering', () => {
    it('asks for a name and an answer before sending', async () => {
      const { element } = await render(invitation());

      await type(element, 'input[autocomplete="name"]', '   ');
      await submit(element);

      expect(answer).not.toHaveBeenCalled();
      expect(element.textContent).toContain('Bitte gib deinen Namen ein.');
      expect(element.textContent).toContain('Bitte wähle, ob du kommst.');
      expect(document.activeElement).toBe(element.querySelector('input[autocomplete="name"]'));
    });

    it('refuses a name that is too long', async () => {
      const { element } = await render(invitation());

      await type(element, 'input[autocomplete="name"]', 'x'.repeat(101));
      await choose(element, 'Klappt nicht');
      await submit(element);

      expect(answer).not.toHaveBeenCalled();
      expect(element.textContent).toContain('Höchstens 100 Zeichen.');
    });

    it('hides the companions when the group allows none', async () => {
      const { element } = await render(invitation({ maxCompanions: 0 }));

      await choose(element, 'Bin dabei');

      expect(element.querySelector('app-form-stepper')).toBeNull();
    });

    it('sends the answer and replaces the page with the personal one', async () => {
      answer.mockResolvedValue('personal');
      navigate.mockResolvedValue(true);
      const { element } = await render(invitation());

      await type(element, 'input[autocomplete="name"]', 'Ada');
      await choose(element, 'Bin dabei');
      element.querySelector<HTMLButtonElement>('button[aria-label="Ein Kind mehr"]')!.click();
      await settle();
      await type(element, 'textarea', 'Bis dann');
      await submit(element);

      expect(answer).toHaveBeenCalledExactlyOnceWith({
        name: 'Ada',
        response: 'accepted',
        companions: 1,
        childCompanions: 1,
        message: 'Bis dann',
      });
      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/rsvp', 'personal'], {
        replaceUrl: true,
        info: ANSWERED_THROUGH_GROUP,
      });
    });

    it('sends once and stays busy until the page has changed', async () => {
      answer.mockResolvedValue('personal');
      let changed!: (value: boolean) => void;
      navigate.mockReturnValue(new Promise<boolean>((resolve) => (changed = resolve)));
      const { element } = await render(invitation());
      await type(element, 'input[autocomplete="name"]', 'Ada');
      await choose(element, 'Klappt nicht');

      press(element);
      press(element);
      await vi.waitFor(() => expect(navigate).toHaveBeenCalled());
      press(element);
      await settle();

      expect(answer).toHaveBeenCalledTimes(1);
      expect(element.querySelector('button[type="submit"]')?.getAttribute('aria-busy')).toBe(
        'true',
      );
      changed(true);
    });

    it('explains in place of the form that the last place is gone, and focuses it', async () => {
      const { element, store } = await render(invitation());
      answer.mockImplementation(async () => {
        store.invitation.set(invitation({ full: true }));
        store.answerMutationState.set(failed(new Failure('conflict', 'Full')));
      });
      await type(element, 'input[autocomplete="name"]', 'Ada');
      await choose(element, 'Bin dabei');

      await submit(element);
      await settle();

      expect(element.querySelector('form')).toBeNull();
      expect(document.activeElement?.textContent?.trim()).toBe('Es sind keine Plätze mehr frei');
      expect(navigate).not.toHaveBeenCalled();
    });

    it.each([
      ['conflict', 'Über diesen Link kann inzwischen niemand mehr antworten.'],
      ['not-found', 'Der Link ist inzwischen nicht mehr gültig.'],
      ['server', 'Deine Antwort konnte nicht gesendet werden'],
    ] as const)('stays on the form and shows a %s failure', async (kind, text) => {
      const { element } = await render(invitation(), {
        answerMutationState: failed(new Failure(kind, 'Failed')),
      });

      expect(element.querySelector('form')).not.toBeNull();
      expect(element.querySelector('app-failure-alert')?.textContent).toContain(text);
    });
  });

  describe('without a form', () => {
    it('says that no places are left', async () => {
      const { element } = await render(invitation({ full: true }));

      expect(heading(element)).toBe('Sommerfest');
      expect(element.querySelector('form')).toBeNull();
      expect(element.querySelector('#join-status-heading')?.textContent?.trim()).toBe(
        'Es sind keine Plätze mehr frei',
      );
      expect(element.textContent).toContain('über deinen persönlichen Link');
    });

    it('says that answers are closed, also when the group is full', async () => {
      const { element } = await render(invitation({ open: false, full: true }));

      expect(element.querySelector('form')).toBeNull();
      expect(element.querySelector('#join-status-heading')?.textContent?.trim()).toBe(
        'Antworten ist nicht mehr möglich',
      );
    });

    it('says that the event is over', async () => {
      const { element } = await render({ past: true, event: { title: 'Sommerfest' } });

      expect(heading(element)).toBe('Das Event ist vorbei');
      expect(element.querySelector('form')).toBeNull();
      expect(setPage).toHaveBeenLastCalledWith({ title: 'Sommerfest' });
    });

    it('says that the link was not found, with status 404 and no retry', async () => {
      const { element, response } = await render(undefined, {
        state: failed(new Failure('not-found', 'Unknown token')),
      });

      expect(heading(element)).toBe('Einladung nicht gefunden');
      expect(element.textContent).toContain('erneuert oder ausgeschaltet');
      expect(element.querySelector('button')).toBeNull();
      expect(response.status).toBe(404);
    });

    it('offers a retry for another failure', async () => {
      const { element } = await render(undefined, { state: failed(new Failure('server', 'Down')) });

      expect(heading(element)).toBe('Einladung');
      element.querySelector('button')!.click();
      expect(reload).toHaveBeenCalledTimes(1);
    });
  });

  describe('accessibility', () => {
    it('has no violations for the form with errors, steppers and a failure', async () => {
      const { element } = await render(invitation(), {
        answerMutationState: failed(new Failure('conflict', 'Closed')),
      });
      await choose(element, 'Bin dabei');
      await submit(element);

      await expect(element).toBeAccessible();
    });

    it.each(['not-found', 'server'] as const)(
      'has no violations for a %s failure',
      async (kind) => {
        const { element } = await render(undefined, { state: failed(new Failure(kind, 'Failed')) });

        await expect(element).toBeAccessible();
      },
    );

    it.each<[string, GroupInvitation]>([
      ['closed answers', invitation({ open: false })],
      ['a full group', invitation({ full: true })],
      ['a past event', { past: true, event: { title: 'Sommerfest' } }],
    ])('has no violations for %s', async (_, current) => {
      const { element } = await render(current);

      await expect(element).toBeAccessible();
    });
  });
});
