import {
  afterNextRender,
  Component,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { HlmToasterImports } from '@spartan-ng/helm/sonner';
import { UiToastPosition, UiToastService } from '../toast.service';

/**
 * Outlet for the toasts of `UiToastService`. Rendered exactly once, in the root component.
 *
 * Its live regions move to the end of `<body>` in the browser: an open dialog or sheet hides
 * every other child of `<body>` from assistive tech, but leaves elements with `aria-live` alone.
 * So a message is read out also while a dialog is open, e.g. a failed sign-out in the drawer.
 *
 * @example
 * <app-ui-toaster [theme]="theme.resolved()" />
 */
@Component({
  selector: 'app-ui-toaster',
  imports: [HlmToasterImports],
  styleUrl: './toaster.scss',
  templateUrl: './toaster.html',
})
export class UiToaster {
  /** Color scheme of the toasts, bound to the resolved app theme. */
  readonly theme = input<'light' | 'dark'>('light');
  /** Default corner for all toasts. A single toast can override it through its options. */
  readonly position = input<UiToastPosition>('top-right');

  private readonly _toasts = inject(UiToastService);
  private readonly _status = viewChild.required<ElementRef<HTMLElement>>('status');
  private readonly _alert = viewChild.required<ElementRef<HTMLElement>>('alert');

  constructor() {
    const body = inject(DOCUMENT).body;
    // Moved nodes keep their bindings; on the server they stay where they are.
    afterNextRender(() => {
      body.append(this._status().nativeElement, this._alert().nativeElement);
    });
    inject(DestroyRef).onDestroy(() => {
      this._status().nativeElement.remove();
      this._alert().nativeElement.remove();
    });
  }
}
