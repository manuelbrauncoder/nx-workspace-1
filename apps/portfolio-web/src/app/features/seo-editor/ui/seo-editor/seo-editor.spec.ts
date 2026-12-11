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
import { SeoEditorStore } from '../../state/seo-editor.store';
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
        SeoEditorStore,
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
  });
});
