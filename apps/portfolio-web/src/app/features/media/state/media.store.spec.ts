import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MediaApi } from '@api/media/media.api';
import { PortfolioApi } from '@api/portfolio/portfolio.api';
import { SeoApi } from '@api/seo/seo.api';
import { Failure } from '@core/failure/failure';
import { Observable, of, throwError } from 'rxjs';
import { Media, Portfolio, Seo } from '../model/media';
import { MediaStore } from './media.store';

const media = (id: string): Media => ({
  id,
  url: `https://api.example.com/media/${id}`,
  width: 800,
  height: 600,
  createdAt: new Date('2026-10-01T09:00:00.000Z'),
});

class FakeMediaApi {
  failWith: Error | undefined;
  getAll = vi.fn(() => of([media('m1')]));
  delete = vi.fn(() => this._respond(() => undefined));

  upload(): Observable<Media> {
    return this._respond(() => media('m2'));
  }

  private _respond<T>(value: () => T): Observable<T> {
    return this.failWith ? throwError(() => this.failWith) : of(value());
  }
}

describe('MediaStore', () => {
  let mediaApi: FakeMediaApi;
  const portfolioApi = { get: vi.fn<() => Observable<Portfolio>>() };
  const seoApi = { get: vi.fn<() => Observable<Seo | undefined>>() };

  function setup(): MediaStore {
    mediaApi = new FakeMediaApi();
    portfolioApi.get
      .mockReset()
      .mockReturnValue(of({ about: { image: { id: 'm1' } } } as unknown as Portfolio));
    seoApi.get.mockReset().mockReturnValue(of({ ogImage: { id: 'm2' } } as unknown as Seo));
    TestBed.configureTestingModule({
      providers: [
        { provide: MediaApi, useValue: mediaApi },
        { provide: PortfolioApi, useValue: portfolioApi },
        { provide: SeoApi, useValue: seoApi },
      ],
    });
    return TestBed.inject(MediaStore);
  }

  const stable = () => TestBed.inject(ApplicationRef).whenStable();

  it('loads nothing before someone asks', async () => {
    setup();
    await stable();

    expect(mediaApi.getAll).not.toHaveBeenCalled();
    expect(portfolioApi.get).not.toHaveBeenCalled();
    expect(seoApi.get).not.toHaveBeenCalled();
  });

  it('loads the library once it is opened', async () => {
    const store = setup();

    store.loadMedia();
    await stable();

    expect(store.media().map((item) => item.id)).toEqual(['m1']);
  });

  it('reads where each image is used from the start page and the SEO settings', async () => {
    const store = setup();

    store.loadUsages();
    await stable();

    expect(store.usages()?.get('m1')).toEqual([{ place: 'about' }]);
    expect(store.usages()?.get('m2')).toEqual([{ place: 'seo' }]);
  });

  it('loads the usages again on the next visit, the content may have changed', async () => {
    const store = setup();
    store.loadUsages();
    await stable();

    store.loadUsages();
    await stable();

    expect(portfolioApi.get).toHaveBeenCalledTimes(2);
    expect(seoApi.get).toHaveBeenCalledTimes(2);
  });

  it('takes a deleted image out of the library', async () => {
    const store = setup();
    store.loadMedia();
    await stable();

    expect(await store.deleteMedia('m1')).toBe(true);

    expect(mediaApi.delete).toHaveBeenCalledWith('m1');
    expect(store.media()).toEqual([]);
  });

  it('keeps an image the backend refuses to delete', async () => {
    const store = setup();
    store.loadMedia();
    await stable();
    mediaApi.failWith = new Failure('conflict', 'The image is used in the about section');

    expect(await store.deleteMedia('m1')).toBe(false);

    expect(store.deleteMutationState().failure?.kind).toBe('conflict');
    expect(store.media().map((item) => item.id)).toEqual(['m1']);
  });

  it('puts an upload at the top of the loaded library', async () => {
    const store = setup();
    store.loadMedia();
    await stable();

    const uploaded = await store.upload(new File(['a'], 'a.png', { type: 'image/png' }));

    expect(uploaded?.id).toBe('m2');
    expect(store.media().map((item) => item.id)).toEqual(['m2', 'm1']);
  });

  it('reports a failed upload without touching the library', async () => {
    const store = setup();
    store.loadMedia();
    await stable();
    mediaApi.failWith = new Failure('bad-request', 'Not an image');

    expect(await store.upload(new File(['a'], 'a.txt'))).toBeUndefined();

    expect(store.uploadMutationState().failure?.kind).toBe('bad-request');
    expect(store.media().map((item) => item.id)).toEqual(['m1']);
  });
});
