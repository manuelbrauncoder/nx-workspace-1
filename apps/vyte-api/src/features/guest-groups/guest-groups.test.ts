import { db } from '@server/core/db/db';
import { EVENT_GUEST_GROUPS_MAX, EVENT_GUESTS_MAX } from '@vyte/contracts/guests-limits';
import { eq, sql } from 'drizzle-orm';
import sharp from 'sharp';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { apiPrefix } from '../../shared/api.js';
import { newToken } from '../../shared/token.js';
import { adminAgent, app, signedUpAgent } from '../../test/helpers.js';
import { eventMembers, events } from '../events/events.table.js';
import { guests } from '../guests/guests.table.js';
import { guestGroups } from './guest-groups.table.js';

type Agent = Awaited<ReturnType<typeof signedUpAgent>>;

interface Group {
  id: string;
  token: string;
  [key: string]: unknown;
}

const base = `${apiPrefix}/events`;
const day = 24 * 60 * 60 * 1000;
const unknownId = '00000000-0000-4000-8000-000000000000';
const linkOf = (token: string) => `${apiPrefix}/group-invitations/${token}`;
const rsvpOf = (token: string) => `${apiPrefix}/rsvp/${token}`;

/** 15 June 2999, 15:00 to 23:00 in Berlin (UTC+2). */
async function createEvent(agent: Agent, extra: Record<string, unknown> = {}) {
  const res = await agent
    .post(base)
    .send({
      title: 'Wedding',
      description: '<p>Bring joy</p>',
      locationName: 'Garden',
      address: 'Main street 1',
      startsAt: '2999-06-15T13:00:00.000Z',
      endsAt: '2999-06-15T21:00:00.000Z',
      timeZone: 'Europe/Berlin',
      ...extra,
    })
    .expect(201);
  return res.body.event as { id: string };
}

async function createGroup(agent: Agent, eventId: string, body: Record<string, unknown> = {}) {
  const res = await agent
    .post(`${base}/${eventId}/guest-groups`)
    .send({ name: 'Family', maxCompanions: 2, ...body })
    .expect(201);
  return res.body.group as Group;
}

/** An event with one group, and its host. */
async function setup(group: Record<string, unknown> = {}, event: Record<string, unknown> = {}) {
  const ada = await signedUpAgent('ada@example.com');
  const { id } = await createEvent(ada, event);
  return { ada, eventId: id, group: await createGroup(ada, id, group) };
}

const answer = (token: string, body: Record<string, unknown> = {}) =>
  request(app)
    .post(linkOf(token))
    .send({ name: 'Grace', response: 'accepted', ...body });

async function guestsOf(agent: Agent, eventId: string) {
  const res = await agent.get(`${base}/${eventId}/guests`).expect(200);
  return res.body.guests as Record<string, unknown>[];
}

async function addEditor(eventId: string, editor: Agent) {
  const me = await editor.get(`${apiPrefix}/auth/me`).expect(200);
  await db.insert(eventMembers).values({ eventId, userId: me.body.user.id, role: 'editor' });
}

async function setEvent(eventId: string, values: Partial<typeof events.$inferInsert>) {
  await db.update(events).set(values).where(eq(events.id, eventId));
}

const makePast = (eventId: string) =>
  setEvent(eventId, { startsAt: new Date(Date.now() - 5 * day), endsAt: null });

function detailPaths(res: request.Response): string[] {
  return res.body.error.details.map((detail: { path: string }) => detail.path);
}

describe('guest groups', () => {
  describe('access', () => {
    const routes = (eventId: string, groupId: string) =>
      [
        ['get', ''],
        ['post', '', { name: 'x' }],
        ['patch', `/${groupId}`, { name: 'x' }],
        ['post', `/${groupId}/token`],
        ['delete', `/${groupId}/token`],
        ['delete', `/${groupId}`],
      ].map(([method, path, body]) => ({
        method: method as 'get' | 'post' | 'patch' | 'delete',
        url: `${base}/${eventId}/guest-groups${path as string}`,
        body: body as object | undefined,
      }));

    it('answers 401 without a session on every route', async () => {
      for (const { method, url, body } of routes(unknownId, unknownId)) {
        await request(app)[method](url).send(body).expect(401);
      }
    });

    it('answers 404 to others on every route, also to an admin', async () => {
      const { eventId, group } = await setup();
      for (const agent of [await signedUpAgent('eve@example.com'), await adminAgent()]) {
        for (const { method, url, body } of routes(eventId, group.id)) {
          await agent[method](url).send(body).expect(404);
        }
      }
    });

    it('lets an editor manage groups', async () => {
      const { eventId, group } = await setup();
      const editor = await signedUpAgent('ed@example.com');
      await addEditor(eventId, editor);
      const created = await createGroup(editor, eventId, { name: 'Friends' });
      const url = `${base}/${eventId}/guest-groups`;
      await editor.patch(`${url}/${group.id}`).send({ name: 'Relatives' }).expect(200);
      await editor.delete(`${url}/${created.id}`).expect(204);
    });

    it('does not reach a group of another event of the same host', async () => {
      const { ada, group } = await setup();
      const other = await createEvent(ada);
      for (const { method, url, body } of routes(other.id, group.id)) {
        if (url.endsWith('/guest-groups')) continue;
        await ada[method](url).send(body).expect(404);
      }
    });
  });

  describe('POST and GET /events/:id/guest-groups', () => {
    it('creates a group with its link and defaults', async () => {
      const ada = await signedUpAgent('ada@example.com');
      const event = await createEvent(ada);
      const url = `${base}/${event.id}/guest-groups`;
      const res = await ada.post(url).send({ name: ' Family ' }).expect(201);

      expect(res.headers['cache-control']).toContain('no-store');
      expect(res.body).toEqual({
        group: {
          id: expect.any(String),
          name: 'Family',
          maxCompanions: 0,
          startTime: null,
          maxGuests: null,
          token: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
        },
      });
      const second = await createGroup(ada, event.id, { name: 'Friends', startTime: '19:00' });
      const list = await ada.get(url).expect(200);
      expect(list.headers['cache-control']).toContain('no-store');
      expect(list.body).toEqual({ groups: [res.body.group, second] });
    });

    it.each([
      [{ name: ' ' }, 'name'],
      [{ name: 'a'.repeat(101) }, 'name'],
      [{ maxCompanions: 11 }, 'maxCompanions'],
      [{ maxCompanions: -1 }, 'maxCompanions'],
      [{ startTime: '24:00' }, 'startTime'],
      [{ startTime: '9:00' }, 'startTime'],
      [{ startTime: '' }, 'startTime'],
      [{ maxGuests: 0 }, 'maxGuests'],
      [{ maxGuests: EVENT_GUESTS_MAX + 1 }, 'maxGuests'],
    ])('answers 400 to %j', async (body, path) => {
      const ada = await signedUpAgent('ada@example.com');
      const event = await createEvent(ada);
      const res = await ada
        .post(`${base}/${event.id}/guest-groups`)
        .send({ name: 'Family', ...body })
        .expect(400);
      expect(detailPaths(res)).toEqual([path]);
    });

    it('takes a start before or after the event, but not at or after its end', async () => {
      const ada = await signedUpAgent('ada@example.com');
      const event = await createEvent(ada);
      const url = `${base}/${event.id}/guest-groups`;
      await createGroup(ada, event.id, { startTime: '10:00' });
      const group = await createGroup(ada, event.id, { startTime: '22:59' });
      for (const startTime of ['23:00', '23:30']) {
        const res = await ada.post(url).send({ name: 'Late', startTime }).expect(400);
        expect(detailPaths(res)).toEqual(['startTime']);
        await ada.patch(`${url}/${group.id}`).send({ startTime }).expect(400);
      }
    });

    it('takes any time when the event has no end', async () => {
      await setup({ startTime: '23:59' }, { endsAt: null });
    });

    it(`has at most ${EVENT_GUEST_GROUPS_MAX} groups`, async () => {
      const { ada, eventId } = await setup();
      for (let i = 1; i < EVENT_GUEST_GROUPS_MAX; i++) await createGroup(ada, eventId);
      await ada.post(`${base}/${eventId}/guest-groups`).send({ name: 'x' }).expect(409);
    });
  });

  describe('PATCH /events/:id/guest-groups/:groupId', () => {
    it('changes the fields sent and keeps the link', async () => {
      const { ada, eventId, group } = await setup({ startTime: '12:00' });
      const url = `${base}/${eventId}/guest-groups/${group.id}`;
      const res = await ada.patch(url).send({ name: 'Relatives' }).expect(200);
      expect(res.body.group).toMatchObject({
        name: 'Relatives',
        maxCompanions: 2,
        startTime: '12:00',
        token: group.token,
      });
      const cleared = await ada.patch(url).send({ startTime: null }).expect(200);
      expect(cleared.body.group.startTime).toBeNull();
      await ada.patch(url).send({}).expect(400);
    });

    it('does not take a token or another event', async () => {
      const { ada, eventId, group } = await setup();
      const url = `${base}/${eventId}/guest-groups/${group.id}`;
      const res = await ada
        .patch(url)
        .send({ name: 'x', token: 'a'.repeat(43), eventId: unknownId })
        .expect(200);
      expect(res.body.group.token).toBe(group.token);
      expect((await ada.get(`${base}/${eventId}/guest-groups`)).body.groups).toHaveLength(1);
    });

    it('applies a new allowance to new answers only', async () => {
      const { ada, eventId, group } = await setup({ maxCompanions: 2 });
      await answer(group.token, { name: 'Before', companions: 2 }).expect(201);
      await ada
        .patch(`${base}/${eventId}/guest-groups/${group.id}`)
        .send({ maxCompanions: 1 })
        .expect(200);
      await answer(group.token, { name: 'Late', companions: 2 }).expect(400);
      await answer(group.token, { name: 'Later', companions: 1 }).expect(201);
      expect(await guestsOf(ada, eventId)).toMatchObject([
        { name: 'Before', maxCompanions: 2, companions: 2, companionsReduced: false },
        { name: 'Later', maxCompanions: 1, companions: 1 },
      ]);
    });
  });

  describe('the link', () => {
    it('renews, turns off and turns on again; every old link answers the same 404', async () => {
      const { ada, eventId, group } = await setup();
      const url = `${base}/${eventId}/guest-groups/${group.id}/token`;
      const renewed = (await ada.post(url).expect(200)).body.group as Group;
      expect(renewed.token).not.toBe(group.token);
      await request(app).get(linkOf(renewed.token)).expect(200);

      const off = await ada.delete(url).expect(200);
      expect(off.body.group.token).toBeNull();
      const bodies = [];
      for (const token of [group.token, renewed.token, 'a'.repeat(43), 'abc', 'null']) {
        const link = linkOf(token);
        bodies.push((await request(app).get(link).expect(404)).body);
        bodies.push((await answer(token).expect(404)).body);
        bodies.push((await request(app).get(`${link}/calendar`).expect(404)).body);
        bodies.push((await request(app).get(`${link}/preview`).expect(404)).body);
        bodies.push((await request(app).get(`${link}/images/${unknownId}`).expect(404)).body);
      }
      for (const body of bodies) expect(body).toEqual(bodies[0]);
      expect(await guestsOf(ada, eventId)).toEqual([]);

      const on = (await ada.post(url).expect(200)).body.group as Group;
      expect([group.token, renewed.token]).not.toContain(on.token);
      await request(app).get(linkOf(on.token)).expect(200);
    });

    it('adds nobody when the link is turned off while an answer waits', async () => {
      const { ada, eventId, group } = await setup();
      let running: Promise<request.Response> | undefined;
      await db.transaction(async (tx) => {
        await tx.select().from(events).where(eq(events.id, eventId)).for('update');
        running = answer(group.token).then((res) => res);
        // until the answer waits for the row of the event
        await vi.waitFor(
          async () => {
            const { rows } = await db.execute(
              sql`select 1 from pg_locks where not granted and pid in
                (select pid from pg_stat_activity where datname = current_database())`,
            );
            expect(rows).toHaveLength(1);
          },
          { timeout: 3000 },
        );
        await tx.update(guestGroups).set({ token: null }).where(eq(guestGroups.id, group.id));
      });
      expect((await running)?.status).toBe(404);
      expect(await guestsOf(ada, eventId)).toEqual([]);
    });

    it('leaves the personal links of the guests alone when it is turned off', async () => {
      const { ada, eventId, group } = await setup();
      const { guest } = (await answer(group.token).expect(201)).body;
      await ada.delete(`${base}/${eventId}/guest-groups/${group.id}/token`).expect(200);
      await request(app).get(rsvpOf(guest.token)).expect(200);
    });
  });

  describe('DELETE /events/:id/guest-groups/:groupId', () => {
    it('keeps the guests and their answers, without a group and its time', async () => {
      const { ada, eventId, group } = await setup({ startTime: '11:00' });
      const { guest } = (await answer(group.token, { companions: 1 }).expect(201)).body;
      expect(await guestsOf(ada, eventId)).toMatchObject([{ groupId: group.id }]);

      await ada.delete(`${base}/${eventId}/guest-groups/${group.id}`).expect(204);
      expect(await guestsOf(ada, eventId)).toMatchObject([
        { name: 'Grace', groupId: null, response: 'accepted', companions: 1 },
      ]);
      await request(app).get(linkOf(group.token)).expect(404);
      const own = await request(app).get(rsvpOf(guest.token)).expect(200);
      expect(own.body.invitation.event.startsAt).toBe('2999-06-15T13:00:00.000Z');
    });
  });

  describe('a past event', () => {
    it('is read-only, but a link can still be turned off', async () => {
      const { ada, eventId, group } = await setup();
      await makePast(eventId);
      const url = `${base}/${eventId}/guest-groups`;
      await ada.get(url).expect(200);
      await ada.post(url).send({ name: 'x' }).expect(409);
      await ada.patch(`${url}/${group.id}`).send({ name: 'x' }).expect(409);
      await ada.post(`${url}/${group.id}/token`).expect(409);
      await ada.delete(`${url}/${group.id}`).expect(409);
      const off = await ada.delete(`${url}/${group.id}/token`).expect(200);
      expect(off.body.group.token).toBeNull();
    });
  });
});

describe('group invitations', () => {
  describe('GET /group-invitations/:token', () => {
    it('shows the event with the time of the group, without the group or its guests', async () => {
      const { group } = await setup(
        { name: 'Secret family', startTime: '11:30' },
        { rsvpDeadline: '2999-06-01T10:00:00.000Z' },
      );
      await answer(group.token, { name: 'Linus' }).expect(201);

      const res = await request(app).get(linkOf(group.token)).expect(200);
      expect(res.headers['cache-control']).toContain('no-store');
      expect(res.body).toEqual({
        invitation: {
          past: false,
          open: true,
          answersUntil: '2999-06-01T10:00:00.000Z',
          full: false,
          maxCompanions: 2,
          event: {
            title: 'Wedding',
            description: '<p>Bring joy</p>',
            locationName: 'Garden',
            address: 'Main street 1',
            allDay: false,
            startsAt: '2999-06-15T09:30:00.000Z',
            endsAt: '2999-06-15T21:00:00.000Z',
            timeZone: 'Europe/Berlin',
            rsvpDeadline: '2999-06-01T10:00:00.000Z',
            images: [],
            hosts: [],
          },
        },
      });
    });

    it('shows only the title once the event is over', async () => {
      const { eventId, group } = await setup();
      await makePast(eventId);
      const res = await request(app).get(linkOf(group.token)).expect(200);
      expect(res.body).toEqual({ invitation: { past: true, event: { title: 'Wedding' } } });
      await request(app)
        .get(`${linkOf(group.token)}/calendar`)
        .expect(404);
    });
  });

  describe('POST /group-invitations/:token', () => {
    it('creates a guest of the group whose personal link changes the answer', async () => {
      const { ada, eventId, group } = await setup();
      const res = await answer(group.token, {
        name: ' Grace ',
        companions: 2,
        childCompanions: 1,
        message: ' See you ',
      }).expect(201);
      expect(res.headers['cache-control']).toContain('no-store');
      expect(res.body).toEqual({ guest: { token: expect.any(String) } });

      const [created] = await guestsOf(ada, eventId);
      expect(created).toMatchObject({
        name: 'Grace',
        note: null,
        groupId: group.id,
        maxCompanions: 2,
        token: res.body.guest.token,
        photoToken: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
        response: 'accepted',
        companions: 2,
        childCompanions: 1,
        message: 'See you',
        answeredBy: 'guest',
        respondedAt: expect.any(String),
      });

      await request(app)
        .put(rsvpOf(res.body.guest.token))
        .send({ response: 'declined' })
        .expect(200);
      expect(await guestsOf(ada, eventId)).toMatchObject([
        { groupId: group.id, response: 'declined', companions: 0, childCompanions: 0 },
      ]);
    });

    it('records a decline without companions', async () => {
      const { ada, eventId, group } = await setup();
      await answer(group.token, { response: 'declined', companions: 2 }).expect(201);
      expect(await guestsOf(ada, eventId)).toMatchObject([{ response: 'declined', companions: 0 }]);
    });

    it('creates a new guest for a name that is already on the list', async () => {
      const { ada, eventId, group } = await setup();
      const first = await answer(group.token).expect(201);
      const second = await answer(group.token).expect(201);
      expect(second.body.guest.token).not.toBe(first.body.guest.token);
      expect(await guestsOf(ada, eventId)).toHaveLength(2);
    });

    it.each([
      [{ name: ' ' }, 'name'],
      [{ name: undefined }, 'name'],
      [{ name: 'a'.repeat(101) }, 'name'],
      [{ response: 'pending' }, 'response'],
      [{ companions: 3 }, 'companions'],
      [{ companions: 1, childCompanions: 2 }, 'childCompanions'],
      [{ message: 'a'.repeat(501) }, 'message'],
    ])('answers 400 to %j and creates nobody', async (body, path) => {
      const { ada, eventId, group } = await setup();
      const res = await answer(group.token, body).expect(400);
      expect(detailPaths(res)).toEqual([path]);
      expect(await guestsOf(ada, eventId)).toEqual([]);
    });

    it('does not let the guest choose the allowance, the note or the group', async () => {
      const { ada, eventId, group } = await setup();
      await answer(group.token, {
        maxCompanions: 10,
        note: 'x',
        groupId: null,
        answeredBy: 'host',
      }).expect(201);
      expect(await guestsOf(ada, eventId)).toMatchObject([
        { maxCompanions: 2, note: null, groupId: group.id, answeredBy: 'guest' },
      ]);
    });

    it('answers 409 after the deadline and once the event is over', async () => {
      const { ada, eventId, group } = await setup();
      await setEvent(eventId, { rsvpDeadline: new Date(Date.now() - day) });
      const closed = await request(app).get(linkOf(group.token)).expect(200);
      expect(closed.body.invitation).toMatchObject({ past: false, open: false });
      await answer(group.token).expect(409);
      await makePast(eventId);
      await answer(group.token).expect(409);
      expect(await guestsOf(ada, eventId)).toEqual([]);
    });

    it('closes at maxGuests, counting the guests the hosts added', async () => {
      const { ada, eventId, group } = await setup({ maxGuests: 2 });
      const url = `${base}/${eventId}/guests`;
      const full = async () =>
        (await request(app).get(linkOf(group.token)).expect(200)).body.invitation.full;
      await ada.post(url).send({ name: 'Linus', groupId: group.id }).expect(201);
      expect(await full()).toBe(false);
      const { guest } = (await answer(group.token).expect(201)).body;
      expect(await full()).toBe(true);
      await answer(group.token).expect(409);

      // the limit is for the link: guests change their answer, hosts add on
      await request(app).put(rsvpOf(guest.token)).send({ response: 'declined' }).expect(200);
      await ada.post(url).send({ name: 'Ken', groupId: group.id }).expect(201);
      // another group is not affected
      await answer((await createGroup(ada, eventId)).token).expect(201);

      const groupUrl = `${base}/${eventId}/guest-groups/${group.id}`;
      await ada.patch(groupUrl).send({ maxGuests: 1 }).expect(200);
      await answer(group.token).expect(409);
      const open = await ada.patch(groupUrl).send({ maxGuests: null }).expect(200);
      expect(open.body.group.maxGuests).toBeNull();
      await answer(group.token).expect(201);
    });

    it('takes the last place of a group once for answers at the same time', async () => {
      const { ada, eventId, group } = await setup({ maxGuests: 1 });
      const results = await Promise.all([1, 2, 3].map(() => answer(group.token)));
      expect(results.map((res) => res.status).sort()).toEqual([201, 409, 409]);
      expect(await guestsOf(ada, eventId)).toHaveLength(1);
    });

    it(`takes the last place once for answers at the same time (${EVENT_GUESTS_MAX} guests)`, async () => {
      const { ada, eventId, group } = await setup();
      await db.insert(guests).values(
        Array.from({ length: EVENT_GUESTS_MAX - 1 }, (_, i) => ({
          eventId,
          name: `Guest ${i}`,
          token: newToken(),
          photoToken: newToken(),
        })),
      );
      const results = await Promise.all([1, 2, 3].map(() => answer(group.token)));
      expect(results.map((res) => res.status).sort()).toEqual([201, 409, 409]);
      expect(await guestsOf(ada, eventId)).toHaveLength(EVENT_GUESTS_MAX);
      const invitation = await request(app).get(linkOf(group.token)).expect(200);
      expect(invitation.body.invitation.full).toBe(true);
    });
  });

  describe('the start time', () => {
    it('reaches the personal link and both calendar files, each group its own', async () => {
      const { ada, eventId, group } = await setup({ startTime: '11:00' });
      const friends = await createGroup(ada, eventId, { name: 'Friends', startTime: '19:00' });
      const plain = await createGroup(ada, eventId, { name: 'Others' });

      for (const [{ token }, startsAt, stamp] of [
        [group, '2999-06-15T09:00:00.000Z', '29990615T090000Z'],
        [friends, '2999-06-15T17:00:00.000Z', '29990615T170000Z'],
        [plain, '2999-06-15T13:00:00.000Z', '29990615T130000Z'],
      ] as const) {
        const { guest } = (await answer(token).expect(201)).body;
        for (const link of [linkOf(token), rsvpOf(guest.token)]) {
          const res = await request(app).get(link).expect(200);
          expect(res.body.invitation.event.startsAt).toBe(startsAt);
          // the event decides until when answers are open, not the group
          expect(res.body.invitation.answersUntil).toBe('2999-06-15T13:00:00.000Z');
          const calendar = await request(app).get(`${link}/calendar`).expect(200);
          expect(calendar.text).toContain(`DTSTART:${stamp}`);
          expect(calendar.text).toContain('DTEND:29990615T210000Z');
          expect(calendar.text).toContain('LOCATION:Garden\\, Main street 1');
        }
      }
    });

    it('answers a change through the personal link with the time of the group', async () => {
      const { group } = await setup({ startTime: '11:00' });
      const { guest } = (await answer(group.token).expect(201)).body;
      const res = await request(app)
        .put(rsvpOf(guest.token))
        .send({ response: 'declined' })
        .expect(200);
      expect(res.body.invitation.event.startsAt).toBe('2999-06-15T09:00:00.000Z');
    });

    it('follows the event to another day, also across a change of the clocks', async () => {
      const { ada, eventId, group } = await setup({ startTime: '11:00' });
      const { guest } = (await answer(group.token).expect(201)).body;
      // 15 December: Berlin is at UTC+1
      await ada
        .patch(`${base}/${eventId}`)
        .send({ startsAt: '2999-12-15T14:00:00.000Z', endsAt: '2999-12-15T22:00:00.000Z' })
        .expect(200);
      for (const link of [linkOf(group.token), rsvpOf(guest.token)]) {
        const res = await request(app).get(link).expect(200);
        expect(res.body.invitation.event.startsAt).toBe('2999-12-15T10:00:00.000Z');
      }
    });

    it('leaves the end out when the event now ends before the group starts', async () => {
      const { ada, eventId, group } = await setup({ startTime: '19:00' });
      await ada
        .patch(`${base}/${eventId}`)
        .send({ endsAt: '2999-06-15T16:00:00.000Z' })
        .expect(200);
      const res = await request(app).get(linkOf(group.token)).expect(200);
      expect(res.body.invitation.event).toMatchObject({
        startsAt: '2999-06-15T17:00:00.000Z',
        endsAt: null,
      });
      const calendar = await request(app)
        .get(`${linkOf(group.token)}/calendar`)
        .expect(200);
      expect(calendar.text).toContain('DTSTART:29990615T170000Z');
      expect(calendar.text).not.toContain('DTEND');
    });

    it('is ignored for an all-day event', async () => {
      const { group } = await setup(
        { startTime: '19:00' },
        { allDay: true, startsAt: '2999-06-14T22:00:00.000Z', endsAt: null },
      );
      const res = await request(app).get(linkOf(group.token)).expect(200);
      expect(res.body.invitation.event.startsAt).toBe('2999-06-14T22:00:00.000Z');
    });
  });

  describe('images', () => {
    it('serves the images and the preview, only of its event and before the end', async () => {
      const { ada, eventId, group } = await setup();
      const other = await createEvent(ada);
      const png = await sharp({
        create: { width: 400, height: 200, channels: 3, background: 'red' },
      })
        .png()
        .toBuffer();
      const upload = async (id: string) =>
        (await ada.post(`${base}/${id}/images`).attach('images', png, 'a.png').expect(201)).body
          .images[0].id as string;
      const own = await upload(eventId);
      const foreign = await upload(other.id);

      const link = linkOf(group.token);
      const image = await request(app).get(`${link}/images/${own}`).expect(200);
      expect(image.type).toBe('image/webp');
      expect(image.headers['cache-control']).toBe('private, no-cache');
      await request(app).get(`${link}/images/${foreign}`).expect(404);
      const preview = await request(app).get(`${link}/preview`).expect(200);
      expect(preview.type).toBe('image/jpeg');

      await makePast(eventId);
      await request(app).get(`${link}/images/${own}`).expect(404);
      await request(app).get(`${link}/preview`).expect(404);
    });
  });

  describe('guests the hosts put into a group', () => {
    it('adds one guest and a pasted list to a group', async () => {
      const { ada, eventId, group } = await setup();
      const url = `${base}/${eventId}/guests`;
      const one = await ada.post(url).send({ name: 'Grace', groupId: group.id }).expect(201);
      // the allowance of the group is for the link, a guest added by hand has their own
      expect(one.body.guest).toMatchObject({
        groupId: group.id,
        maxCompanions: 0,
        response: 'pending',
      });
      const list = await ada
        .post(`${url}/bulk`)
        .send({ names: ['Ken', 'Linus'], groupId: group.id })
        .expect(201);
      expect(list.body.guests).toMatchObject([{ groupId: group.id }, { groupId: group.id }]);
    });

    it('moves a guest into a group and out again, with its start time', async () => {
      const { ada, eventId, group } = await setup({ startTime: '19:00' });
      const url = `${base}/${eventId}/guests`;
      const { guest } = (await ada.post(url).send({ name: 'Grace' }).expect(201)).body;
      const startsAt = async () =>
        (await request(app).get(rsvpOf(guest.token)).expect(200)).body.invitation.event.startsAt;
      await request(app).put(rsvpOf(guest.token)).send({ response: 'accepted' }).expect(200);
      expect(await startsAt()).toBe('2999-06-15T13:00:00.000Z');

      const moved = await ada.patch(`${url}/${guest.id}`).send({ groupId: group.id }).expect(200);
      expect(moved.body.guest).toMatchObject({
        groupId: group.id,
        name: 'Grace',
        token: guest.token,
        response: 'accepted',
      });
      expect(await startsAt()).toBe('2999-06-15T17:00:00.000Z');
      // other edits leave the group alone
      const renamed = await ada.patch(`${url}/${guest.id}`).send({ name: 'Gracie' }).expect(200);
      expect(renamed.body.guest.groupId).toBe(group.id);

      const out = await ada.patch(`${url}/${guest.id}`).send({ groupId: null }).expect(200);
      expect(out.body.guest.groupId).toBeNull();
      expect(await startsAt()).toBe('2999-06-15T13:00:00.000Z');
    });

    it('works for a group whose link is off', async () => {
      const { ada, eventId, group } = await setup();
      await ada.delete(`${base}/${eventId}/guest-groups/${group.id}/token`).expect(200);
      await ada
        .post(`${base}/${eventId}/guests`)
        .send({ name: 'Grace', groupId: group.id })
        .expect(201);
    });

    it('answers 400 to an unknown group and one of another event', async () => {
      const { ada, eventId } = await setup();
      const other = await createEvent(ada);
      const foreign = await createGroup(ada, other.id);
      const url = `${base}/${eventId}/guests`;
      const { guest } = (await ada.post(url).send({ name: 'Grace' }).expect(201)).body;
      for (const groupId of [foreign.id, unknownId, 'abc']) {
        for (const res of [
          await ada.post(url).send({ name: 'Ken', groupId }).expect(400),
          await ada
            .post(`${url}/bulk`)
            .send({ names: ['Ken'], groupId })
            .expect(400),
          await ada.patch(`${url}/${guest.id}`).send({ groupId }).expect(400),
        ]) {
          expect(detailPaths(res)).toEqual(['groupId']);
        }
      }
      expect(await guestsOf(ada, eventId)).toMatchObject([{ name: 'Grace', groupId: null }]);
    });
  });

  it('puts the group into the CSV export', async () => {
    const { ada, eventId, group } = await setup();
    await answer(group.token).expect(201);
    await ada.post(`${base}/${eventId}/guests`).send({ name: 'Linus' }).expect(201);
    const csv = await ada.get(`${base}/${eventId}/guests/export?lang=en`).expect(200);
    const [head, grace, linus] = csv.text.split('\r\n');
    expect(head).toContain('"Note";"Group";"Answered by"');
    expect(grace).toContain('"";"Family";"Guest"');
    expect(linus).toContain('"";"";""');
  });
});
