import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding, withRouterConfig } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EventsApi } from '@api/events/events.api';
import { GuestGroupsApi } from '@api/guest-groups/guest-groups.api';
import { GuestsApi } from '@api/guests/guests.api';
import { AppConfigService } from '@core/config/app-config';
import { UiDialogService } from '@shared/ui/dialog/dialog.service';
import { of } from 'rxjs';
import { guestsRoutes } from '../../guests.routes';
import { VyteEvent } from '../../model/guest';

@Component({ selector: 'app-other-page', template: '' })
class OtherPage {}

describe('GuestGroups with the real store', () => {
  it('loads the event again on coming back, e.g. after it was changed from all-day to a time', async () => {
    let event = {
      id: 'e1',
      title: 'Sommerfest',
      allDay: true,
      past: false,
      startsAt: new Date('2027-03-13T18:00:00.000Z'),
      timeZone: 'Europe/Berlin',
    } as VyteEvent;
    const open = vi.fn().mockReturnValue({ closed: new Promise(() => undefined) });
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'events/:id/edit', component: OtherPage },
            { path: 'events/:id/guests', children: guestsRoutes },
          ],
          withComponentInputBinding(),
          withRouterConfig({ paramsInheritanceStrategy: 'always' }),
        ),
        { provide: EventsApi, useValue: { getById: () => of(event) } },
        { provide: GuestsApi, useValue: { getAll: () => of([]), exportUrl: () => 'export' } },
        { provide: GuestGroupsApi, useValue: { getAll: () => of([]) } },
        { provide: AppConfigService, useValue: { siteUrl: 'https://vyte.example.com' } },
        { provide: UiDialogService, useValue: { open } },
      ],
    });
    const harness = await RouterTestingHarness.create('/events/e1/guests/groups');
    const create = async () => {
      await harness.fixture.whenStable();
      Array.from(harness.routeNativeElement!.querySelectorAll('button'))
        .find((button) => button.textContent?.trim() === 'Gruppe anlegen')!
        .click();
      return open.mock.lastCall![1].data;
    };
    expect((await create()).allDay).toBe(true);

    await harness.navigateByUrl('/events/e1/edit');
    event = { ...event, allDay: false };
    await harness.navigateByUrl('/events/e1/guests/groups');

    expect((await create()).allDay).toBe(false);
  });
});
