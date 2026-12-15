import { effect, inject, Injector, Service } from '@angular/core';
import { PortfolioApi } from '@api/portfolio/portfolio.api';
import { AppConfigService } from '@core/config/app-config';
import { AppLog } from '@core/log/app-log';
import { ConsoleCommand, DeveloperConsole } from '@core/log/developer-console';
import { firstValueFrom } from 'rxjs';
import {
  commandAnswer,
  contactAnswer,
  hireAnswer,
  lsAnswer,
  skillsAnswer,
  whoamiAnswer,
} from '../model/console-answers';
import { Portfolio } from '../model/portfolio';
import { ConsoleBuiltinCommand, DeveloperConsoleSettings } from '../model/seo';
import { SiteSeoStore } from './site-seo.store';

/** The built-in commands except `help`, which `DeveloperConsole` brings along. */
type BuiltinCommand = Exclude<ConsoleBuiltinCommand, 'help'>;

/**
 * Greets developers in the browser console with the texts of the SEO settings: banner, boot
 * lines, greeting and the commands. The built-in commands answer from the portfolio content,
 * which loads on the first command that needs it, so a visitor without devtools never loads it.
 * Started once by `provideConsoleGreeting()`, in the browser only. Stays quiet while the
 * greeting is switched off or not saved.
 */
@Service()
export class ConsoleGreeting {
  private readonly _store = inject(SiteSeoStore);
  private readonly _portfolioApi = inject(PortfolioApi);
  private readonly _console = inject(DeveloperConsole);
  private readonly _config = inject(AppConfigService);
  private readonly _log = inject(AppLog);
  private readonly _injector = inject(Injector);

  private _started = false;
  private _portfolio?: Promise<Portfolio>;

  /** Keyed by the names of the contracts, so a new built-in name cannot be forgotten here. */
  private readonly _builtins: Record<BuiltinCommand, Omit<ConsoleCommand, 'name'>> = {
    whoami: { description: 'Who built this site', run: () => this._answer(whoamiAnswer) },
    ls: { description: 'List the projects', run: () => this._answer(lsAnswer) },
    skills: { description: 'What I work with', run: () => this._answer(skillsAnswer) },
    contact: {
      description: 'Ways to reach me',
      run: () => this._answer((portfolio) => contactAnswer(portfolio, this._config.siteUrl)),
    },
    hire: { description: 'Run with care', run: () => hireAnswer(this._config.siteUrl) },
  };

  /** `bootstrappedAt`: `DeveloperConsole.now()` when the app was bootstrapped. */
  start(bootstrappedAt: number): void {
    if (this._started) return;
    this._started = true;

    this._store.load();
    // Greets once, as soon as the settings are there. A later save shows on the next page load.
    const watch = effect(
      () => {
        const state = this._store.seoState();
        if (state.loadingState === 'failure') {
          this._log.debug('Console greeting not loaded', state.failure);
          watch.destroy();
        } else if (state.loadingState === 'success') {
          watch.destroy();
          const settings = this._store.seo()?.developerConsole;
          if (settings?.enabled) this._greet(settings, bootstrappedAt);
        }
      },
      { injector: this._injector },
    );
  }

  private _greet(settings: DeveloperConsoleSettings, bootstrappedAt: number): void {
    if (settings.banner) this._console.printBanner(settings.banner);
    this._console.printBoot(bootstrappedAt);
    if (settings.greeting) this._console.print(settings.greeting);
    this._console.print('Type help and press Enter.');

    const builtins = Object.entries(this._builtins).map(([name, command]) => ({
      name,
      ...command,
    }));
    const own = settings.commands.map((command) => ({
      name: command.name,
      description: command.description,
      run: () => commandAnswer(command),
    }));
    this._console.register([...builtins, ...own]);
  }

  /** A failed load answers with a line, the next command tries again. */
  private async _answer(answer: (portfolio: Portfolio) => string): Promise<string> {
    try {
      return answer(await this._loadPortfolio());
    } catch (error) {
      this._log.debug('Portfolio for the console not loaded', error);
      return 'Could not load the portfolio. Try again in a moment.';
    }
  }

  /** Loads the content once; after a failure the next command tries again. */
  private _loadPortfolio(): Promise<Portfolio> {
    this._portfolio ??= firstValueFrom(this._portfolioApi.get()).catch((error: unknown) => {
      this._portfolio = undefined;
      throw error;
    });
    return this._portfolio;
  }
}
