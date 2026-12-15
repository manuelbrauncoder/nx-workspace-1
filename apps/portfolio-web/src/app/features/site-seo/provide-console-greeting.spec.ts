import { APP_BOOTSTRAP_LISTENER, ComponentRef, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AppLog } from '@core/log/app-log';
import { DeveloperConsole } from '@core/log/developer-console';
import { provideConsoleGreeting } from './provide-console-greeting';
import { ConsoleGreeting } from './state/console-greeting';

describe('provideConsoleGreeting', () => {
  const greeting = { start: vi.fn() };

  function bootstrap(platform: 'browser' | 'server'): void {
    greeting.start.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideConsoleGreeting(),
        { provide: PLATFORM_ID, useValue: platform },
        { provide: ConsoleGreeting, useValue: greeting },
        { provide: DeveloperConsole, useValue: { now: () => 412 } },
        { provide: AppLog, useValue: { debug: vi.fn() } },
      ],
    });
    const componentRef = {} as ComponentRef<unknown>;
    TestBed.inject(APP_BOOTSTRAP_LISTENER).forEach((listener) => listener(componentRef));
  }

  it('starts the greeting with the time of the bootstrap, loaded in the browser', async () => {
    bootstrap('browser');

    await vi.waitFor(() => expect(greeting.start).toHaveBeenCalledExactlyOnceWith(412));
  });

  it('stays silent during server rendering', async () => {
    bootstrap('server');
    await new Promise((resolve) => setTimeout(resolve));

    expect(greeting.start).not.toHaveBeenCalled();
  });
});
