import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { ApiBase } from '@core/http/api-base';
import { map, Observable } from 'rxjs';
import { Seo, SeoSettings } from './seo';
import { SeoDtoMapper } from './seo-dto.mapper';
import { SeoResponseDto } from './seo.dto';

/** Talks to the SEO endpoint and hands out models, never DTOs. */
@Service()
export class SeoApi extends ApiBase {
  private readonly _http = inject(HttpClient);
  private readonly _mapper = inject(SeoDtoMapper);

  private get _url(): string {
    return this.url('/seo');
  }

  /** The settings in every language, `undefined` until an admin saved them. Public. */
  get(): Observable<Seo | undefined> {
    return this._http.get<SeoResponseDto>(this._url).pipe(map((dto) => this._toModel(dto)));
  }

  /** Admin only. Replaces the settings as a whole: a field left out is removed. */
  update(settings: SeoSettings): Observable<Seo> {
    return this._http.put<SeoResponseDto>(this._url, this._mapper.toInputDto(settings)).pipe(
      map((dto) => {
        const seo = this._toModel(dto);
        if (!seo) {
          throw new Error('PUT /seo answered without settings');
        }
        return seo;
      }),
    );
  }

  private _toModel({ seo }: SeoResponseDto): Seo | undefined {
    return seo ? this._mapper.toModel(seo) : undefined;
  }
}
