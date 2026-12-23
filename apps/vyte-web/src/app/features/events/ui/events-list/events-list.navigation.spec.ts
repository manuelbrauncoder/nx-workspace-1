import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EventsApi } from '@api/events/events.api';
import { AuthStore } from '@features/auth/public-api';
import { UiConfirmDialogService } from '@shared/ui/confirm-dialog/confirm-dialog.service';
import { of } from 'rxjs';
import { eventsRoutes } from '../../events.routes';
import { VyteEvent } from '../../model/event';
import { EventFrame } from '../event-frame/event-frame';

const event = (id: string, title: string): VyteEvent =>
  ({
    id,
    title,
    description: '',
    locationName: 'Alte Mühle',
    address: null,
    allDay: false,
    startsAt: new Date('2027-03-14T18:00:00.000Z'),
    endsAt: null,
    timeZone: 'Europe/Berlin',
    rsvpDeadline: null,
    role: 'owner',
    past: false,
    images: [],
    counts: { invited: 0, coming: 0, comingChildren: 0, declined: 0, pending: 0, atMost: 0 },
  }) as unknown as VyteEvent;

describe('EventsList with the real stores', () => {
  it('no longer shows an event that was deleted in its frame', async () => {
    let events = [event('e1', 'Sommerfest'), event('e2', 'Hochzeit')];
    TestBed.configureTestingModule({
      providers: [
        // The same order as in `app.routes.ts`: list and frame each have a store of their own.
        provideRouter(
          [
            { path: 'events', children: eventsRoutes },
            { path: 'events/:id', component: EventFrame },
          ],
          withComponentInputBinding(),
        ),
        {
          provide: EventsApi,
          useValue: {
            getAll: () => of(events),
            getById: (id: string) => of(events.find((existing) => existing.id === id)!),
            delete: (id: string) => {
              events = events.filter((existing) => existing.id !== id);
              return of(undefined);
            },
          },
        },
        {
          provide: AuthStore,
          useValue: { me: signal({ id: 'u1' }), isDemo: signal(false) },
        },
        { provide: UiConfirmDialogService, useValue: { confirm: () => Promise.resolve(true) } },
      ],
    });
    const harness = await RouterTestingHarness.create('/events');
    await harness.fixture.whenStable();
    const text = () => harness.routeNativeElement!.textContent;
    expect(text()).toContain('Sommerfest');

    await harness.navigateByUrl('/events/e1');
    await harness.fixture.whenStable();
    harness
      .routeNativeElement!.querySelector<HTMLButtonElement>(
        'button[aria-label="Weitere Aktionen: Sommerfest"]',
      )!
      .click();
    await harness.fixture.whenStable();
    Array.from(document.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]'))
      .find((button) => button.textContent?.includes('Löschen'))!
      .click();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/events'));
    await harness.fixture.whenStable();

    expect(text()).toContain('Hochzeit');
    expect(text()).not.toContain('Sommerfest');
  });
});
