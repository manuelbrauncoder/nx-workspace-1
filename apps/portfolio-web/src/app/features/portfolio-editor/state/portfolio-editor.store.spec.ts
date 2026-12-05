import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MediaRepository } from '@api/media/media.repository';
import { PortfolioRepository } from '@api/portfolio/portfolio.repository';
import { Failure } from '@core/failure/failure';
import { Observable, of, throwError } from 'rxjs';
import {
  ContactSection,
  Media,
  Portfolio,
  PortfolioSectionName,
  PortfolioSections,
} from '../model/portfolio';
import { PortfolioEditorStore } from './portfolio-editor.store';

const CONTACT: ContactSection = {
  headline: { de: 'Kontakt', en: 'Contact' },
  description: { de: 'Schreib mir', en: 'Write to me' },
};

const EMPTY: Portfolio = {
  hero: undefined,
  about: undefined,
  projects: undefined,
  skills: undefined,
  contact: undefined,
  settings: undefined,
  seo: undefined,
};

const media = (id: string): Media => ({
  id,
  url: `https://api.example.com/media/${id}`,
  width: 800,
  height: 600,
  createdAt: new Date('2026-10-01T09:00:00.000Z'),
});

abstract class FakeRepository {
  failWith: Error | undefined;

  protected _respond<T>(value: () => T): Observable<T> {
    return this.failWith ? throwError(() => this.failWith) : of(value());
  }
}

class FakePortfolioRepository extends FakeRepository {
  portfolio: Portfolio = { ...EMPTY };
  create = vi.fn(<K extends PortfolioSectionName>(_name: K, value: PortfolioSections[K]) =>
    this._respond(() => value),
  );
  update = vi.fn(<K extends PortfolioSectionName>(_name: K, value: PortfolioSections[K]) =>
    this._respond(() => value),
  );

  get(): Observable<Portfolio> {
    return of(this.portfolio);
  }
}

class FakeMediaRepository extends FakeRepository {
  getAll = vi.fn(() => of([media('m1')]));
  delete = vi.fn(() => this._respond(() => undefined));

  upload(): Observable<Media> {
    return this._respond(() => media('m2'));
  }
}

describe('PortfolioEditorStore', () => {
  let portfolioRepository: FakePortfolioRepository;
  let mediaRepository: FakeMediaRepository;

  function setup(portfolio: Portfolio = EMPTY): PortfolioEditorStore {
    portfolioRepository = new FakePortfolioRepository();
    portfolioRepository.portfolio = portfolio;
    mediaRepository = new FakeMediaRepository();
    TestBed.configureTestingModule({
      providers: [
        PortfolioEditorStore,
        { provide: PortfolioRepository, useValue: portfolioRepository },
        { provide: MediaRepository, useValue: mediaRepository },
      ],
    });
    return TestBed.inject(PortfolioEditorStore);
  }

  const stable = () => TestBed.inject(ApplicationRef).whenStable();

  it('creates a section that does not exist yet and shows it right away', async () => {
    const store = setup();
    await stable();

    expect(await store.save('contact', CONTACT)).toBe(true);

    expect(portfolioRepository.create).toHaveBeenCalledWith('contact', CONTACT);
    expect(portfolioRepository.update).not.toHaveBeenCalled();
    expect(store.portfolio()?.contact).toEqual(CONTACT);
  });

  it('changes a section that exists', async () => {
    const store = setup({ ...EMPTY, contact: CONTACT });
    await stable();
    const changed = { ...CONTACT, headline: { de: 'Schreib mir', en: 'Write me' } };

    await store.save('contact', changed);

    expect(portfolioRepository.update).toHaveBeenCalledWith('contact', changed);
    expect(store.portfolio()?.contact).toEqual(changed);
  });

  it('keeps the stored section when saving fails', async () => {
    const store = setup({ ...EMPTY, contact: CONTACT });
    await stable();
    portfolioRepository.failWith = new Failure('forbidden', 'Admin rights are missing');

    expect(await store.save('contact', { ...CONTACT, headline: CONTACT.description })).toBe(false);

    expect(store.mutationState().failure?.kind).toBe('forbidden');
    expect(store.portfolio()?.contact).toEqual(CONTACT);
  });

  it('loads the library only once it is opened', async () => {
    const store = setup();
    await stable();
    expect(mediaRepository.getAll).not.toHaveBeenCalled();

    store.loadMedia();
    await stable();

    expect(store.media().map((item) => item.id)).toEqual(['m1']);
  });

  it('takes a deleted image out of the library', async () => {
    const store = setup();
    store.loadMedia();
    await stable();

    expect(await store.deleteMedia('m1')).toBe(true);

    expect(mediaRepository.delete).toHaveBeenCalledWith('m1');
    expect(store.media()).toEqual([]);
  });

  it('keeps an image the backend refuses to delete', async () => {
    const store = setup();
    store.loadMedia();
    await stable();
    mediaRepository.failWith = new Failure('conflict', 'The image is used in the about section');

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
});
