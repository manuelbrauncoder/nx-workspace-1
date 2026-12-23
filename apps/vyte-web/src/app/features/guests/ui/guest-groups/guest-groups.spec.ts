import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AppConfigService } from '@core/config/app-config';
import { Failure } from '@core/failure/failure';
import { loadI18nScopes } from '@core/i18n/testing/provide-i18n-testing';
import { AsyncState, failed, idle, loading, success } from '@core/state/async-state';
import { UiConfirmDialogService } from '@shared/ui/confirm-dialog/confirm-dialog.service';
import { UiDialogService } from '@shared/ui/dialog/dialog.service';
import { UiToastService } from '@shared/ui/toast/toast.service';
import { Guest, GuestGroup, VyteEvent } from '../../model/guest';
import { GuestsStore } from '../../state/guests.store';
import { guestListI18n } from '../guest-list/guest-list.i18n';
import { GuestGroups } from './guest-groups';
import { guestGroupsI18n } from './guest-groups.i18n';

const EVENT = {
  id: 'e1',
  title: 'Sommerfest',
  timeZone: 'Europe/Berlin',
  startsAt: new Date('2027-03-13T18:00:00.000Z'),
  allDay: false,
  past: false,
} as VyteEvent;

const group = (id: string, name: string, overrides: Partial<GuestGroup> = {}): GuestGroup => ({
  id,
  name,
  maxCompanions: 0,
  startTime: null,
  maxGuests: null,
  token: `token-${id}`,
  createdAt: new Date('2026-11-01T09:00:00.000Z'),
  updatedAt: new Date('2026-11-01T09:00:00.000Z'),
  ...overrides,
});

const GROUPS = [group('gr1', 'Kollegium'), group('gr2', 'Familie', { startTime: '18:30' })];
const GUESTS = [
  { id: 'g1', groupId: 'gr2' },
  { id: 'g2', groupId: 'gr2' },
  { id: 'g3', groupId: null },
] as Guest[];

describe('GuestGroups', () => {
  const store = {
    select: vi.fn(),
    reload: vi.fn(),
    resetMutations: vi.fn(),
    createGroup: vi.fn(),
    updateGroup: vi.fn(),
    deleteGroup: vi.fn(),
    renewGroupToken: vi.fn(),
    deleteGroupToken: vi.fn(),
  };
  const open = vi.fn();
  const confirm = vi.fn();
  const toast = { success: vi.fn(), error: vi.fn() };
  const settle = () => TestBed.inject(ApplicationRef).whenStable();

  beforeEach(() => vi.resetAllMocks());
  afterEach(() => vi.unstubAllGlobals());

  async function render(
    options: {
      event?: Partial<VyteEvent>;
      groups?: GuestGroup[];
      groupsState?: AsyncState;
      guestsState?: AsyncState;
      mutationState?: AsyncState;
    } = {},
  ) {
    const groups = signal(options.groups ?? GROUPS);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: GuestsStore,
          useValue: {
            ...store,
            event: signal({ ...EVENT, ...options.event }),
            eventState: signal(success()),
            guests: signal(GUESTS),
            guestsState: signal(options.guestsState ?? success()),
            groups,
            groupsState: signal(options.groupsState ?? success()),
            groupMutationState: signal(options.mutationState ?? idle()),
          },
        },
        { provide: AppConfigService, useValue: { siteUrl: 'https://vyte.example.com' } },
        { provide: UiDialogService, useValue: { open } },
        { provide: UiConfirmDialogService, useValue: { confirm } },
        { provide: UiToastService, useValue: toast },
      ],
    });
    await loadI18nScopes(guestListI18n, guestGroupsI18n);
    const fixture = TestBed.createComponent(GuestGroups);
    fixture.componentRef.setInput('id', 'e1');
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    return { element: fixture.nativeElement as HTMLElement, groups };
  }

  const button = (element: HTMLElement, label: string) =>
    Array.from(element.querySelectorAll<HTMLButtonElement>('button')).find(
      (candidate) =>
        candidate.getAttribute('aria-label') === label || candidate.textContent?.trim() === label,
    )!;

  async function pick(element: HTMLElement, name: string, action: string): Promise<void> {
    button(element, `Aktionen für die Gruppe ${name}`).click();
    await settle();
    Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))
      .find((item) => item.textContent?.trim() === action)!
      .click();
    await settle();
  }

  it('lists the groups by name with their number of guests', async () => {
    const { element } = await render();

    expect(store.select).toHaveBeenCalledWith('e1');
    const rows = Array.from(element.querySelectorAll('app-guest-group-row'));
    expect(rows.map((row) => row.querySelector('h3')?.textContent?.trim())).toEqual([
      'Familie',
      'Kollegium',
    ]);
    expect(rows[0]?.textContent).toContain('2 Gäste');
    expect(rows[1]?.textContent).toContain('0 Gäste');
  });

  it('leads back to the guest list', async () => {
    const { element } = await render();

    expect(element.querySelector('.guest-groups__back')?.getAttribute('href')).toBe(
      '/events/e1/guests',
    );
  });

  it('invites to create the first group', async () => {
    const { element } = await render({ groups: [] });

    expect(element.textContent).toContain('Noch keine Gruppen');
    expect(button(element, 'Gruppe anlegen')).toBeDefined();
  });

  it('creates a group through the dialog and moves on to its link', async () => {
    const added = group('gr3', 'Freunde');
    const { element, groups } = await render({ event: { allDay: true } });
    open.mockImplementation(() => {
      groups.update((existing) => [...existing, added]);
      return { closed: Promise.resolve(added) };
    });

    button(element, 'Gruppe anlegen').click();
    await settle();

    const { data } = open.mock.calls[0]![1];
    expect(data).toMatchObject({ group: undefined, allDay: true });
    const draft = { name: 'Freunde', maxCompanions: 0, startTime: null, maxGuests: 5 };
    data.save(draft);
    expect(store.createGroup).toHaveBeenCalledWith(draft);
    expect(toast.success).toHaveBeenCalledWith('Gruppe Freunde angelegt');
    await vi.waitFor(() =>
      expect(document.activeElement?.getAttribute('aria-label')).toBe(
        'Link kopieren für die Gruppe Freunde',
      ),
    );
  });

  it('drops the failure of a dialog that was cancelled', async () => {
    open.mockReturnValue({ closed: Promise.resolve(undefined) });
    const { element } = await render();

    button(element, 'Gruppe anlegen').click();
    await settle();

    // Once before the dialog opens, once after it closed.
    expect(store.resetMutations).toHaveBeenCalledTimes(2);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('edits a group through the same dialog', async () => {
    open.mockReturnValue({ closed: Promise.resolve(GROUPS[0]) });
    const { element } = await render();

    await pick(element, 'Kollegium', 'Bearbeiten');

    const { data } = open.mock.calls[0]![1];
    expect(data.group.id).toBe('gr1');
    data.save({});
    expect(store.updateGroup).toHaveBeenCalledWith('gr1', {});
    expect(toast.success).toHaveBeenCalledWith('Gruppe Kollegium gespeichert');
  });

  it('copies the shared link, and says so when that fails', async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error());
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const { element } = await render();

    button(element, 'Link kopieren für die Gruppe Familie').click();
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Link der Gruppe Familie kopiert'),
    );
    expect(writeText).toHaveBeenCalledWith('https://vyte.example.com/join/token-gr2');

    button(element, 'Link kopieren für die Gruppe Familie').click();
    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Der Link konnte nicht kopiert werden'),
    );
  });

  it('shares the link without the name of the group', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { share });
    const { element } = await render();

    await pick(element, 'Familie', 'Teilen');

    const shared = share.mock.calls[0]![0];
    expect(shared.url).toBe('https://vyte.example.com/join/token-gr2');
    expect(JSON.stringify(shared)).not.toContain('Familie');
  });

  it('shows the link as a QR code for a group', async () => {
    const { element } = await render();

    await pick(element, 'Familie', 'QR-Code zeigen');

    expect(open.mock.calls[0]![1].data).toEqual({
      name: 'Familie',
      url: 'https://vyte.example.com/join/token-gr2',
      group: true,
    });
  });

  it('opens the guest list with the guests of the group', async () => {
    const { element } = await render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    await pick(element, 'Familie', 'Gäste zeigen');

    expect(navigate).toHaveBeenCalledWith(['/events', 'e1', 'guests'], {
      queryParams: { group: 'gr2' },
    });
  });

  it('asks before renewing, turning off and deleting, and does nothing on a no', async () => {
    confirm.mockResolvedValue(false);
    const { element } = await render();

    await pick(element, 'Familie', 'Link erneuern');
    await pick(element, 'Familie', 'Link ausschalten');
    await pick(element, 'Familie', 'Löschen');

    expect(confirm).toHaveBeenCalledTimes(3);
    expect(store.renewGroupToken).not.toHaveBeenCalled();
    expect(store.deleteGroupToken).not.toHaveBeenCalled();
    expect(store.deleteGroup).not.toHaveBeenCalled();
  });

  it('renews and turns off after a yes', async () => {
    confirm.mockResolvedValue(true);
    store.renewGroupToken.mockResolvedValue(GROUPS[1]);
    store.deleteGroupToken.mockResolvedValue(GROUPS[1]);
    const { element } = await render();

    await pick(element, 'Familie', 'Link erneuern');
    expect(store.renewGroupToken).toHaveBeenCalledWith('gr2');
    expect(toast.success).toHaveBeenCalledWith('Neuer Link für die Gruppe Familie erstellt');

    await pick(element, 'Familie', 'Link ausschalten');
    expect(store.deleteGroupToken).toHaveBeenCalledWith('gr2');
    expect(toast.success).toHaveBeenCalledWith('Link der Gruppe Familie ausgeschaltet');
  });

  it('says that the guests stay when deleting, and what happens to their start time', async () => {
    confirm.mockResolvedValue(true);
    store.deleteGroup.mockResolvedValue(true);
    const { element } = await render();

    await pick(element, 'Kollegium', 'Löschen');
    expect(confirm.mock.calls[0]![0].description).toContain('bleiben auf der Liste');
    expect(confirm.mock.calls[0]![0].description).not.toContain('Beginn des Events');
    expect(store.deleteGroup).toHaveBeenCalledWith('gr1');
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('guest-groups-heading'));

    await pick(element, 'Familie', 'Löschen');
    expect(confirm.mock.calls[1]![0].description).toContain('Beginn des Events');
  });

  it('turns a link on again without asking, but not twice at once', async () => {
    const off = [group('gr1', 'Kollegium', { token: null })];
    const { element, groups } = await render({ groups: off });
    store.renewGroupToken.mockImplementation(async () => {
      groups.set([GROUPS[0]!]);
      return GROUPS[0];
    });

    button(element, 'Link einschalten für die Gruppe Kollegium').click();
    await settle();
    expect(store.renewGroupToken).toHaveBeenCalledWith('gr1');
    expect(confirm).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('Neuer Link für die Gruppe Kollegium eingeschaltet');
    // The button is gone, copying the new link takes its place.
    await vi.waitFor(() =>
      expect(document.activeElement?.getAttribute('aria-label')).toBe(
        'Link kopieren für die Gruppe Kollegium',
      ),
    );

    TestBed.resetTestingModule();
    store.renewGroupToken.mockClear();
    const busy = await render({ groups: off, mutationState: loading() });
    button(busy.element, 'Link einschalten für die Gruppe Kollegium').click();
    expect(store.renewGroupToken).not.toHaveBeenCalled();
  });

  it('only turns links off after the event', async () => {
    confirm.mockResolvedValue(true);
    const { element, groups } = await render({ event: { past: true } });
    store.deleteGroupToken.mockImplementation(async () => {
      groups.set([GROUPS[0]!, { ...GROUPS[1]!, token: null }]);
      return groups()[1];
    });

    expect(element.textContent).toContain('Das Event ist vorbei');
    expect(button(element, 'Gruppe anlegen')).toBeUndefined();
    expect(element.querySelectorAll('button')).toHaveLength(2);

    button(element, 'Link ausschalten für die Gruppe Familie').click();
    await settle();
    expect(confirm.mock.calls[0]![0].description).toContain('nicht wieder einschalten');
    expect(store.deleteGroupToken).toHaveBeenCalledWith('gr2');
    expect(document.activeElement?.id).toBe('guest-groups-heading');
    await expect(element).toBeAccessible();
  });

  it('shows failures of loading and of a change', async () => {
    const { element } = await render({
      groupsState: failed(new Failure('server', 'Down')),
      mutationState: failed(new Failure('conflict', 'Past')),
    });

    expect(element.textContent).toContain('Die Gruppen konnten nicht geladen werden');
    expect(element.textContent).toContain('Das geht gerade nicht');
    button(element, 'Erneut versuchen').click();
    expect(store.reload).toHaveBeenCalledOnce();
  });

  it.each([loading(), failed(new Failure('server', 'Down'))])(
    'does not offer to create a group before the groups are there ($loadingState)',
    async (groupsState) => {
      const { element } = await render({ groups: [], groupsState });

      expect(button(element, 'Gruppe anlegen')).toBeUndefined();
    },
  );

  it('has no accessibility violations', async () => {
    const { element } = await render();

    await expect(element).toBeAccessible();
  });
});
