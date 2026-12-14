import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { APP_VERSION } from '../app-version';
import { AppConfigService } from '../config/app-config';
import { AppLog } from './app-log';
import { bootLines, ConsoleCommand, DeveloperConsole } from './developer-console';

/** Reads a command the way the console does when a developer types its name. */
const type = (name: string): unknown => (window as unknown as Record<string, unknown>)[name];

/** Lets the getter's `async` run finish. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('bootLines', () => {
  const info = {
    appName: 'test-app',
    version: '1.4.2',
    angularVersion: '22.1.0',
    environment: 'production',
    bootstrappedAt: 412.6,
  };

  it('writes the seconds since the navigation started, like the kernel log', () => {
    expect(bootLines({ ...info, htmlReceivedAt: 87, domReadyAt: 214 })).toEqual([
      '[    0.000] test-app v1.4.2 booting on Angular 22.1.0',
      '[    0.087] html received from the server',
      '[    0.214] dom ready',
      '[    0.413] app bootstrapped, environment: production',
      '[    0.413] developer with open devtools detected',
    ]);
  });

  it('leaves out what the browser did not measure and a missing version', () => {
    expect(bootLines({ ...info, version: '', domReadyAt: 0 })).toEqual([
      '[    0.000] test-app booting on Angular 22.1.0',
      '[    0.413] app bootstrapped, environment: production',
      '[    0.413] developer with open devtools detected',
    ]);
  });
});

describe('DeveloperConsole', () => {
  const print = vi.fn();
  const debug = vi.fn();
  const registered: string[] = [];

  function setup(document?: Document): DeveloperConsole {
    TestBed.configureTestingModule({
      providers: [
        { provide: AppLog, useValue: { print, debug } },
        { provide: AppConfigService, useValue: { environment: 'staging' } },
        { provide: APP_VERSION, useValue: '1.0.0' },
        ...(document ? [{ provide: DOCUMENT, useValue: document }] : []),
      ],
    });
    return TestBed.inject(DeveloperConsole);
  }

  function register(devConsole: DeveloperConsole, commands: ConsoleCommand[]): void {
    devConsole.register(commands);
    registered.push('help', ...commands.map(({ name }) => name));
  }

  beforeEach(() => {
    print.mockClear();
    debug.mockClear();
  });

  afterEach(() => {
    registered.splice(0).forEach((name) => Reflect.deleteProperty(window, name));
  });

  it('prints the banner in the color of the app', () => {
    setup().printBanner(' /\\_/\\');

    expect(print).toHaveBeenCalledExactlyOnceWith(' /\\_/\\', 'cyan');
  });

  it('prints the boot lines in one go', () => {
    setup().printBoot(1000);

    const [text] = print.mock.lastCall ?? [];
    expect(text).toMatch(/^\[ {4}0\.000\] test-app v1\.0\.0 booting on Angular /);
    expect(text).toContain('[    1.000] app bootstrapped, environment: staging');
  });

  it('runs a command when its name is typed', async () => {
    const devConsole = setup();
    register(devConsole, [{ name: 'whoami', description: 'Who', run: () => 'Ada' }]);

    expect(type('whoami')).toBeUndefined();
    await settle();

    expect(print).toHaveBeenCalledExactlyOnceWith('Ada');
  });

  it('prints an answer that comes later', async () => {
    const devConsole = setup();
    register(devConsole, [{ name: 'later', description: 'Later', run: async () => 'Done' }]);

    type('later');
    await settle();

    expect(print).toHaveBeenCalledExactlyOnceWith('Done');
  });

  it('answers a failed command with a short line and logs the error', async () => {
    const error = new Error('offline');
    const devConsole = setup();
    register(devConsole, [
      { name: 'broken', description: 'Broken', run: () => Promise.reject(error) },
    ]);

    type('broken');
    await settle();

    expect(print).toHaveBeenCalledExactlyOnceWith('Something went wrong. Try again in a moment.');
    expect(debug).toHaveBeenCalledWith('Console command "broken" failed', error);
  });

  it('lists every command with its description on help', async () => {
    const devConsole = setup();
    register(devConsole, [
      { name: 'whoami', description: 'Who built this', run: () => '' },
      { name: 'ls', description: 'List the projects', run: () => '' },
    ]);

    type('help');
    await settle();

    expect(print).toHaveBeenCalledExactlyOnceWith(
      [
        'Type a command without brackets and press Enter:',
        '  help    List the commands',
        '  whoami  Who built this',
        '  ls      List the projects',
      ].join('\n'),
    );
  });

  it('skips a name the browser already uses', () => {
    const devConsole = setup();
    register(devConsole, [{ name: 'location', description: 'Where', run: () => 'Here' }]);

    expect(type('location')).toBe(window.location);
    expect(debug).toHaveBeenCalledWith('Console command "location" skipped, the name is taken');
    expect(devConsole.isNameFree('location')).toBe(false);
  });

  it('replaces its own command of the same name', async () => {
    const devConsole = setup();
    register(devConsole, [{ name: 'coffee', description: 'Coffee', run: () => 'Old' }]);
    register(devConsole, [{ name: 'coffee', description: 'Coffee', run: () => 'New' }]);

    type('coffee');
    await settle();

    expect(print).toHaveBeenCalledExactlyOnceWith('New');
    expect(devConsole.isNameFree('coffee')).toBe(true);
    expect(devConsole.isNameFree('tea')).toBe(true);
  });

  it('steps aside when a script sets the name', async () => {
    const devConsole = setup();
    register(devConsole, [{ name: 'coffee', description: 'Coffee', run: () => 'Hot' }]);

    (window as unknown as Record<string, unknown>)['coffee'] = 'a library global';
    await settle();

    expect(type('coffee')).toBe('a library global');
    expect(print).not.toHaveBeenCalled();
    expect(devConsole.isNameFree('coffee')).toBe(false);
  });

  it('does nothing on the server', () => {
    // A document without a window, as during server rendering.
    const devConsole = setup(document.implementation.createHTMLDocument());

    devConsole.printBanner('Banner');
    devConsole.printBoot(1);
    devConsole.register([{ name: 'whoami', description: 'Who', run: () => 'Ada' }]);

    expect(print).not.toHaveBeenCalled();
    expect('whoami' in window).toBe(false);
    expect(devConsole.isNameFree('location')).toBe(true);
    expect(devConsole.now()).toBe(0);
  });
});
