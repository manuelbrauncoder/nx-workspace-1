import { DOCUMENT, inject, Service, VERSION } from '@angular/core';
import { APP_NAME } from '../app-name';
import { APP_VERSION } from '../app-version';
import { AppConfigService } from '../config/app-config';
import { AppLog } from './app-log';

/** A word a developer types into the browser console, without brackets, e.g. `whoami`. */
export interface ConsoleCommand {
  /** A plain identifier: the console reads it as a variable. */
  name: string;
  /** One line for `help`. */
  description: string;
  /** The answer. It may come later, e.g. once data is loaded. */
  run: () => string | Promise<string>;
}

/** What the boot lines are made of, all measured or set in the running app. */
export interface BootInfo {
  appName: string;
  /** Empty when the app sets no version. */
  version: string;
  angularVersion: string;
  environment: string;
  /** Milliseconds since the navigation started, as `performance.now()` counts them. */
  htmlReceivedAt?: number;
  domReadyAt?: number;
  bootstrappedAt: number;
}

/** `[    0.214] text`, the seconds since the navigation started, like the kernel log. */
const bootLine = (ms: number, text: string) => `[${(ms / 1000).toFixed(3).padStart(9)}] ${text}`;

/** The boot lines, with real numbers only: a step the browser did not measure is left out. */
export function bootLines(info: BootInfo): string[] {
  const version = info.version ? ` v${info.version}` : '';
  const lines = [
    bootLine(0, `${info.appName}${version} booting on Angular ${info.angularVersion}`),
  ];
  if (info.htmlReceivedAt) {
    lines.push(bootLine(info.htmlReceivedAt, 'html received from the server'));
  }
  if (info.domReadyAt) {
    lines.push(bootLine(info.domReadyAt, 'dom ready'));
  }
  lines.push(
    bootLine(info.bootstrappedAt, `app bootstrapped, environment: ${info.environment}`),
    bootLine(info.bootstrappedAt, 'developer with open devtools detected'),
  );
  return lines;
}

/**
 * Talks to developers in the browser console: a banner, boot lines with real numbers and
 * commands typed without brackets. `help` comes with it and lists the commands. What else to say
 * is up to the app. Browser only, on the server every method does nothing.
 *
 * @example
 * const devConsole = inject(DeveloperConsole);
 * const bootstrappedAt = devConsole.now();
 * devConsole.printBanner(art);
 * devConsole.printBoot(bootstrappedAt);
 * devConsole.register([{ name: 'whoami', description: 'Who built this', run: () => 'Ada' }]);
 */
@Service()
export class DeveloperConsole {
  private readonly _log = inject(AppLog);
  private readonly _config = inject(AppConfigService);
  private readonly _appName = inject(APP_NAME);
  private readonly _version = inject(APP_VERSION);
  private readonly _window = inject(DOCUMENT).defaultView;

  /** The commands this service put on `window`, by name. */
  private readonly _commands = new Map<string, ConsoleCommand>();
  private readonly _help: ConsoleCommand = {
    name: 'help',
    description: 'List the commands',
    run: () => this._helpText(),
  };

  /** Milliseconds since the navigation started, for `printBoot()`. */
  now(): number {
    return this._window?.performance.now() ?? 0;
  }

  /** Text in the color of the app, e.g. ASCII art. */
  printBanner(text: string): void {
    if (this._window) this._log.print(text, 'cyan');
  }

  print(text: string): void {
    if (this._window) this._log.print(text);
  }

  /** The boot lines up to the moment the app was bootstrapped, from `now()` at that time. */
  printBoot(bootstrappedAt: number): void {
    if (!this._window) return;
    // Not every environment measures the navigation.
    const [navigation] = (this._window.performance.getEntriesByType?.('navigation') ?? []) as
      PerformanceNavigationTiming[] | [];
    const lines = bootLines({
      appName: this._appName,
      version: this._version,
      angularVersion: VERSION.full,
      environment: this._config.environment,
      htmlReceivedAt: navigation?.responseEnd,
      domReadyAt: navigation?.domContentLoadedEventEnd,
      bootstrappedAt,
    });
    this.print(lines.join('\n'));
  }

  /**
   * Puts the commands and `help` on `window`, so typing the name runs them. A name the page or
   * the browser already uses is skipped, a command of this service is replaced.
   */
  register(commands: readonly ConsoleCommand[]): void {
    const window = this._window;
    if (!window) return;
    for (const command of [this._help, ...commands]) {
      if (this._commands.has(command.name)) {
        this._commands.set(command.name, command);
        continue;
      }
      if (command.name in window) {
        this._log.debug(`Console command "${command.name}" skipped, the name is taken`);
        continue;
      }
      Object.defineProperty(window, command.name, {
        configurable: true,
        // The console shows what this returns, so it answers by printing.
        get: () => {
          void this._run(command.name);
          return undefined;
        },
        // A script that sets the name, e.g. a library defining its global, gets it: the command
        // steps aside instead of throwing in strict code.
        set: (value: unknown) => {
          this._commands.delete(command.name);
          Object.defineProperty(window, command.name, {
            value,
            configurable: true,
            enumerable: true,
            writable: true,
          });
        },
      });
      this._commands.set(command.name, command);
    }
  }

  /** Whether `register()` could use the name: it is free or one of its own commands. */
  isNameFree(name: string): boolean {
    return !this._window || this._commands.has(name) || !(name in this._window);
  }

  private async _run(name: string): Promise<void> {
    const command = this._commands.get(name);
    if (!command) return;
    try {
      this.print(await command.run());
    } catch (error) {
      this._log.debug(`Console command "${name}" failed`, error);
      this.print('Something went wrong. Try again in a moment.');
    }
  }

  private _helpText(): string {
    const width = Math.max(...[...this._commands.keys()].map((name) => name.length));
    const lines = [...this._commands.values()].map(
      ({ name, description }) => `  ${name.padEnd(width)}  ${description}`,
    );
    return ['Type a command without brackets and press Enter:', ...lines].join('\n');
  }
}
