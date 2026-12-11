import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Failure } from '@core/failure/failure';
import { loadI18nScopes } from '@core/i18n/testing/provide-i18n-testing';
import { AsyncState, failed, idle, success } from '@core/state/async-state';
import { UiConfirmDialogService } from '@shared/ui/confirm-dialog/confirm-dialog.service';
import { Media } from '../../model/media';
import { MediaUsage } from '../../model/media-usage';
import { MediaStore } from '../../state/media.store';
import { MediaLibrary } from './media-library';
import { mediaLibraryI18n } from './media-library.i18n';

const media = (id: string): Media => ({
  id,
  url: `https://api.example.com/media/${id}`,
  width: 800,
  height: 600,
  createdAt: new Date('2026-10-01T09:00:00.000Z'),
});

const file = (name: string) => new File(['a'], name, { type: 'image/png' });

describe('MediaLibrary', () => {
  const store = {
    usages: signal<ReadonlyMap<string, MediaUsage[]>>(
      new Map<string, MediaUsage[]>([['used', [{ place: 'about' }, { place: 'seo' }]]]),
    ),
    usagesState: signal(success()),
    media: signal([media('used'), media('free')]),
    mediaState: signal(success()),
    uploadMutationState: signal<AsyncState>(idle()),
    deleteMutationState: signal<AsyncState>(idle()),
    resetMutations: vi.fn(),
    loadMedia: vi.fn(),
    loadUsages: vi.fn(),
    upload: vi.fn(),
    deleteMedia: vi.fn(),
  };
  const confirm = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    store.deleteMutationState.set(idle());
    // jsdom has no object URLs.
    URL.createObjectURL = vi.fn(() => 'blob:preview');
    URL.revokeObjectURL = vi.fn();
  });

  async function render() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: MediaStore, useValue: store },
        { provide: UiConfirmDialogService, useValue: { confirm } },
      ],
    });
    await loadI18nScopes(mediaLibraryI18n);
    const fixture = TestBed.createComponent(MediaLibrary);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const tiles = () => Array.from(element.querySelectorAll<HTMLElement>('.media-library__item'));
    return { fixture, element, tiles };
  }

  async function choose(element: HTMLElement, ...files: File[]): Promise<void> {
    const input = element.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: files, configurable: true });
    input.dispatchEvent(new Event('change'));
    await TestBed.inject(ApplicationRef).whenStable();
  }

  const uploadButton = (element: HTMLElement) =>
    element.querySelector<HTMLButtonElement>('.media-library__upload > button')!;

  it('offers to delete only an image nothing uses', async () => {
    const { tiles } = await render();

    expect(store.loadMedia).toHaveBeenCalled();
    expect(store.loadUsages).toHaveBeenCalled();
    expect(tiles()[0].textContent).toContain('Verwendet in:');
    expect(tiles()[0].textContent).toContain('Startseite: Über mich');
    expect(tiles()[0].textContent).toContain('SEO: Vorschaubild');
    expect(tiles()[0].querySelector('button')).toBeNull();
    expect(tiles()[1].textContent).toContain('Unbenutzt');
    expect(tiles()[1].querySelector('button')?.getAttribute('aria-label')).toContain('Bild 1 vom');
  });

  it('deletes an image only after the user confirmed', async () => {
    const { fixture, tiles } = await render();
    confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    store.deleteMedia.mockResolvedValue(true);

    tiles()[1].querySelector('button')!.click();
    await fixture.whenStable();
    expect(store.deleteMedia).not.toHaveBeenCalled();

    tiles()[1].querySelector('button')!.click();
    await fixture.whenStable();
    expect(store.deleteMedia).toHaveBeenCalledWith('free');
  });

  it('explains a refused deletion', async () => {
    store.deleteMutationState.set(failed(new Failure('conflict', 'The image is used')));
    const { element } = await render();

    expect(element.querySelector('app-failure-alert')?.textContent).toContain(
      'Das Bild wird inzwischen auf der Website verwendet.',
    );
  });

  it('uploads the files one after the other and keeps those from the first failure on', async () => {
    const { fixture, element } = await render();
    store.upload.mockResolvedValueOnce(media('m1')).mockResolvedValueOnce(undefined);

    await choose(element, file('a.png'), file('b.png'), file('c.png'));
    uploadButton(element).click();
    await fixture.whenStable();

    expect(store.upload).toHaveBeenCalledTimes(2);
    const names = Array.from(element.querySelectorAll('app-ui-attachment'), (t) => t.textContent);
    expect(names).toHaveLength(2);
    expect(names[0]).toContain('b.png');
  });

  const heading = (element: HTMLElement) => element.querySelector('#media-library-images');

  it('moves the focus to the images after a delete and after a complete upload', async () => {
    const { fixture, element, tiles } = await render();
    document.body.append(element);
    confirm.mockResolvedValue(true);
    store.deleteMedia.mockResolvedValue(true);
    store.upload.mockResolvedValue(media('m1'));

    tiles()[1].querySelector('button')!.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(heading(element));

    await choose(element, file('a.png'));
    uploadButton(element).focus();
    uploadButton(element).click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(heading(element));
    element.remove();
  });

  it('is accessible, also with a refused deletion', async () => {
    store.deleteMutationState.set(failed(new Failure('conflict', 'The image is used')));
    const { element } = await render();

    await expect(element).toBeAccessible();
  });
});
