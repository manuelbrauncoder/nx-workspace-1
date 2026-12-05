import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AsyncState, idle, loading } from '@core/state/async-state';
import { UiConfirmDialogService } from '@shared/ui/confirm-dialog/confirm-dialog.service';
import { UiToastService } from '@shared/ui/toast/toast.service';
import { Me } from '../../model/me';
import { AuthStore } from '../../state/auth.store';
import { AccountMenu } from './account-menu';

const ME: Me = {
  id: '1',
  email: 'ada@example.com',
  name: 'Ada',
  role: 'user',
  createdAt: new Date('2026-01-12T09:00:00.000Z'),
};

/** The last entry of the menu. */
function signOutItem(menu: HTMLElement): HTMLButtonElement {
  return Array.from(menu.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]')).at(-1)!;
}

describe('AccountMenu', () => {
  const signOut = vi.fn();
  const toast = { success: vi.fn(), error: vi.fn() };
  const confirm = vi.fn();

  beforeEach(() => vi.clearAllMocks());

  async function render(
    me: Me | undefined,
    demo = false,
    layout: 'menu' | 'list' = 'menu',
    signOutMutationState: AsyncState = idle(),
  ) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthStore,
          useValue: {
            me: signal(me),
            isAdmin: signal(me?.role === 'admin'),
            isDemo: signal(demo),
            signOutMutationState: signal(signOutMutationState),
            signOut,
          },
        },
        { provide: UiToastService, useValue: toast },
        { provide: UiConfirmDialogService, useValue: { confirm } },
      ],
    });
    const fixture = TestBed.createComponent(AccountMenu);
    fixture.componentRef.setInput('layout', layout);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  async function openMenu(me: Me, demo = false) {
    const rendered = await render(me, demo);
    rendered.element.querySelector<HTMLButtonElement>('button[aria-label="Konto"]')!.click();
    await rendered.fixture.whenStable();
    return { ...rendered, menu: document.querySelector<HTMLElement>('[role="menu"]')! };
  }

  it('links to the sign-in page when nobody is signed in', async () => {
    const { element } = await render(undefined);

    const link = element.querySelector('a');
    expect(link?.textContent?.trim()).toBe('Anmelden');
    expect(link?.getAttribute('href')).toBe('/sign-in');
    expect(element.querySelector('button')).toBeNull();
  });

  it('shows name and email of the signed-in user in the menu', async () => {
    const { menu } = await openMenu(ME);

    expect(menu.textContent).toContain('Ada');
    expect(menu.textContent).toContain('ada@example.com');
  });

  it('shows the email once for a user without a name', async () => {
    const { menu } = await openMenu({ ...ME, name: undefined });

    expect(menu.textContent?.match(/ada@example\.com/g)).toHaveLength(1);
  });

  it('signs out, confirms it and opens the sign-in page', async () => {
    signOut.mockResolvedValue(true);
    const { fixture, menu } = await openMenu(ME);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    signOutItem(menu).click();
    await fixture.whenStable();

    expect(signOut).toHaveBeenCalledOnce();
    expect(toast.success).toHaveBeenCalledWith('Du bist abgemeldet');
    expect(navigate).toHaveBeenCalledWith('/sign-in');
  });

  it('reports a failed sign-out and stays on the page', async () => {
    signOut.mockResolvedValue(false);
    const { fixture, menu } = await openMenu(ME);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');

    signOutItem(menu).click();
    await fixture.whenStable();

    expect(toast.error).toHaveBeenCalledWith('Abmelden fehlgeschlagen');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('signs out a regular account without asking', async () => {
    signOut.mockResolvedValue(true);
    const { fixture, menu } = await openMenu(ME);
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    signOutItem(menu).click();
    await fixture.whenStable();

    expect(confirm).not.toHaveBeenCalled();
  });

  describe('of a demo account', () => {
    const DEMO: Me = { ...ME, email: 'demo-1@demo.invalid', name: 'Demo' };

    it('says it is a demo and hides the made-up address', async () => {
      const { menu } = await openMenu(DEMO, true);

      expect(menu.querySelector('.account-menu__name')?.textContent?.trim()).toBe('Demo-Zugang');
      expect(menu.textContent).not.toContain('demo-1@demo.invalid');
      expect(menu.querySelector('app-ui-menu-group')?.getAttribute('aria-label')).toBe(
        'Demo-Zugang',
      );
    });

    it('asks before signing out and signs out once confirmed', async () => {
      confirm.mockResolvedValue(true);
      signOut.mockResolvedValue(true);
      const { fixture, menu } = await openMenu(DEMO, true);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      signOutItem(menu).click();
      await fixture.whenStable();

      expect(confirm).toHaveBeenCalledWith(
        expect.objectContaining({ heading: 'Demo beenden?', confirmLabel: 'Abmelden' }),
      );
      expect(signOut).toHaveBeenCalledOnce();
      expect(navigate).toHaveBeenCalledWith('/sign-in');
    });

    it('stays signed in when the question is cancelled', async () => {
      confirm.mockResolvedValue(false);
      const { fixture, menu } = await openMenu(DEMO, true);

      signOutItem(menu).click();
      await fixture.whenStable();

      expect(signOut).not.toHaveBeenCalled();
    });

    it('has no accessibility violations with the menu open', async () => {
      await openMenu(DEMO, true);

      await expect(document.querySelector<HTMLElement>('[role="menu"]')!).toBeAccessible();
    });
  });

  it('has no accessibility violations for a visitor', async () => {
    const { element } = await render(undefined);

    await expect(element).toBeAccessible();
  });

  it('has no accessibility violations for a signed-in user', async () => {
    const { element } = await render(ME);

    await expect(element).toBeAccessible();
  });

  it('leads every signed-in user to the events', async () => {
    const { menu, fixture } = await openMenu(ME);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    const entry = Array.from(menu.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Events',
    );
    entry!.click();
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith('/events');
  });

  it('shows the events to an admin above the accounts', async () => {
    const { menu } = await openMenu({ ...ME, role: 'admin' });

    const labels = Array.from(menu.querySelectorAll('[role="menuitem"]')).map((item) =>
      item.textContent?.trim(),
    );
    expect(labels).toEqual(['Events', 'Administration', 'Abmelden']);
  });

  it('leads an admin to the accounts', async () => {
    const { menu, fixture } = await openMenu({ ...ME, role: 'admin' });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    const entry = Array.from(menu.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Administration'),
    );
    entry!.click();
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith('/admin/users');
  });

  it('keeps the accounts from a user without admin rights', async () => {
    const { menu } = await openMenu(ME);

    expect(menu.textContent).not.toContain('Administration');
  });

  it('has no accessibility violations with the menu of an admin open', async () => {
    const { menu } = await openMenu({ ...ME, role: 'admin' });

    await expect(menu).toBeAccessible();
  });

  describe('as a list in the drawer', () => {
    const entries = (element: HTMLElement) =>
      Array.from(element.querySelectorAll('.account-menu__entry'), (entry) =>
        entry.textContent?.trim(),
      );

    it('shows the user with the avatar and the entries without a menu', async () => {
      const { element } = await render(ME, false, 'list');

      expect(element.querySelector('nav')?.getAttribute('aria-label')).toBe('Konto');
      expect(element.querySelector('.account-menu__avatar')).not.toBeNull();
      expect(element.querySelector('.account-menu__name')?.textContent?.trim()).toBe('Ada');
      expect(element.textContent).toContain('ada@example.com');
      expect(entries(element)).toEqual(['Events', 'Abmelden']);
      expect(element.querySelector('button[aria-label="Konto"]')).toBeNull();
    });

    it('links an admin to the administration', async () => {
      const { element } = await render({ ...ME, role: 'admin' }, false, 'list');

      expect(entries(element)).toEqual(['Events', 'Administration', 'Abmelden']);
      expect(
        Array.from(element.querySelectorAll('a.account-menu__entry'), (link) =>
          link.getAttribute('href'),
        ),
      ).toEqual(['/events', '/admin']);
    });

    it('signs out from the list', async () => {
      signOut.mockResolvedValue(true);
      const { fixture, element } = await render(ME, false, 'list');
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      Array.from(element.querySelectorAll<HTMLButtonElement>('button.account-menu__entry'))
        .find((button) => button.textContent?.includes('Abmelden'))!
        .click();
      await fixture.whenStable();

      expect(signOut).toHaveBeenCalledOnce();
      expect(navigate).toHaveBeenCalledWith('/sign-in');
    });

    it('asks a demo before signing out and hides its address', async () => {
      confirm.mockResolvedValue(false);
      const { fixture, element } = await render(
        { ...ME, email: 'demo-1@demo.invalid', name: 'Demo' },
        true,
        'list',
      );

      expect(element.querySelector('.account-menu__name')?.textContent?.trim()).toBe('Demo-Zugang');
      expect(element.textContent).not.toContain('demo-1@demo.invalid');
      Array.from(element.querySelectorAll<HTMLButtonElement>('button.account-menu__entry'))
        .find((button) => button.textContent?.includes('Abmelden'))!
        .click();
      await fixture.whenStable();

      expect(confirm).toHaveBeenCalledOnce();
      expect(signOut).not.toHaveBeenCalled();
    });

    it('offers the sign-in page to a visitor as a full button', async () => {
      const { element } = await render(undefined, false, 'list');

      const link = element.querySelector('a.account-menu__sign-in');
      expect(link?.getAttribute('href')).toBe('/sign-in');
      expect(link?.textContent?.trim()).toBe('Anmelden');
    });

    it('blocks signing out while it runs', async () => {
      const { element } = await render(ME, false, 'list', loading());

      const button = Array.from(
        element.querySelectorAll<HTMLButtonElement>('button.account-menu__entry'),
      ).find((candidate) => candidate.textContent?.includes('Abmelden'))!;
      expect(button.getAttribute('aria-busy')).toBe('true');
      button.click();

      expect(signOut).not.toHaveBeenCalled();
    });

    it('has no accessibility violations', async () => {
      const { element } = await render({ ...ME, role: 'admin' }, false, 'list');

      await expect(element).toBeAccessible();
    });

    it('has no accessibility violations for a demo and for a visitor', async () => {
      const demo = await render({ ...ME, name: 'Demo' }, true, 'list');
      await expect(demo.element).toBeAccessible();
      TestBed.resetTestingModule();

      const visitor = await render(undefined, false, 'list');
      await expect(visitor.element).toBeAccessible();
    });
  });
});
