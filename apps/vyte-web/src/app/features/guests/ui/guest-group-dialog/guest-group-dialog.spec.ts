import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Failure } from '@core/failure/failure';
import { loadI18nScopes } from '@core/i18n/testing/provide-i18n-testing';
import { AsyncState, failed, idle } from '@core/state/async-state';
import { provideUiDialogTesting } from '@shared/testing/dialog-testing';
import { GuestGroup } from '../../model/guest';
import { guestGroupsI18n } from '../guest-groups/guest-groups.i18n';
import { guestListI18n } from '../guest-list/guest-list.i18n';
import { GuestGroupDialog, GuestGroupDialogData } from './guest-group-dialog';

const GROUP: GuestGroup = {
  id: 'gr1',
  name: 'Familie',
  maxCompanions: 2,
  startTime: '18:30',
  maxGuests: 20,
  token: 'token-1',
  createdAt: new Date('2026-11-01T09:00:00.000Z'),
  updatedAt: new Date('2026-11-01T09:00:00.000Z'),
};

describe('GuestGroupDialog', () => {
  const close = vi.fn();
  const save = vi.fn();
  const settle = () => TestBed.inject(ApplicationRef).whenStable();

  beforeEach(() => vi.resetAllMocks());

  async function render(
    options: { group?: GuestGroup; allDay?: boolean; state?: AsyncState } = {},
  ) {
    const data: GuestGroupDialogData = {
      save,
      state: signal(options.state ?? idle()),
      group: options.group,
      allDay: options.allDay ?? false,
    };
    TestBed.configureTestingModule({ providers: provideUiDialogTesting({ data, close }) });
    await loadI18nScopes(guestListI18n, guestGroupsI18n);
    const fixture = TestBed.createComponent(GuestGroupDialog);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    /** The input with this label. */
    const field = (label: string) => {
      const found = Array.from(element.querySelectorAll('label')).find((candidate) =>
        candidate.textContent?.includes(label),
      );
      return found && element.querySelector<HTMLInputElement>(`#${found.htmlFor}`);
    };
    const type = async (label: string, value: string) => {
      const input = field(label)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await settle();
    };
    const submit = async () => {
      element.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
    };
    return { element, field, type, submit };
  }

  it('creates a group with limit and start time', async () => {
    save.mockResolvedValue(GROUP);
    const { element, type, submit } = await render();
    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Gruppe anlegen');

    await type('Name', 'Familie');
    await type('Beginn für die Gruppe', '18:30');
    await type('Höchstens so viele Gäste', ' 20 ');
    element.querySelector<HTMLButtonElement>('button[aria-label="Eine Begleitung mehr"]')!.click();
    await submit();

    expect(save).toHaveBeenCalledWith({
      name: 'Familie',
      maxCompanions: 1,
      startTime: '18:30',
      maxGuests: 20,
    });
    expect(close).toHaveBeenCalledWith(GROUP);
  });

  it('sends no time and no limit for empty fields', async () => {
    const { type, submit } = await render();

    await type('Name', 'Freunde');
    await submit();

    expect(save).toHaveBeenCalledWith({
      name: 'Freunde',
      maxCompanions: 0,
      startTime: null,
      maxGuests: null,
    });
    // `save` gave no group back: it failed, the dialog stays.
    expect(close).not.toHaveBeenCalled();
  });

  it('edits a group and says that a new allowance only counts for new answers', async () => {
    const { element, field, type, submit } = await render({ group: GROUP });

    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Gruppe Familie bearbeiten');
    expect(field('Name')?.value).toBe('Familie');
    expect(field('Beginn für die Gruppe')?.value).toBe('18:30');
    expect(field('Höchstens so viele Gäste')?.value).toBe('20');
    expect(element.textContent).toContain('gilt nur für neue Antworten');

    await type('Höchstens so viele Gäste', '');
    await submit();

    expect(save).toHaveBeenCalledWith({
      name: 'Familie',
      maxCompanions: 2,
      startTime: '18:30',
      maxGuests: null,
    });
  });

  it('has no time field for an all-day event and keeps the saved time', async () => {
    const { element, field, submit } = await render({ group: GROUP, allDay: true });

    expect(field('Beginn für die Gruppe')).toBeUndefined();
    expect(element.textContent).toContain('Das Event ist ganztägig');
    await submit();

    expect(save).toHaveBeenCalledWith(expect.objectContaining({ startTime: '18:30' }));
  });

  it('asks for a name', async () => {
    const { element, submit } = await render();

    await submit();

    expect(save).not.toHaveBeenCalled();
    expect(element.textContent).toContain('Bitte gib einen Namen ein.');
  });

  it.each(['0', '501', '2,5', '-3', 'viele'])('refuses %s as a limit', async (limit) => {
    const { element, type, submit } = await render();

    await type('Name', 'Familie');
    await type('Höchstens so viele Gäste', limit);
    await submit();

    expect(save).not.toHaveBeenCalled();
    expect(element.textContent).toContain('Bitte gib eine ganze Zahl von 1 bis 500 ein.');
  });

  it('explains a conflict and a start after the end of the event', async () => {
    const conflict = await render({ state: failed(new Failure('conflict', 'Full')) });
    expect(conflict.element.textContent).toContain('hat schon 20 Gruppen');

    TestBed.resetTestingModule();
    const late = await render({ state: failed(new Failure('bad-request', 'Validation failed')) });
    expect(late.element.textContent).toContain('muss vor dem Ende des Events liegen');
  });

  it('has no accessibility violations, also with errors', async () => {
    const { element, submit } = await render();
    await expect(element).toBeAccessible();

    await submit();
    await expect(element).toBeAccessible();
  });
});
