import { TestBed } from '@angular/core/testing';
import { loadI18nScopes } from '@core/i18n/testing/provide-i18n-testing';
import { provideUiDialogTesting } from '@shared/testing/dialog-testing';
import { guestListI18n } from '../guest-list/guest-list.i18n';
import { GuestQrDialog, GuestQrDialogData } from './guest-qr-dialog';

const DATA: GuestQrDialogData = {
  name: 'Ada Lovelace',
  url: 'https://vyte.example.com/rsvp/token-1',
};

describe('GuestQrDialog', () => {
  const close = vi.fn();

  beforeEach(() => vi.resetAllMocks());

  async function render(data = DATA) {
    TestBed.configureTestingModule({
      providers: provideUiDialogTesting({ data, close }),
    });
    await loadI18nScopes(guestListI18n);
    const fixture = TestBed.createComponent(GuestQrDialog);
    await fixture.whenStable();
    return { element: fixture.nativeElement as HTMLElement };
  }

  it('names the guest in the heading and says what scanning does', async () => {
    const { element } = await render();

    expect(element.querySelector('h2')?.textContent?.trim()).toBe('QR-Code für Ada Lovelace');
    expect(element.textContent).toContain(
      'Ada Lovelace scannt den Code mit der Kamera und landet direkt bei der Einladung. Ohne Kamera geht es über den Link darunter.',
    );
  });

  it('shows the personal link as a QR code with a name for screen readers', async () => {
    const { element } = await render();

    const code = element.querySelector('app-ui-qr-code svg');
    expect(code).not.toBeNull();
    expect(code?.getAttribute('aria-label')).toBe('QR-Code der Einladung für Ada Lovelace');
  });

  it('shows the same link as text below the code', async () => {
    const { element } = await render();

    const link = element.querySelector('.guest-qr-dialog__link');
    expect(link?.querySelector('.guest-qr-dialog__link-label')?.textContent?.trim()).toBe('Link');
    expect(link?.textContent).toContain('https://vyte.example.com/rsvp/token-1');
  });

  it('speaks of a group for its shared link', async () => {
    const { element } = await render({
      name: 'Familie',
      url: 'https://vyte.example.com/join/token-1',
      group: true,
    });

    expect(element.querySelector('h2')?.textContent?.trim()).toBe('QR-Code für die Gruppe Familie');
    expect(element.textContent).toContain('antwortet mit dem eigenen Namen');
    expect(element.querySelector('app-ui-qr-code svg')?.getAttribute('aria-label')).toBe(
      'QR-Code der Einladung für die Gruppe Familie',
    );
  });

  it('closes without a result', async () => {
    const { element } = await render();

    Array.from(element.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === 'Schließen')!
      .click();

    expect(close).toHaveBeenCalledOnce();
  });

  it('has no accessibility violations', async () => {
    const { element } = await render();

    await expect(element).toBeAccessible();
  });
});
