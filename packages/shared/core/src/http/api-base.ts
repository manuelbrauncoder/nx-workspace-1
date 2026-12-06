import { inject } from '@angular/core';
import { AppConfigService } from '../config/app-config';

/**
 * Base of every API class. It knows the backend address, so subclasses only write the path.
 * Mappers and anything else without a request use `AppConfigService.apiBaseUrl` directly.
 *
 * @example
 * ```ts
 * @Service()
 * export class NotesApi extends ApiBase {
 *   private get _url(): string {
 *     return this.url('/notes');
 *   }
 * }
 * ```
 */
export abstract class ApiBase {
  private readonly _config = inject(AppConfigService);

  /** Absolute URL of a backend path. The path starts with a slash and is already encoded. */
  protected url(path: string): string {
    return `${this._config.apiBaseUrl}${path}`;
  }
}
