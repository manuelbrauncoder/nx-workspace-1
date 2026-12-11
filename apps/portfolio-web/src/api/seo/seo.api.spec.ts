import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '@core/config/app-config';
import { firstValueFrom } from 'rxjs';
import { SeoApi } from './seo.api';
import { SeoDto } from './seo.dto';

const DTO: SeoDto = {
  title: { de: 'Titel', en: 'Title' },
  description: { de: 'Beschreibung', en: 'Description' },
  awayTitle: { de: 'Bis gleich', en: 'See you' },
  awayTitleDelaySeconds: 3,
  updatedAt: '2026-12-11T09:00:00.000Z',
};

describe('SeoApi', () => {
  let api: SeoApi;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: 'https://api.example.com' } },
      ],
    });
    api = TestBed.inject(SeoApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('loads the settings and unwraps them', async () => {
    const seo = firstValueFrom(api.get());
    backend.expectOne('https://api.example.com/seo').flush({ seo: DTO });

    expect(await seo).toMatchObject({
      title: DTO.title,
      awayTitle: DTO.awayTitle,
      updatedAt: new Date(DTO.updatedAt),
    });
  });

  it('answers undefined while no settings are saved', async () => {
    const seo = firstValueFrom(api.get());
    backend.expectOne('https://api.example.com/seo').flush({ seo: null });

    expect(await seo).toBeUndefined();
  });

  it('replaces the settings with PUT', async () => {
    const saved = firstValueFrom(
      api.update({ title: DTO.title, description: DTO.description, awayTitleDelaySeconds: 3 }),
    );
    const request = backend.expectOne('https://api.example.com/seo');
    request.flush({ seo: { ...DTO, awayTitle: undefined } });

    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      title: DTO.title,
      description: DTO.description,
      awayTitleDelaySeconds: 3,
    });
    expect((await saved).awayTitle).toBeUndefined();
  });

  it('fails when PUT answers without settings', async () => {
    const saved = firstValueFrom(
      api.update({ title: DTO.title, description: DTO.description, awayTitleDelaySeconds: 3 }),
    );
    backend.expectOne('https://api.example.com/seo').flush({ seo: null });

    await expect(saved).rejects.toThrow('PUT /seo answered without settings');
  });
});
