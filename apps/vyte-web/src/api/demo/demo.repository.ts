import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { AppConfigService } from '@core/config/app-config';
import { map, Observable } from 'rxjs';
import { MeDtoMapper } from '../auth/me-dto.mapper';
import { Demo, DemoStart } from './demo';
import { DemoDtoMapper } from './demo-dto.mapper';
import { DemoResponseDto, DemoStartResponseDto } from './demo.dto';

/**
 * Talks to the demo endpoints: a visitor tries the app with an account that has no password and
 * is deleted after a few days. Hands out models, never DTOs.
 */
@Service()
export class DemoRepository {
  private readonly _http = inject(HttpClient);
  private readonly _config = inject(AppConfigService);
  private readonly _mapper = inject(DemoDtoMapper);
  private readonly _meMapper = inject(MeDtoMapper);

  private get _url(): string {
    return `${this._config.apiBaseUrl}/demo`;
  }

  /** Public. Creates a demo account and signs it in. 409 while all demo accounts are taken. */
  start(): Observable<DemoStart> {
    return this._http.post<DemoStartResponseDto>(this._url, null).pipe(
      map((response) => ({
        me: this._meMapper.toModel(response.user),
        demo: this._mapper.toModel(response.demo),
      })),
    );
  }

  /** Signs the demo out and deletes it with everything it created. 403 for a regular account. */
  end(): Observable<void> {
    return this._http.delete<void>(this._url);
  }

  /** The demo of the signed-in account, `undefined` for a regular one. */
  get(): Observable<Demo | undefined> {
    return this._http
      .get<DemoResponseDto>(this._url)
      .pipe(map((response) => (response.demo ? this._mapper.toModel(response.demo) : undefined)));
  }
}
