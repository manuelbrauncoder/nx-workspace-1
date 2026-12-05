import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AppConfigService } from '@core/config/app-config';
import { Failure } from '@core/failure/failure';
import { loadI18nScopes } from '@core/i18n/testing/provide-i18n-testing';
import { AsyncState, failed, idle, loading } from '@core/state/async-state';
import { UiToastService } from '@shared/ui/toast/toast.service';
import { AuthStore } from '../../state/auth.store';
import { SignIn } from './sign-in';
import { signInI18n } from './sign-in.i18n';

describe('SignIn', () => {
  const signIn = vi.fn();
  const resetMutations = vi.fn();
  const startDemo = vi.fn();
  const toast = { success: vi.fn() };

  beforeEach(() => {
    signIn.mockReset();
    resetMutations.mockReset();
    startDemo.mockReset();
    toast.success.mockReset();
  });

  async function render(
    mutationState: AsyncState = idle(),
    returnUrl?: string,
    demo: { allowed?: boolean; state?: AsyncState } = {},
  ) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthStore,
          useValue: {
            mutationState: signal(mutationState),
            demoMutationState: signal(demo.state ?? idle()),
            demo: signal({ expiresAt: new Date('2026-12-01T09:30:00.000Z') }),
            signIn,
            startDemo,
            resetMutations,
          },
        },
        { provide: AppConfigService, useValue: { allowDemo: demo.allowed ?? false } },
        { provide: UiToastService, useValue: toast },
      ],
    });
    await loadI18nScopes(signInI18n);
    const fixture = TestBed.createComponent(SignIn);
    fixture.componentRef.setInput('returnUrl', returnUrl);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    return {
      element,
      email: element.querySelector<HTMLInputElement>('input[type="email"]')!,
      password: element.querySelector<HTMLInputElement>('input[type="password"]')!,
    };
  }

  function type(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  async function submit(element: HTMLElement): Promise<void> {
    element.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await TestBed.inject(ApplicationRef).whenStable();
  }

  it('lets a password manager recognize the fields', async () => {
    const { email, password } = await render();

    expect(email.getAttribute('autocomplete')).toBe('username');
    expect(password.getAttribute('autocomplete')).toBe('current-password');
  });

  it('drops the failure of an earlier attempt', async () => {
    await render();

    expect(resetMutations).toHaveBeenCalledOnce();
  });

  it('shows the errors and signs nobody in when the empty form is submitted', async () => {
    const { element } = await render();

    await submit(element);

    expect(signIn).not.toHaveBeenCalled();
    expect(element.textContent).toContain('Bitte gib deine E-Mail-Adresse ein.');
    expect(element.textContent).toContain('Bitte gib dein Passwort ein.');
  });

  it('rejects an invalid email address', async () => {
    const { element, email, password } = await render();
    type(email, 'ada');
    type(password, 'geheim12');

    await submit(element);

    expect(signIn).not.toHaveBeenCalled();
    expect(element.textContent).toContain('Bitte gib eine gültige E-Mail-Adresse ein.');
  });

  it('signs in and goes to the page the user came for', async () => {
    signIn.mockResolvedValue({ id: '1' });
    const { element, email, password } = await render(idle(), '/events/1');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    type(email, 'ada@example.com');
    type(password, 'geheim12');

    await submit(element);

    expect(signIn).toHaveBeenCalledWith({ email: 'ada@example.com', password: 'geheim12' });
    expect(navigate).toHaveBeenCalledWith('/events/1');
  });

  it('goes to the start page when the return URL leaves the app', async () => {
    signIn.mockResolvedValue({ id: '1' });
    const { element, email, password } = await render(idle(), 'https://evil.example');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    type(email, 'ada@example.com');
    type(password, 'geheim12');

    await submit(element);

    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('stays on the page when signing in fails', async () => {
    signIn.mockResolvedValue(undefined);
    const { element, email, password } = await render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    type(email, 'ada@example.com');
    type(password, 'falsch');

    await submit(element);

    expect(navigate).not.toHaveBeenCalled();
  });

  it('names wrong credentials', async () => {
    const { element } = await render(failed(new Failure('unauthorized', 'Invalid credentials')));

    const alert = element.querySelector('[role="alert"]')?.textContent;
    expect(alert).toContain('Anmeldung fehlgeschlagen');
    expect(alert).toContain('E-Mail-Adresse oder Passwort ist falsch.');
  });

  it('shows the generic text for every other failure', async () => {
    const { element } = await render(failed(new Failure('too-many-requests', 'Too many')));

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Zu viele Versuche.');
  });

  it('has no accessibility violations', async () => {
    const { element } = await render();

    await expect(element).toBeAccessible();
  });

  it('has no accessibility violations with the field errors of an empty submission', async () => {
    const { element } = await render();

    await submit(element);

    expect(element.querySelector('[role="alert"] li')).not.toBeNull();
    await expect(element).toBeAccessible();
  });

  it('has no accessibility violations after a failed sign-in', async () => {
    const { element } = await render(failed(new Failure('unauthorized', 'Invalid credentials')));

    await expect(element).toBeAccessible();
  });

  describe('demo', () => {
    const demoButton = (element: HTMLElement) =>
      Array.from(element.querySelectorAll('button')).find(
        (button) => button.textContent?.trim() === 'Demo starten',
      );

    it('is not offered while the config does not allow it', async () => {
      const { element } = await render();

      expect(element.querySelector('#sign-in-demo')).toBeNull();
      expect(demoButton(element)).toBeUndefined();
    });

    it('is offered below the form with its own heading', async () => {
      const { element } = await render(idle(), undefined, { allowed: true });

      expect(element.querySelector('h2#sign-in-demo')?.textContent?.trim()).toBe(
        'Ohne Konto ausprobieren',
      );
      expect(demoButton(element)?.getAttribute('type')).toBe('button');
      expect(element.querySelector('form')?.contains(demoButton(element)!)).toBe(false);
    });

    it('starts a demo, says so and opens the form for the first event', async () => {
      startDemo.mockResolvedValue({ id: 'u1' });
      const { element } = await render(idle(), undefined, { allowed: true });
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      demoButton(element)!.click();
      await TestBed.inject(ApplicationRef).whenStable();

      expect(startDemo).toHaveBeenCalledOnce();
      expect(signIn).not.toHaveBeenCalled();
      expect(toast.success).toHaveBeenCalledWith(
        expect.stringMatching(
          /^Dein Demo-Zugang ist bereit\. Er wird am 01\.12\.2026, \d\d:30 gelöscht\.$/,
        ),
      );
      expect(navigate).toHaveBeenCalledWith('/events/new');
    });

    it('stays when the demo cannot start', async () => {
      startDemo.mockResolvedValue(undefined);
      const { element } = await render(idle(), undefined, { allowed: true });
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');

      demoButton(element)!.click();
      await TestBed.inject(ApplicationRef).whenStable();

      expect(navigate).not.toHaveBeenCalled();
    });

    it('blocks the button while the demo starts', async () => {
      const { element } = await render(idle(), undefined, { allowed: true, state: loading() });

      const button = element.querySelector<HTMLButtonElement>('.sign-in__demo-start')!;
      button.click();

      expect(startDemo).not.toHaveBeenCalled();
    });

    it('says that all demos are taken on a 409', async () => {
      const { element } = await render(idle(), undefined, {
        allowed: true,
        state: failed(new Failure('conflict', 'All demo accounts are taken')),
      });

      const alert = element.querySelector('.sign-in__demo [role="alert"]');
      expect(alert?.textContent).toContain('Demo konnte nicht starten');
      expect(alert?.textContent).toContain('Gerade sind alle Demo-Zugänge vergeben.');
    });

    it('shows the generic text for other failures', async () => {
      const { element } = await render(idle(), undefined, {
        allowed: true,
        state: failed(new Failure('too-many-requests', 'Too many demo accounts')),
      });

      const alert = element.querySelector('.sign-in__demo [role="alert"]');
      expect(alert?.textContent).not.toContain('Gerade sind alle Demo-Zugänge vergeben.');
    });

    it('has no accessibility violations', async () => {
      const { element } = await render(idle(), undefined, { allowed: true });

      await expect(element).toBeAccessible();
    });

    it('has no accessibility violations with the failure of a full demo', async () => {
      const { element } = await render(idle(), undefined, {
        allowed: true,
        state: failed(new Failure('conflict', 'All demo accounts are taken')),
      });

      await expect(element).toBeAccessible();
    });
  });
});
