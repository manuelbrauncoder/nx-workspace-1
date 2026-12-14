import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MediaApi } from '@api/media/media.api';
import { PortfolioApi } from '@api/portfolio/portfolio.api';
import { SeoApi } from '@api/seo/seo.api';
import { Failure } from '@core/failure/failure';
import { loadI18nScopes } from '@core/i18n/testing/provide-i18n-testing';
import { UiToastService } from '@shared/ui/toast/toast.service';
import { Observable, of, throwError } from 'rxjs';
import { Seo, SeoSettings } from '../../model/seo';
import { SeoEditor } from './seo-editor';
import { seoEditorI18n } from './seo-editor.i18n';

const STORED: Seo = {
  title: { de: 'Titel', en: 'Title' },
  description: { de: 'Beschreibung', en: 'Description' },
  awayTitle: { de: 'Bis gleich', en: 'See you' },
  awayTitleDelaySeconds: 4,
  updatedAt: new Date('2026-12-01T09:00:00.000Z'),
};

describe('SeoEditor', () => {
  const toast = { success: vi.fn(), error: vi.fn() };
  const get = vi.fn<() => Observable<Seo | undefined>>();
  const update = vi.fn<(settings: SeoSettings) => Observable<Seo>>();

  beforeEach(() => {
    vi.clearAllMocks();
    update.mockImplementation((settings) => of({ ...settings, updatedAt: new Date() }));
  });

  async function render(stored: Seo | undefined) {
    get.mockReturnValue(of(stored));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SeoApi, useValue: { get, update } },
        // The image field reaches the library through the app-wide `MediaStore`.
        { provide: MediaApi, useValue: { getAll: () => of([]), delete: () => of(undefined) } },
        { provide: PortfolioApi, useValue: { get: () => of({}) } },
        { provide: UiToastService, useValue: toast },
      ],
    });
    await loadI18nScopes(seoEditorI18n);
    const fixture = TestBed.createComponent(SeoEditor);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const settle = () => TestBed.inject(ApplicationRef).whenStable();

  /** The control of the field with this label inside the fieldset with this legend. */
  function control(element: HTMLElement, legend: string, label: string) {
    const fieldset = Array.from(element.querySelectorAll('fieldset')).find(
      (candidate) => candidate.querySelector(':scope > legend')?.textContent?.trim() === legend,
    )!;
    const labelElement = Array.from(fieldset.querySelectorAll('label')).find(
      (candidate) => candidate.textContent?.replace('*', '').trim() === label,
    )!;
    return fieldset.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      `#${labelElement.htmlFor}`,
    )!;
  }

  function type(field: HTMLInputElement | HTMLTextAreaElement, value: string): void {
    field.value = value;
    field.dispatchEvent(new Event('input'));
  }

  async function submit(element: HTMLElement): Promise<void> {
    element.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  }

  /** A control outside any group, by its label. */
  function field(element: HTMLElement, label: string) {
    const labelElement = Array.from(element.querySelectorAll('label')).find(
      (candidate) => candidate.textContent?.replace('*', '').trim() === label,
    )!;
    return element.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      `#${labelElement.htmlFor}`,
    )!;
  }

  const button = (element: HTMLElement, text: string) =>
    Array.from(element.querySelectorAll('button')).find(
      (candidate) =>
        candidate.textContent?.trim() === text || candidate.getAttribute('aria-label') === text,
    )!;

  /** Adds a command and fills it in. */
  async function addCommand(element: HTMLElement, name: string): Promise<void> {
    button(element, 'Befehl hinzufügen').click();
    await settle();
    const number = element.querySelectorAll('.seo-editor__command').length;
    const legend = `Befehl ${number}`;
    type(control(element, legend, 'Name'), name);
    type(control(element, legend, 'Beschreibung'), 'Refill');
    type(control(element, legend, 'Antwort'), '☕ Done.');
    await settle();
  }

  const WITH_CONSOLE: Seo = {
    ...STORED,
    developerConsole: {
      enabled: true,
      banner: ' /\\_/\\',
      greeting: 'Hi there',
      commands: [
        { name: 'coffee', description: 'Refill', output: '☕ Done.', url: 'https://example.com' },
      ],
    },
  };

  const stepperButtons = (element: HTMLElement) =>
    Array.from(element.querySelectorAll<HTMLButtonElement>('.form-stepper button'));

  it('says that nothing is stored yet', async () => {
    const element = await render(undefined);

    expect(element.textContent).toContain('Noch nicht gespeichert');
  });

  it('prefills the stored values', async () => {
    const element = await render(STORED);

    expect(element.textContent).not.toContain('Noch nicht gespeichert');
    expect(control(element, 'Titel', 'Deutsch').value).toBe('Titel');
    expect(control(element, 'Titel', 'Englisch').value).toBe('Title');
    expect(control(element, 'Beschreibung', 'Deutsch').value).toBe('Beschreibung');
    expect(control(element, 'Text', 'Deutsch').value).toBe('Bis gleich');
    expect(element.querySelector('.form-stepper output')?.textContent?.trim()).toBe('4');
  });

  it('saves the values without an away title when both away fields are empty', async () => {
    const element = await render(undefined);
    type(control(element, 'Titel', 'Deutsch'), 'Titel');
    type(control(element, 'Titel', 'Englisch'), 'Title');
    type(control(element, 'Beschreibung', 'Deutsch'), 'Beschreibung');
    type(control(element, 'Beschreibung', 'Englisch'), 'Description');

    await submit(element);

    expect(update).toHaveBeenCalledTimes(1);
    const saved = update.mock.calls[0][0];
    expect(saved.title).toEqual({ de: 'Titel', en: 'Title' });
    expect(saved.description).toEqual({ de: 'Beschreibung', en: 'Description' });
    expect(saved.awayTitle).toBeUndefined();
    expect(saved.ogImage).toBeUndefined();
    expect(saved.developerConsole).toBeUndefined();
    expect(toast.success).toHaveBeenCalledWith('SEO-Einstellungen gespeichert');
  });

  it('does not save and names the missing fields of an empty form', async () => {
    const element = await render(undefined);

    await submit(element);

    expect(update).not.toHaveBeenCalled();
    expect(element.textContent).toContain('Bitte fülle dieses Feld aus.');
    // Also with the errors and the disabled stepper.
    await expect(element).toBeAccessible();
  });

  it('requires both languages of the away title once one is filled', async () => {
    const element = await render(STORED);
    type(control(element, 'Text', 'Englisch'), '');

    await submit(element);

    expect(update).not.toHaveBeenCalled();
    expect(element.textContent).toContain('Bitte fülle beide Sprachen aus oder lass beide leer.');
  });

  it('disables the delay stepper while the away title is empty', async () => {
    const element = await render(undefined);
    expect(stepperButtons(element).every((button) => button.disabled)).toBe(true);

    type(control(element, 'Text', 'Deutsch'), 'Bis gleich');
    await settle();

    expect(stepperButtons(element).some((button) => button.disabled)).toBe(false);
  });

  it('prefills the console greeting, banner in monospace', async () => {
    const element = await render(WITH_CONSOLE);

    expect(element.querySelector('[role="switch"]')?.getAttribute('aria-checked')).toBe('true');
    const banner = field(element, 'Banner');
    expect(banner.value).toBe(' /\\_/\\');
    expect(banner.classList).toContain('form-textarea__control--monospace');
    expect(banner.lang).toBe('en');
    expect(field(element, 'Begrüßung').value).toBe('Hi there');
    expect(control(element, 'Befehl 1', 'Name').value).toBe('coffee');
    expect(control(element, 'Befehl 1', 'Link').value).toBe('https://example.com');
  });

  it('saves the console greeting with a new command', async () => {
    const element = await render(STORED);
    (element.querySelector('[role="switch"]') as HTMLElement).click();
    type(field(element, 'Banner'), '  hello  \n');
    type(field(element, 'Begrüßung'), 'Hi');
    await addCommand(element, 'coffee');

    await submit(element);

    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0][0].developerConsole).toEqual({
      enabled: true,
      banner: '  hello  \n',
      greeting: 'Hi',
      commands: [{ name: 'coffee', description: 'Refill', output: '☕ Done.', url: undefined }],
    });
  });

  it('keeps the texts of a switched off greeting', async () => {
    const element = await render(WITH_CONSOLE);
    (element.querySelector('[role="switch"]') as HTMLElement).click();
    await settle();

    await submit(element);

    expect(update.mock.calls[0][0].developerConsole).toMatchObject({
      enabled: false,
      greeting: 'Hi there',
    });
  });

  it.each([
    ['Make Tea', 'Nur Kleinbuchstaben, Ziffern und _, am Anfang ein Buchstabe.'],
    ['whoami', 'Diesen Namen nutzt schon die Website, JavaScript oder der Browser.'],
    ['clear', 'Diesen Namen nutzt schon die Website, JavaScript oder der Browser.'],
    ['location', 'Diesen Namen nutzt schon die Website, JavaScript oder der Browser.'],
    ['coffee', 'Jeder Befehl braucht einen eigenen Namen.'],
  ])('does not save the command name %s', async (name, message) => {
    const element = await render(WITH_CONSOLE);
    await addCommand(element, name);

    await submit(element);

    expect(update).not.toHaveBeenCalled();
    expect(element.textContent).toContain(message);
  });

  it.each(['example.com', 'https://github.com@evil.example/'])(
    'does not save the link %s',
    async (url) => {
      const element = await render(WITH_CONSOLE);
      type(control(element, 'Befehl 1', 'Link'), url);

      await submit(element);

      expect(update).not.toHaveBeenCalled();
      expect(element.textContent).toContain(
        'Bitte gib eine Adresse mit http:// oder https:// ein, ohne Benutzername und Passwort.',
      );
    },
  );

  it('does not save a banner with a tab and puts the cursor there', async () => {
    const element = await render(WITH_CONSOLE);
    type(field(element, 'Banner'), 'a\tb');

    await submit(element);

    expect(update).not.toHaveBeenCalled();
    expect(element.textContent).toContain('Tabs und unsichtbare Steuerzeichen sind nicht erlaubt.');
    expect(document.activeElement).toBe(field(element, 'Banner'));
  });

  it('puts the cursor into the name of a new command', async () => {
    const element = await render(WITH_CONSOLE);

    button(element, 'Befehl hinzufügen').click();
    await settle();

    expect(document.activeElement).toBe(control(element, 'Befehl 2', 'Name'));
  });

  it('puts the remove button after the fields of a command', async () => {
    const element = await render(WITH_CONSOLE);

    const command = element.querySelector('.seo-editor__command')!;
    expect(command.lastElementChild).toBe(button(element, 'Befehl 1 entfernen'));
    expect(button(element, 'Befehl 1 entfernen').textContent?.trim()).toBe('Entfernen');
  });

  it('moves the focus to the add button after removing at the limit', async () => {
    const commands = Array.from({ length: 10 }, (_, index) => ({
      name: `cmd${index}`,
      description: 'Refill',
      output: 'Done',
    }));
    const element = await render({
      ...WITH_CONSOLE,
      developerConsole: { ...WITH_CONSOLE.developerConsole!, commands },
    });
    expect(button(element, 'Befehl hinzufügen').disabled).toBe(true);

    button(element, 'Befehl 10 entfernen').click();
    await settle();

    expect(button(element, 'Befehl hinzufügen').disabled).toBe(false);
    expect(document.activeElement).toBe(button(element, 'Befehl hinzufügen'));
  });

  it('removes a command and moves the focus to the add button', async () => {
    const element = await render(WITH_CONSOLE);

    button(element, 'Befehl 1 entfernen').click();
    await settle();

    expect(element.querySelector('.seo-editor__command')).toBeNull();
    expect(element.textContent).toContain('Noch keine eigenen Befehle.');
    expect(document.activeElement).toBe(button(element, 'Befehl hinzufügen'));
  });

  it('shows the failure and no toast when saving fails', async () => {
    update.mockReturnValue(throwError(() => new Failure('server', 'boom', { status: 500 })));
    const element = await render(STORED);

    await submit(element);

    expect(toast.success).not.toHaveBeenCalled();
    expect(element.querySelector('app-failure-alert')?.textContent).toContain(
      'Die Einstellungen wurden nicht gespeichert',
    );
  });

  it('is accessible, also with a preview image and its alt text', async () => {
    await expect(await render(STORED)).toBeAccessible();
    TestBed.resetTestingModule();

    const withImage: Seo = {
      ...STORED,
      ogImage: {
        id: 'a3c1e0f2-5b7d-4c8e-9f10-112233445566',
        url: 'https://api.example.com/media/a3c1e0f2-5b7d-4c8e-9f10-112233445566',
        width: 1200,
        height: 630,
        alt: { de: 'Logo', en: 'Logo' },
      },
    };
    const element = await render(withImage);
    expect(element.textContent).toContain('Alternativtext');
    await expect(element).toBeAccessible();
    TestBed.resetTestingModule();

    await expect(await render(WITH_CONSOLE)).toBeAccessible();
  });
});
