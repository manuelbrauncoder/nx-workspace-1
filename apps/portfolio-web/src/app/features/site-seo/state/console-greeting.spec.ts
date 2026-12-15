import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Portfolio } from '@api/portfolio/portfolio';
import { PortfolioApi } from '@api/portfolio/portfolio.api';
import { CONSOLE_BUILTIN_COMMANDS, DeveloperConsoleSettings, Seo } from '@api/seo/seo';
import { SeoApi } from '@api/seo/seo.api';
import { AppConfigService } from '@core/config/app-config';
import { Failure } from '@core/failure/failure';
import { AppLog } from '@core/log/app-log';
import { ConsoleCommand, DeveloperConsole } from '@core/log/developer-console';
import { Observable, of, throwError } from 'rxjs';
import { ConsoleGreeting } from './console-greeting';

const CONSOLE: DeveloperConsoleSettings = {
  enabled: true,
  banner: ' /\\_/\\',
  greeting: 'You read consoles?',
  commands: [{ name: 'coffee', description: 'Refill', output: '☕ Done.' }],
};

const seoWith = (developerConsole?: DeveloperConsoleSettings): Seo => ({
  title: { de: 'Titel', en: 'Title' },
  description: { de: 'Beschreibung', en: 'Description' },
  awayTitleDelaySeconds: 3,
  developerConsole,
  updatedAt: new Date('2026-12-01T09:00:00.000Z'),
});

const PORTFOLIO: Portfolio = {
  hero: {
    name: 'Ada Lovelace',
    roleAccent: { de: '', en: 'Frontend' },
    role: { de: '', en: 'Dev' },
  },
  about: undefined,
  projects: undefined,
  skills: undefined,
  contact: undefined,
  settings: undefined,
};

describe('ConsoleGreeting', () => {
  const getSeo = vi.fn<() => Observable<Seo | undefined>>();
  const getPortfolio = vi.fn<() => Observable<Portfolio>>();
  const devConsole = {
    printBanner: vi.fn(),
    printBoot: vi.fn(),
    print: vi.fn(),
    register: vi.fn(),
  };
  const debug = vi.fn();

  async function start(seo: Observable<Seo | undefined>): Promise<void> {
    vi.clearAllMocks();
    getSeo.mockReturnValue(seo);
    getPortfolio.mockReturnValue(of(PORTFOLIO));
    TestBed.configureTestingModule({
      providers: [
        { provide: SeoApi, useValue: { get: getSeo } },
        { provide: PortfolioApi, useValue: { get: getPortfolio } },
        { provide: DeveloperConsole, useValue: devConsole },
        { provide: AppConfigService, useValue: { siteUrl: 'https://ada.dev' } },
        { provide: AppLog, useValue: { debug } },
      ],
    });
    TestBed.inject(ConsoleGreeting).start(412);
    await TestBed.inject(ApplicationRef).whenStable();
  }

  /** The commands handed to `DeveloperConsole`, by name. */
  const commands = (): Map<string, ConsoleCommand> =>
    new Map(
      (devConsole.register.mock.lastCall?.[0] as ConsoleCommand[]).map((command) => [
        command.name,
        command,
      ]),
    );

  it('prints banner, boot lines up to the bootstrap and the greeting, in that order', async () => {
    await start(of(seoWith(CONSOLE)));

    expect(devConsole.printBanner).toHaveBeenCalledExactlyOnceWith(' /\\_/\\');
    expect(devConsole.printBoot).toHaveBeenCalledExactlyOnceWith(412);
    expect(devConsole.print.mock.calls).toEqual([
      ['You read consoles?'],
      ['Type help and press Enter.'],
    ]);
    expect(devConsole.printBanner.mock.invocationCallOrder[0]).toBeLessThan(
      devConsole.printBoot.mock.invocationCallOrder[0]!,
    );
  });

  it('registers every built-in command except help, then the own ones', async () => {
    await start(of(seoWith(CONSOLE)));

    const builtins = CONSOLE_BUILTIN_COMMANDS.filter((name) => name !== 'help');
    expect([...commands().keys()]).toEqual([...builtins, 'coffee']);
    expect(await commands().get('coffee')?.run()).toBe('☕ Done.');
  });

  it('leaves out banner and greeting that are not set', async () => {
    await start(of(seoWith({ ...CONSOLE, banner: undefined, greeting: undefined })));

    expect(devConsole.printBanner).not.toHaveBeenCalled();
    expect(devConsole.print).toHaveBeenCalledExactlyOnceWith('Type help and press Enter.');
  });

  it.each([
    ['switched off', of(seoWith({ ...CONSOLE, enabled: false }))],
    ['not set', of(seoWith(undefined))],
    ['not saved', of(undefined)],
  ])('stays quiet while the greeting is %s', async (_case, seo) => {
    await start(seo);

    expect(devConsole.printBoot).not.toHaveBeenCalled();
    expect(devConsole.register).not.toHaveBeenCalled();
  });

  it('stays quiet and logs at debug level when the settings fail to load', async () => {
    const failure = new Failure('network', 'offline');
    await start(throwError(() => failure));

    expect(devConsole.printBoot).not.toHaveBeenCalled();
    expect(debug).toHaveBeenCalledWith('Console greeting not loaded', failure);
  });

  it('loads the portfolio on the first command that needs it, and only once', async () => {
    await start(of(seoWith(CONSOLE)));
    expect(getPortfolio).not.toHaveBeenCalled();

    expect(await commands().get('whoami')?.run()).toBe('Ada Lovelace\nFrontend Dev');
    expect(await commands().get('contact')?.run()).toBe(
      'form      https://ada.dev/?ref=console#contact',
    );

    expect(getPortfolio).toHaveBeenCalledTimes(1);
  });

  it('loads the portfolio again after a failure', async () => {
    await start(of(seoWith(CONSOLE)));
    getPortfolio.mockReturnValueOnce(throwError(() => new Failure('network', 'offline')));

    expect(await commands().get('ls')?.run()).toBe(
      'Could not load the portfolio. Try again in a moment.',
    );
    expect(await commands().get('ls')?.run()).toBe('total 0');

    expect(getPortfolio).toHaveBeenCalledTimes(2);
  });

  it('answers hire without loading anything', async () => {
    await start(of(seoWith(CONSOLE)));

    expect(await commands().get('hire')?.run()).toContain('https://ada.dev/?ref=console#contact');
    expect(getPortfolio).not.toHaveBeenCalled();
  });

  it('greets only once', async () => {
    await start(of(seoWith(CONSOLE)));

    TestBed.inject(ConsoleGreeting).start(412);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(getSeo).toHaveBeenCalledTimes(1);
    expect(devConsole.printBoot).toHaveBeenCalledTimes(1);
  });
});
