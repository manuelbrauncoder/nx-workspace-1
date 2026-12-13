import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthStore } from '@features/auth/public-api';
import { AppHeader } from './app-header';

@Component({ imports: [AppHeader], template: `<app-header [(drawerOpen)]="open" />` })
class Host {
  readonly open = signal(false);
}

describe('AppHeader', () => {
  let host: Host;

  async function render(role: 'user' | 'admin' | undefined) {
    const me = signal(role ? { role, email: 'ada@example.com' } : undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthStore,
          useValue: {
            me,
            isSignedIn: () => me() !== undefined,
            isAdmin: () => me()?.role === 'admin',
            isDemo: () => false,
            signOutMutationState: () => ({ loadingState: 'idle' }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('has no navigation of its own, the account menu holds the pages', async () => {
    const element = await render('admin');

    expect(element.querySelector('header nav')).toBeNull();
    expect(element.querySelector('app-account-menu button[aria-label="Konto"]')).not.toBeNull();
  });

  it('offers the sign-in link and no language toggle to a visitor', async () => {
    const element = await render(undefined);

    expect(element.querySelector('app-language-toggle')).toBeNull();
    expect(element.querySelector('app-account-menu a')?.getAttribute('href')).toBe('/sign-in');
  });

  it('has the menu button for the drawer, also for a visitor', async () => {
    const element = await render(undefined);

    element.querySelector<HTMLButtonElement>('button[aria-label="Menü öffnen"]')!.click();

    expect(host.open()).toBe(true);
  });

  it('has no accessibility violations for an admin', async () => {
    const element = await render('admin');

    await expect(element).toBeAccessible();
  });
});
