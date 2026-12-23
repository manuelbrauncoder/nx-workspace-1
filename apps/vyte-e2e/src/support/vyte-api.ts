import type { APIRequestContext, APIResponse } from '@playwright/test';
import type { CreateEventDto, EventDto } from '@vyte/contracts/events';
import type { CreateGuestGroupDto, GuestGroupDto } from '@vyte/contracts/guest-groups';
import type { CreateGuestDto, GuestDto } from '@vyte/contracts/guests';
import { randomUUID } from 'node:crypto';
import { API_ORIGIN } from './env';

const API = `${API_ORIGIN}/api/v1`;

/** The display name of every host the tests sign up, shown to guests as "… will mit dir feiern". */
export const HOST_NAME = 'Erika Gastgeberin';

async function json<T>(response: APIResponse, what: string): Promise<T> {
  if (!response.ok()) {
    throw new Error(`${what} failed: ${response.status()} ${await response.text()}`);
  }
  return (await response.json()) as T;
}

/** A start this many days from now, in whole hours, so the page shows a plain time. */
export function daysFromNow(days: number): Date {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  date.setUTCMinutes(0, 0, 0);
  return date;
}

/**
 * A host with a fresh account, signed in through its own request context: the session cookie of
 * the API stays in there. Each test gets its own, so tests never share events or guests.
 */
export class VyteHost {
  private constructor(
    private readonly _request: APIRequestContext,
    /** For a test that signs in through the page. */
    readonly email: string,
    readonly password: string,
  ) {}

  static async signUp(request: APIRequestContext): Promise<VyteHost> {
    const email = `e2e-${randomUUID()}@mail.dev`;
    const password = 'e2e-password-123';
    await json(
      await request.post(`${API}/auth/sign-up`, { data: { email, password, name: HOST_NAME } }),
      'Sign-up',
    );
    return new VyteHost(request, email, password);
  }

  /** An event in two weeks unless the test says otherwise. */
  async createEvent(event: Partial<CreateEventDto> = {}): Promise<EventDto> {
    const startsAt = daysFromNow(14);
    const body: CreateEventDto = {
      title: `Sommerfest ${randomUUID().slice(0, 8)}`,
      locationName: 'Gartenhaus',
      startsAt: startsAt.toISOString(),
      endsAt: new Date(startsAt.getTime() + 5 * 60 * 60 * 1000).toISOString(),
      timeZone: 'Europe/Berlin',
      ...event,
    };
    const { event: created } = await json<{ event: EventDto }>(
      await this._request.post(`${API}/events`, { data: body }),
      'Creating the event',
    );
    return created;
  }

  async addGuest(eventId: string, guest: CreateGuestDto): Promise<GuestDto> {
    const { guest: created } = await json<{ guest: GuestDto }>(
      await this._request.post(`${API}/events/${eventId}/guests`, { data: guest }),
      'Adding the guest',
    );
    return created;
  }

  /** A group of guests with its shared link, which is on from the start. */
  async createGroup(
    eventId: string,
    group: CreateGuestGroupDto,
  ): Promise<GuestGroupDto & { token: string }> {
    const { group: created } = await json<{ group: GuestGroupDto }>(
      await this._request.post(`${API}/events/${eventId}/guest-groups`, { data: group }),
      'Creating the group',
    );
    if (!created.token) throw new Error('The group has no link');
    return { ...created, token: created.token };
  }

  async guests(eventId: string): Promise<GuestDto[]> {
    const { guests } = await json<{ guests: GuestDto[] }>(
      await this._request.get(`${API}/events/${eventId}/guests`),
      'Reading the guests',
    );
    return guests;
  }

  async guest(eventId: string, guestId: string): Promise<GuestDto> {
    const guests = await this.guests(eventId);
    const guest = guests.find(({ id }) => id === guestId);
    if (!guest) throw new Error(`Guest ${guestId} is not on the list`);
    return guest;
  }

  /** A new personal link; the old token answers 404 from now on. */
  async renewGuestToken(eventId: string, guestId: string): Promise<GuestDto> {
    const { guest } = await json<{ guest: GuestDto }>(
      await this._request.post(`${API}/events/${eventId}/guests/${guestId}/token`),
      'Renewing the link',
    );
    return guest;
  }

  /** Turns the save-the-date link on and returns its token. */
  async enableSaveTheDate(eventId: string, note: string | null = null): Promise<string> {
    const { event } = await json<{ event: EventDto }>(
      await this._request.put(`${API}/events/${eventId}/save-the-date`, { data: { note } }),
      'Turning save the date on',
    );
    if (!event.saveTheDate) throw new Error('Save the date stayed off');
    return event.saveTheDate.token;
  }
}
