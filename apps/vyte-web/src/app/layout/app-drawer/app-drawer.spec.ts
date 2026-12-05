import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthStore } from '@features/auth/public-api';
import { AppDrawer } from './app-drawer';

@Component({ template: '' })
class Page {}

@Component({ imports: [AppDrawer], template: `<app-drawer [(open)]="open" />` })
class Host {
  readonly open = signal(true);
}

describe('AppDrawer', () => {
  let host: Host;

  async function render(role: 'user' | 'admin' | undefined) {
    const me = signal(role ? { role, email: 'ada@example.com', name: 'Ada' } : undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'events', component: Page }]),
        {
          provide: AuthStore,
          useValue: {
            me,
            isSignedIn: () => me() !== undefined,
            isAdmin: () => me()?.role === 'admin',
            isDemo: () => false,
            signOutMutationState: () => ({ loadingState: 'idle' }),
            signOut: vi.fn(),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    await fixture.whenStable();
    // The drawer renders into an overlay, so look at the whole document.
    return { root: document.body, fixture };
  }

  const panel = (root: HTMLElement) => root.querySelector<HTMLElement>('.app-drawer__content')!;
  const links = (root: HTMLElement) =>
    Array.from(panel(root).querySelectorAll('a'), (link) => link.getAttribute('href'));
  const texts = (root: HTMLElement) =>
    Array.from(panel(root).querySelectorAll('.account-menu__entry'), (entry) =>
      entry.textContent?.trim(),
    );

  it('shows the user, the events and signing out to a user', async () => {
    const { root } = await render('user');

    expect(panel(root).querySelector('.account-menu__name')?.textContent?.trim()).toBe('Ada');
    expect(texts(root)).toEqual(['Events', 'Abmelden']);
    expect(links(root)).toEqual(['/events']);
  });

  it('adds the administration for an admin', async () => {
    const { root } = await render('admin');

    expect(texts(root)).toEqual(['Events', 'Administration', 'Abmelden']);
    expect(links(root)).toEqual(['/events', '/admin']);
  });

  it('offers the sign-in link to a visitor', async () => {
    const { root } = await render(undefined);

    expect(links(root)).toEqual(['/sign-in']);
    expect(texts(root)).toEqual([]);
  });

  it('has the language at the bottom, also for a visitor', async () => {
    const { root } = await render(undefined);

    expect(panel(root).lastElementChild?.querySelector('app-language-toggle')).not.toBeNull();
  });

  it('closes when one of its links is activated', async () => {
    const { root, fixture } = await render('user');

    panel(root).querySelector<HTMLAnchorElement>('a[href="/events"]')!.click();
    await fixture.whenStable();

    expect(host.open()).toBe(false);
  });

  it('has no accessibility violations while open for a visitor', async () => {
    const { root } = await render(undefined);

    await expect(root).toBeAccessible();
  });

  it('has no accessibility violations while open for an admin', async () => {
    const { root } = await render('admin');

    await expect(root).toBeAccessible();
  });
});
