import {
  CONSOLE_BANNER_MAX,
  CONSOLE_COMMANDS_MAX,
  SEO_AWAY_DELAY_MAX,
  SEO_AWAY_TITLE_MAX,
} from '@portfolio/contracts/seo';
import { db } from '@server/core/db/db';
import { sql } from 'drizzle-orm';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { config } from '../../config/index.js';
import { adminAgent, app, signedUpAgent, uploadedMediaId } from '../../test/helpers.js';
import { portfolioSections } from '../portfolio/portfolio.table.js';
import { seedSeo } from './seo.seed.js';

const l = <T>(de: T, en: T) => ({ de, en });

const settings = {
  title: l('Titel', 'Title'),
  description: l('Beschreibung', 'Description'),
  awayTitleDelaySeconds: 3,
};

const coffee = { name: 'coffee', description: 'Refill', output: '☕ Done.' };
const developerConsole = { enabled: true, commands: [coffee] };
const withConsole = (changes: Record<string, unknown>) => ({
  ...settings,
  developerConsole: { ...developerConsole, ...changes },
});

describe('seo', () => {
  it('is null until an admin saved the settings', async () => {
    const res = await request(app).get('/api/v1/seo').expect(200);
    expect(res.body).toEqual({ seo: null });
  });

  it('lets only admins save the settings', async () => {
    await request(app).put('/api/v1/seo').send(settings).expect(401);
    const user = await signedUpAgent('ada@example.com');
    await user.put('/api/v1/seo').send(settings).expect(403);
  });

  it('saves the settings and serves them to everyone', async () => {
    const admin = await adminAgent();
    const imageId = await uploadedMediaId(admin);
    const awayTitle = l('Bis gleich', 'See you');

    const saved = await admin
      .put('/api/v1/seo')
      .send({
        ...settings,
        title: l(' Titel ', 'Title'),
        ogImage: { id: imageId, alt: l('Logo', 'Logo') },
        awayTitle,
        awayTitleDelaySeconds: 10,
      })
      .expect(200);

    expect(saved.body.seo).toMatchObject({
      title: settings.title,
      description: settings.description,
      awayTitle,
      awayTitleDelaySeconds: 10,
      ogImage: {
        id: imageId,
        url: `${config.publicUrl}/api/v1/media/${imageId}`,
        width: 200,
        height: 100,
        alt: l('Logo', 'Logo'),
      },
    });
    const read = await request(app).get('/api/v1/seo').expect(200);
    expect(read.body.seo).toEqual(saved.body.seo);
  });

  it('saves the console greeting and keeps the spaces at the start of a line', async () => {
    const admin = await adminAgent();

    const saved = await admin
      .put('/api/v1/seo')
      .send(
        withConsole({
          banner: '\r\n  /\\_/\\  \r\n ( o.o ) \r\n\r\n',
          greeting: ' Hi there ',
          commands: [{ ...coffee, url: 'https://example.com/coffee' }],
        }),
      )
      .expect(200);

    expect(saved.body.seo.developerConsole).toEqual({
      enabled: true,
      banner: '  /\\_/\\\n ( o.o )',
      greeting: 'Hi there',
      commands: [{ ...coffee, url: 'https://example.com/coffee' }],
    });
    const read = await request(app).get('/api/v1/seo').expect(200);
    expect(read.body.seo.developerConsole).toEqual(saved.body.seo.developerConsole);
  });

  it('keeps a switched off console greeting with its texts', async () => {
    const admin = await adminAgent();

    const saved = await admin
      .put('/api/v1/seo')
      .send(withConsole({ enabled: false }))
      .expect(200);

    expect(saved.body.seo.developerConsole).toEqual({ ...developerConsole, enabled: false });
  });

  it('removes the preview image and the away title that are not sent', async () => {
    const admin = await adminAgent();
    const imageId = await uploadedMediaId(admin);
    await admin
      .put('/api/v1/seo')
      .send({
        ...settings,
        ogImage: { id: imageId, alt: l('Logo', 'Logo') },
        awayTitle: l('Bis gleich', 'See you'),
        developerConsole,
      })
      .expect(200);

    const replaced = await admin.put('/api/v1/seo').send(settings).expect(200);

    expect(replaced.body.seo).not.toHaveProperty('ogImage');
    expect(replaced.body.seo).not.toHaveProperty('awayTitle');
    expect(replaced.body.seo).not.toHaveProperty('developerConsole');
    expect(replaced.body.seo.title).toEqual(settings.title);
  });

  it.each([
    ['a missing title', { ...settings, title: undefined }],
    ['a title in one language only', { ...settings, title: { de: 'Titel' } }],
    ['an away title in one language only', { ...settings, awayTitle: { de: 'Weg' } }],
    ['a blank away title', { ...settings, awayTitle: l(' ', 'Away') }],
    [
      'an away title over the limit',
      { ...settings, awayTitle: l('x'.repeat(SEO_AWAY_TITLE_MAX + 1), 'Away') },
    ],
    ['a missing delay', { ...settings, awayTitleDelaySeconds: undefined }],
    ['a delay of zero', { ...settings, awayTitleDelaySeconds: 0 }],
    ['a delay over the limit', { ...settings, awayTitleDelaySeconds: SEO_AWAY_DELAY_MAX + 1 }],
    ['a delay that is not whole', { ...settings, awayTitleDelaySeconds: 1.5 }],
    ['a console greeting without the switch', withConsole({ enabled: undefined })],
    ['a blank banner', withConsole({ banner: ' \n  \n' })],
    ['a banner over the limit', withConsole({ banner: 'x'.repeat(CONSOLE_BANNER_MAX + 1) })],
    ['a blank greeting', withConsole({ greeting: '  ' })],
    [
      'too many commands',
      withConsole({
        commands: Array.from({ length: CONSOLE_COMMANDS_MAX + 1 }, (_, i) => ({
          ...coffee,
          name: `cmd${i}`,
        })),
      }),
    ],
    ['a command name with a space', withConsole({ commands: [{ ...coffee, name: 'make tea' }] })],
    ['a command name in capitals', withConsole({ commands: [{ ...coffee, name: 'Coffee' }] })],
    ['a built-in command name', withConsole({ commands: [{ ...coffee, name: 'whoami' }] })],
    ['a reserved word as name', withConsole({ commands: [{ ...coffee, name: 'delete' }] })],
    ['a devtools helper as name', withConsole({ commands: [{ ...coffee, name: 'clear' }] })],
    ['the same command name twice', withConsole({ commands: [coffee, coffee] })],
    [
      'a command without a description',
      withConsole({ commands: [{ ...coffee, description: '' }] }),
    ],
    ['a blank command output', withConsole({ commands: [{ ...coffee, output: '\n ' }] })],
    ['a command link without http', withConsole({ commands: [{ ...coffee, url: 'ftp://x.org' }] })],
  ])('rejects %s', async (_case, body) => {
    const admin = await adminAgent();
    await admin.put('/api/v1/seo').send(body).expect(400);
  });

  it('rejects a preview image that was not uploaded', async () => {
    const admin = await adminAgent();
    const res = await admin
      .put('/api/v1/seo')
      .send({
        ...settings,
        ogImage: { id: '00000000-0000-4000-8000-000000000000', alt: l('Logo', 'Logo') },
      })
      .expect(400);
    expect(res.body.error.message).toContain('Unknown image');
  });

  it('seeds the settings once', async () => {
    expect(await seedSeo('seed')).toBe(true);
    expect(await seedSeo('seed')).toBe(false);

    const res = await request(app).get('/api/v1/seo').expect(200);
    expect(res.body.seo.ogImage.url).toMatch(/\/media\//);
    expect(res.body.seo.awayTitle.en).toBe('💾 Progress saved');
    expect(res.body.seo.developerConsole.enabled).toBe(true);
  });
});

describe('seo migration 0010', () => {
  const runMigration = async () => {
    const file = await readFile(
      path.join(import.meta.dirname, '../../../drizzle/0010_move_seo_section.sql'),
      'utf8',
    );
    for (const statement of file.split('--> statement-breakpoint')) {
      await db.execute(sql.raw(statement));
    }
  };
  // stored the way the API saved the SEO section before it got its own table
  const insertOldSection = (content: Record<string, unknown>) =>
    db.execute(
      sql`INSERT INTO ${portfolioSections} (key, content) VALUES ('seo', ${JSON.stringify(content)}::jsonb)`,
    );

  it('moves the SEO section of the portfolio into the settings', async () => {
    const admin = await adminAgent();
    const imageId = await uploadedMediaId(admin);
    const ogImage = { id: imageId, alt: l('Logo', 'Logo') };
    await insertOldSection({ ...settings, awayTitleDelaySeconds: undefined, ogImage });

    await runMigration();
    // a second run changes nothing
    await runMigration();

    const res = await request(app).get('/api/v1/seo').expect(200);
    expect(res.body.seo).toMatchObject({
      title: settings.title,
      description: settings.description,
      ogImage: { id: imageId, alt: ogImage.alt },
      awayTitleDelaySeconds: 3,
    });
    expect(res.body.seo).not.toHaveProperty('awayTitle');
    const rows = await db.select({ key: portfolioSections.key }).from(portfolioSections);
    expect(rows).toEqual([]);
  });

  it('keeps settings that are already stored', async () => {
    const admin = await adminAgent();
    await admin.put('/api/v1/seo').send(settings).expect(200);
    await insertOldSection({ title: l('Alt', 'Old'), description: l('Alt', 'Old') });

    await runMigration();

    const res = await request(app).get('/api/v1/seo').expect(200);
    expect(res.body.seo.title).toEqual(settings.title);
    const rows = await db.select({ key: portfolioSections.key }).from(portfolioSections);
    expect(rows).toEqual([]);
  });
});
