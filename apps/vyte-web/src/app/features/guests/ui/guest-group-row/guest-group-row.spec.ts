import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { loadI18nScopes } from '@core/i18n/testing/provide-i18n-testing';
import { GuestGroup } from '../../model/guest';
import { guestGroupsI18n } from '../guest-groups/guest-groups.i18n';
import { GuestGroupRow } from './guest-group-row';

const GROUP: GuestGroup = {
  id: 'gr1',
  name: 'Familie',
  maxCompanions: 0,
  startTime: null,
  maxGuests: null,
  token: 'token-1',
  createdAt: new Date('2026-11-01T09:00:00.000Z'),
  updatedAt: new Date('2026-11-01T09:00:00.000Z'),
};

describe('GuestGroupRow', () => {
  async function render(group: Partial<GuestGroup> = {}, inputs: Record<string, unknown> = {}) {
    await loadI18nScopes(guestGroupsI18n);
    const fixture = TestBed.createComponent(GuestGroupRow);
    fixture.componentRef.setInput('group', { ...GROUP, ...group });
    for (const [name, value] of Object.entries({ guestCount: 3, ...inputs })) {
      fixture.componentRef.setInput(name, value);
    }
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const facts = () =>
      Array.from(element.querySelectorAll('.guest-group-row__facts p'), (fact) =>
        fact.textContent?.trim(),
      );
    return { fixture, element, facts };
  }

  async function openMenu(element: HTMLElement): Promise<HTMLElement[]> {
    element
      .querySelector<HTMLButtonElement>('button[aria-label="Aktionen für die Gruppe Familie"]')!
      .click();
    await TestBed.inject(ApplicationRef).whenStable();
    return Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'));
  }
  const labels = (items: HTMLElement[]) => items.map((item) => item.textContent?.trim());

  it('shows the name, the number of guests and what the link allows', async () => {
    const { element, facts } = await render();

    expect(element.querySelector('h3')?.textContent?.trim()).toBe('Familie');
    expect(facts()).toEqual(['3 Gäste', 'Über den Link ohne Begleitung']);
  });

  it('shows limit, start time and allowance when they are set', async () => {
    const { facts } = await render({ maxGuests: 20, startTime: '18:30', maxCompanions: 2 });

    expect(facts()).toEqual([
      '3 von höchstens 20 Gästen',
      'Beginn 18:30 Uhr',
      'Über den Link je bis zu 2 Begleitungen',
    ]);
  });

  it('hides the start time for an all-day event', async () => {
    const { element } = await render({ startTime: '18:30' }, { allDay: true });

    expect(element.textContent).not.toContain('18:30');
  });

  it('says when the group is full and when the link is off', async () => {
    const full = await render({ maxGuests: 3 });
    expect(full.facts()).toContain('Voll, der Link nimmt keine Antworten mehr an');

    const off = await render({ maxGuests: 3, token: null });
    expect(off.facts()).toContain('Link ist aus');
    expect(off.facts()).not.toContain('Voll, der Link nimmt keine Antworten mehr an');
  });

  it('copies the link from the row and has the rest in the menu', async () => {
    const { fixture, element } = await render({}, { canShare: true });
    const copied = vi.fn();
    const removed = vi.fn();
    fixture.componentInstance.copyLink.subscribe(copied);
    fixture.componentInstance.remove.subscribe(removed);

    element
      .querySelector<HTMLButtonElement>(
        'button[aria-label="Link kopieren für die Gruppe Familie"]',
      )!
      .click();
    expect(copied).toHaveBeenCalledOnce();

    const items = await openMenu(element);
    expect(labels(items)).toEqual([
      'Teilen',
      'QR-Code zeigen',
      'Gäste zeigen',
      'Bearbeiten',
      'Link erneuern',
      'Link ausschalten',
      'Löschen',
    ]);
    items.at(-1)!.click();
    expect(removed).toHaveBeenCalledOnce();
  });

  it('offers to turn the link on while it is off, and nothing that needs it', async () => {
    const { fixture, element } = await render({ token: null }, { canShare: true, guestCount: 0 });
    const turnedOn = vi.fn();
    fixture.componentInstance.turnOnLink.subscribe(turnedOn);

    element
      .querySelector<HTMLButtonElement>(
        'button[aria-label="Link einschalten für die Gruppe Familie"]',
      )!
      .click();

    expect(turnedOn).toHaveBeenCalledOnce();
    expect(labels(await openMenu(element))).toEqual(['Bearbeiten', 'Löschen']);
  });

  it('only turns the link off after the event', async () => {
    const { fixture, element } = await render({}, { readonly: true });
    const turnedOff = vi.fn();
    fixture.componentInstance.turnOffLink.subscribe(turnedOff);

    const buttons = element.querySelectorAll('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]?.getAttribute('aria-label')).toBe('Link ausschalten für die Gruppe Familie');
    buttons[0]!.click();
    expect(turnedOff).toHaveBeenCalledOnce();

    const off = await render({ token: null }, { readonly: true });
    expect(off.element.querySelector('button')).toBeNull();
  });

  it('has no accessibility violations', async () => {
    const { element } = await render({ maxGuests: 3, startTime: '18:30' });

    await expect(element).toBeAccessible();
  });
});
