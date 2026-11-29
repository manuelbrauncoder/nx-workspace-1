import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID, Service, signal } from '@angular/core';

const STORAGE_KEY = 'analytics.ignoreDevice';

/**
 * Whether this browser is left out of the page views, e.g. the own phone without signing in.
 * Set by the admin on the analytics page and kept in `localStorage`, on this device only. Views
 * of a signed-in admin are not counted by the backend anyway.
 */
@Service()
export class DeviceOptOut {
  private readonly _isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly _ignored = signal(this._read());

  readonly ignored = this._ignored.asReadonly();

  set(ignored: boolean): void {
    this._ignored.set(ignored);
    if (!this._isBrowser) return;
    try {
      if (ignored) {
        localStorage.setItem(STORAGE_KEY, '1');
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // storage blocked, e.g. by the browser settings: holds until the page is reloaded
    }
  }

  private _read(): boolean {
    if (!this._isBrowser) return false;
    try {
      return localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }
}
