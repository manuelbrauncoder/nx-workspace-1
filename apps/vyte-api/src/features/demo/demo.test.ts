import { users } from '@server/auth/users.table';
import { db } from '@server/core/db/db';
import { demoResponseSchema, demoStartResponseSchema } from '@vyte/contracts/demo';
import { eq } from 'drizzle-orm';
import { readdir } from 'node:fs/promises';
import sharp from 'sharp';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { config } from '../../config/index.js';
import { apiPrefix } from '../../shared/api.js';
import { app, signedUpAgent } from '../../test/helpers.js';
import { events } from '../events/events.table.js';
import { removeExpiredDemoAccounts } from './demo.service.js';
import { demoAccounts } from './demo.table.js';

type Agent = ReturnType<typeof request.agent>;

const url = `${apiPrefix}/demo`;
const day = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * day).toISOString();
const party = { title: 'Summer party', startsAt: inDays(10), timeZone: 'Europe/Berlin' };

async function demoAgent() {
  const agent = request.agent(app);
  const res = await agent.post(url).expect(201);
  return { agent, user: res.body.user as { id: string }, res };
}

async function createEvent(agent: Agent) {
  return (await agent.post(`${apiPrefix}/events`).send(party).expect(201)).body.event as {
    id: string;
  };
}

/** Lets the demo of the user run out, as if `demo.days` had passed. */
async function expire(userId: string) {
  await db
    .update(demoAccounts)
    .set({ expiresAt: new Date(Date.now() - 1000) })
    .where(eq(demoAccounts.userId, userId));
}

afterEach(() => {
  config.demo.enabled = true;
});

describe('POST /demo', () => {
  it('creates a demo account, signs it in and says when it is deleted', async () => {
    const before = Date.now();
    const { agent, res } = await demoAgent();

    expect(demoStartResponseSchema.strict().safeParse(res.body).error).toBeUndefined();
    expect(res.body.user.email).toMatch(/^demo-.+@demo\.invalid$/);
    expect(res.body.user.role).toBe('user');
    const expiresAt = new Date(res.body.demo.expiresAt).getTime();
    expect(expiresAt).toBeGreaterThanOrEqual(before + config.demo.days * day);
    expect(expiresAt).toBeLessThanOrEqual(Date.now() + config.demo.days * day);

    const me = await agent.get(`${apiPrefix}/auth/me`).expect(200);
    expect(me.body.user.id).toBe(res.body.user.id);
  });

  it('creates a new account for every start', async () => {
    const first = await demoAgent();
    const second = await demoAgent();
    expect(first.user.id).not.toBe(second.user.id);
  });

  it('refuses with 403 while the demo is disabled', async () => {
    config.demo.enabled = false;
    await request(app).post(url).expect(403);
    expect(await db.select().from(demoAccounts)).toHaveLength(0);
  });

  it('refuses with 409 while demo.maxActive accounts exist, until the cleanup frees one', async () => {
    const started = [];
    for (let i = 0; i < config.demo.maxActive; i++) started.push(await demoAgent());
    await request(app).post(url).expect(409);

    // run out but not deleted yet: still counts
    await expire(started[0]!.user.id);
    await request(app).post(url).expect(409);

    await removeExpiredDemoAccounts();
    await request(app).post(url).expect(201);
  });

  it('gives the last place to one of two parallel starts', async () => {
    for (let i = 0; i < config.demo.maxActive - 1; i++) await demoAgent();
    const results = await Promise.all([request(app).post(url), request(app).post(url)]);
    expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(await db.select().from(demoAccounts)).toHaveLength(config.demo.maxActive);
  });

  it('refuses with 409 while someone is signed in, the session stays', async () => {
    const ada = await signedUpAgent('ada@example.com');
    await ada.post(url).expect(409);
    await ada.get(`${apiPrefix}/auth/me`).expect(200);

    const { agent, user } = await demoAgent();
    await agent.post(url).expect(409);
    expect((await agent.get(`${apiPrefix}/auth/me`).expect(200)).body.user.id).toBe(user.id);
    expect(await db.select().from(demoAccounts)).toHaveLength(1);
  });

  it('cannot be signed in to with a password', async () => {
    const { res } = await demoAgent();
    await request(app)
      .post(`${apiPrefix}/auth/sign-in`)
      .send({ email: res.body.user.email, password: 'correct-horse' })
      .expect(401);
  });
});

describe('GET /demo', () => {
  it('answers the demo of a demo account', async () => {
    const { agent, res } = await demoAgent();
    const read = await agent.get(url).expect(200);
    expect(demoResponseSchema.strict().safeParse(read.body).error).toBeUndefined();
    expect(read.body.demo).toEqual(res.body.demo);
  });

  it('answers null for a regular account', async () => {
    const ada = await signedUpAgent('ada@example.com');
    expect((await ada.get(url).expect(200)).body).toEqual({ demo: null });
  });

  it('needs a session', async () => {
    await request(app).get(url).expect(401);
  });
});

describe('DELETE /demo', () => {
  it('signs out and deletes the demo account with its event', async () => {
    const { agent, user } = await demoAgent();
    const event = await createEvent(agent);

    const res = await agent.delete(url).expect(204);

    expect(String(res.headers['set-cookie'])).toMatch(/sid=;/);
    await agent.get(`${apiPrefix}/auth/me`).expect(401);
    expect(await db.select().from(users).where(eq(users.id, user.id))).toHaveLength(0);
    expect(await db.select().from(events).where(eq(events.id, event.id))).toHaveLength(0);
  });

  it('frees the place of the demo', async () => {
    const started = [];
    for (let i = 0; i < config.demo.maxActive; i++) started.push(await demoAgent());
    await started[0]!.agent.delete(url).expect(204);
    await request(app).post(url).expect(201);
  });

  it('refuses a regular account with 403 and leaves it alone', async () => {
    const ada = await signedUpAgent('ada@example.com');
    await ada.delete(url).expect(403);
    await ada.get(`${apiPrefix}/auth/me`).expect(200);
  });

  it('needs a session', async () => {
    await request(app).delete(url).expect(401);
  });
});

describe('limits of a demo account', () => {
  it('creates one event, the second is refused with 409', async () => {
    const { agent } = await demoAgent();
    await createEvent(agent);
    await agent.post(`${apiPrefix}/events`).send(party).expect(409);
  });

  it('creates one event also when both requests arrive at once', async () => {
    const { agent } = await demoAgent();
    const results = await Promise.all([
      agent.post(`${apiPrefix}/events`).send(party),
      agent.post(`${apiPrefix}/events`).send(party),
    ]);
    expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
  });

  it('cannot invite editors', async () => {
    const { agent } = await demoAgent();
    const event = await createEvent(agent);
    await agent.post(`${apiPrefix}/events/${event.id}/invites`).expect(403);
  });

  it('cannot join the event of others through an invite link', async () => {
    const ada = await signedUpAgent('ada@example.com');
    const event = await createEvent(ada);
    const invite = await ada.post(`${apiPrefix}/events/${event.id}/invites`).expect(201);

    const { agent } = await demoAgent();
    await agent.post(`${apiPrefix}/invites/${invite.body.invite.token}/accept`).expect(403);
    // the link stays open for the person it was meant for
    const invites = await ada.get(`${apiPrefix}/events/${event.id}/invites`).expect(200);
    expect(invites.body.invites).toHaveLength(1);
  });

  it('leaves regular accounts without limits', async () => {
    const ada = await signedUpAgent('ada@example.com');
    await createEvent(ada);
    await createEvent(ada);
  });
});

describe('removeExpiredDemoAccounts', () => {
  it('deletes expired demo accounts with their events and files and signs them out', async () => {
    const expired = await demoAgent();
    const event = await createEvent(expired.agent);
    const image = await sharp({ create: { width: 40, height: 20, channels: 3, background: 'red' } })
      .png()
      .toBuffer();
    await expired.agent
      .post(`${apiPrefix}/events/${event.id}/images`)
      .attach('images', image, 'a.png')
      .expect(201);
    expect(await readdir(config.uploads.dir)).toHaveLength(1);

    const running = await demoAgent();
    const ada = await signedUpAgent('ada@example.com');
    await expire(expired.user.id);

    expect(await removeExpiredDemoAccounts()).toBe(1);

    expect(await db.select().from(users).where(eq(users.id, expired.user.id))).toHaveLength(0);
    expect(await db.select().from(events).where(eq(events.id, event.id))).toHaveLength(0);
    expect(await readdir(config.uploads.dir)).toHaveLength(0);
    await expired.agent.get(`${apiPrefix}/auth/me`).expect(401);

    await running.agent.get(`${apiPrefix}/auth/me`).expect(200);
    await ada.get(`${apiPrefix}/auth/me`).expect(200);
  });

  it('does nothing while no demo has run out', async () => {
    await demoAgent();
    expect(await removeExpiredDemoAccounts()).toBe(0);
  });
});

describe('limits of a demo event', () => {
  const addGuest = (agent: Agent, eventId: string, name: string) =>
    agent.post(`${apiPrefix}/events/${eventId}/guests`).send({ name });

  it(`has at most demo.maxGuests guests`, async () => {
    const { agent } = await demoAgent();
    const event = await createEvent(agent);
    for (let i = 0; i < config.demo.maxGuests; i++) {
      await addGuest(agent, event.id, `Guest ${i}`).expect(201);
    }
    await addGuest(agent, event.id, 'One more').expect(409);
  });

  it('counts the answers through a group link against demo.maxGuests too', async () => {
    const { agent } = await demoAgent();
    const event = await createEvent(agent);
    const { group } = (
      await agent
        .post(`${apiPrefix}/events/${event.id}/guest-groups`)
        .send({ name: 'Family' })
        .expect(201)
    ).body;
    for (let i = 1; i < config.demo.maxGuests; i++) {
      await addGuest(agent, event.id, `Guest ${i}`).expect(201);
    }
    const answer = () =>
      request(app)
        .post(`${apiPrefix}/group-invitations/${group.token}`)
        .send({ name: 'Grace', response: 'accepted' });
    await answer().expect(201);
    await answer().expect(409);
    const link = `${apiPrefix}/group-invitations/${group.token}`;
    const invitation = await request(app).get(link).expect(200);
    expect(invitation.body.invitation.full).toBe(true);
  });

  it('leaves the guests of a regular event at the limits of every event', async () => {
    const ada = await signedUpAgent('ada@example.com');
    const event = await createEvent(ada);
    for (let i = 0; i <= config.demo.maxGuests; i++) {
      await addGuest(ada, event.id, `Guest ${i}`).expect(201);
    }
  });

  it('takes at most demo.maxPhotos photos', async () => {
    const { agent } = await demoAgent();
    const event = await createEvent(agent);
    const guest = (await addGuest(agent, event.id, 'Grace').expect(201)).body.guest as {
      photoToken: string;
    };
    // the upload window opens at the start
    await db
      .update(events)
      .set({ startsAt: new Date(Date.now() - 60_000), endsAt: new Date(Date.now() + 60_000) })
      .where(eq(events.id, event.id));
    const photo = await sharp({ create: { width: 40, height: 20, channels: 3, background: 'red' } })
      .png()
      .toBuffer();
    const upload = () =>
      request(app).post(`${apiPrefix}/photos/${guest.photoToken}`).attach('photo', photo, 'a.png');

    // a guest may upload more than the demo takes
    expect(config.photos.maxPerGuest).toBeGreaterThan(config.demo.maxPhotos);
    for (let i = 0; i < config.demo.maxPhotos; i++) await upload().expect(201);
    await upload().expect(409);
  });

  it('drops the links of the description, on create and on update', async () => {
    const { agent } = await demoAgent();
    const description = '<p>Mehr <a href="https://example.com">hier</a></p>';
    const created = await agent
      .post(`${apiPrefix}/events`)
      .send({ ...party, description })
      .expect(201);
    expect(created.body.event.description).toBe('<p>Mehr hier</p>');

    await agent
      .patch(`${apiPrefix}/events/${created.body.event.id}`)
      .send({ description })
      .expect(200);
    const read = await agent.get(`${apiPrefix}/events/${created.body.event.id}`).expect(200);
    expect(read.body.event.description).toBe('<p>Mehr hier</p>');
  });

  it('keeps the links of a regular event', async () => {
    const ada = await signedUpAgent('ada@example.com');
    const created = await ada
      .post(`${apiPrefix}/events`)
      .send({ ...party, description: '<p><a href="https://example.com">hier</a></p>' })
      .expect(201);
    expect(created.body.event.description).toContain('href="https://example.com"');
  });
});
