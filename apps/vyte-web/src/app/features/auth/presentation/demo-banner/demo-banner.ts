import { Component, inject } from '@angular/core';
import { LocalDatePipe } from '@core/i18n/local-date.pipe';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { AuthStore } from '../../application/auth.store';

/**
 * A bar below the header while a demo account is signed in: says when it is deleted with
 * everything it created. Renders nothing for a regular account. Its texts are in the shared
 * scope, because it is on every page.
 */
@Component({
  selector: 'app-demo-banner',
  imports: [LocalDatePipe, TranslatePipe],
  styleUrl: './demo-banner.scss',
  templateUrl: './demo-banner.html',
})
export class DemoBanner {
  private readonly _store = inject(AuthStore);
}
