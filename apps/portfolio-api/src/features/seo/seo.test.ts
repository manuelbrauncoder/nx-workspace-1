import {
  CONSOLE_BANNER_MAX,
  CONSOLE_BUILTIN_COMMANDS,
  CONSOLE_COMMAND_DESCRIPTION_MAX,
  CONSOLE_COMMAND_NAME_MAX,
  CONSOLE_COMMAND_OUTPUT_MAX,
  CONSOLE_COMMAND_URL_MAX,
  CONSOLE_COMMANDS_MAX,
  CONSOLE_GREETING_MAX,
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

  it('saves the console greeting, the banner exactly as typed', async () => {
    const admin = await adminAgent();

    const saved = await admin
      .put('/api/v1/seo')
      .send(
        withConsole({
          banner: '\r\n  /\\_/\\  \r\n ( o.o ) \r\n\r\n',
          greeting: ' Hi there ',
          commands: [{ ...coffee, output: '\n☕ Done.  \n\n', url: 'https://example.com/coffee' }],
        }),
      )
      .expect(200);

    expect(saved.body.seo.developerConsole).toEqual({
      enabled: true,
      // only the line breaks are unified, spaces and empty lines give the art room
      banner: '\n  /\\_/\\  \n ( o.o ) \n\n',
      greeting: 'Hi there',
      commands: [{ ...coffee, url: 'https://example.com/coffee' }],
    });
    const read = await request(app).get('/api/v1/seo').expect(200);
    expect(read.body.seo.developerConsole).toEqual(saved.body.seo.developerConsole);
  });

  it('keeps a switched off console greeting with its texts, for admins only', async () => {
    const admin = await adminAgent();
    const switchedOff = { ...developerConsole, enabled: false };

    const saved = await admin
      .put('/api/v1/seo')
      .send(withConsole({ enabled: false }))
      .expect(200);
    expect(saved.body.seo.developerConsole).toEqual(switchedOff);

    const forAdmin = await admin.get('/api/v1/seo').expect(200);
    expect(forAdmin.body.seo.developerConsole).toEqual(switchedOff);
    const user = await signedUpAgent('ada@example.com');
    for (const visitor of [request(app), user]) {
      const res = await visitor.get('/api/v1/seo').expect(200);
      expect(res.body.seo).not.toHaveProperty('developerConsole');
      expect(res.body.seo.title).toEqual(settings.title);
    }
  });

  it('answers per session, no shared cache keeps it', async () => {
    const res = await request(app).get('/api/v1/seo').expect(200);

    expect(res.headers['cache-control']).toBe('private, no-cache');
    expect(res.headers['vary']).toMatch(/Cookie/);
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
    ['a greeting over the limit', withConsole({ greeting: 'x'.repeat(CONSOLE_GREETING_MAX + 1) })],
    ['a greeting of two lines', withConsole({ greeting: 'Hi\nthere' })],
    ['a greeting with a bidi override', withConsole({ greeting: 'Hi \u202Ethere' })],
    ['a banner with a tab', withConsole({ banner: 'a\tb' })],
    ['a banner with an ANSI code', withConsole({ banner: '\u001b[31mred' })],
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
    [
      'a command name over the limit',
      withConsole({ commands: [{ ...coffee, name: 'x'.repeat(CONSOLE_COMMAND_NAME_MAX + 1) }] }),
    ],
    [
      'a command name starting with a digit',
      withConsole({ commands: [{ ...coffee, name: '1up' }] }),
    ],
    ['a command name starting with _', withConsole({ commands: [{ ...coffee, name: '_tea' }] })],
    ['a global libraries check', withConsole({ commands: [{ ...coffee, name: 'process' }] })],
    ['a command name in capitals', withConsole({ commands: [{ ...coffee, name: 'Coffee' }] })],
    ['a built-in command name', withConsole({ commands: [{ ...coffee, name: 'whoami' }] })],
    ['a reserved word as name', withConsole({ commands: [{ ...coffee, name: 'delete' }] })],
    ['a devtools helper as name', withConsole({ commands: [{ ...coffee, name: 'clear' }] })],
    ['the same command name twice', withConsole({ commands: [coffee, coffee] })],
    [
      'a command without a description',
      withConsole({ commands: [{ ...coffee, description: '' }] }),
    ],
    [
      'a command description over the limit',
      withConsole({
        commands: [{ ...coffee, description: 'x'.repeat(CONSOLE_COMMAND_DESCRIPTION_MAX + 1) }],
      }),
    ],
    [
      'a command description of two lines',
      withConsole({ commands: [{ ...coffee, description: 'Re\nfill' }] }),
    ],
    [
      'a command output over the limit',
      withConsole({
        commands: [{ ...coffee, output: 'x'.repeat(CONSOLE_COMMAND_OUTPUT_MAX + 1) }],
      }),
    ],
    [
      'a command output with an ANSI code',
      withConsole({ commands: [{ ...coffee, output: '\u001b[2Jcleared' }] }),
    ],
    ['a blank command output', withConsole({ commands: [{ ...coffee, output: '\n ' }] })],
    ['a command link without http', withConsole({ commands: [{ ...coffee, url: 'ftp://x.org' }] })],
    [
      'a command link with a user name',
      withConsole({ commands: [{ ...coffee, url: 'https://github.com@evil.example/' }] }),
    ],
    [
      'a command link over the limit',
      withConsole({
        commands: [
          { ...coffee, url: `https://example.com/${'x'.repeat(CONSOLE_COMMAND_URL_MAX)}` },
        ],
      }),
    ],
  ])('rejects %s', async (_case, body) => {
    const admin = await adminAgent();
    await admin.put('/api/v1/seo').send(body).expect(400);
  });

  it.each(CONSOLE_BUILTIN_COMMANDS)('rejects the built-in command %s as own name', async (name) => {
    const admin = await adminAgent();
    await admin
      .put('/api/v1/seo')
      .send(withConsole({ commands: [{ ...coffee, name }] }))
      .expect(400);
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
