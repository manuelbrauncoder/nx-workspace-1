import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { UiDialogService } from '@shared/ui/dialog/dialog.service';
import { UiRichText } from '@shared/ui/rich-text/rich-text';
import { UiText } from '@shared/ui/text/text';
import { InvitationEvent, InvitationImage } from '../../model/invitation';
import { InvitationWhen } from '../invitation-when/invitation-when';
import { RsvpImageDialog, RsvpImageDialogData } from '../rsvp-image-dialog/rsvp-image-dialog';

/**
 * What an invitation tells about its event: cover, time and place, description and gallery. The
 * same on the personal page of a guest and on the page of a group link.
 */
@Component({
  selector: 'app-invitation-content',
  imports: [NgOptimizedImage, TranslatePipe, UiRichText, UiText, InvitationWhen],
  styleUrl: './invitation-content.scss',
  templateUrl: './invitation-content.html',
})
export class InvitationContent {
  readonly event = input.required<InvitationEvent>();
  /** Address of the event as a calendar file. */
  readonly calendarUrl = input<string>();
  /** Address of an image, which depends on the link the page was opened with. */
  readonly imageUrl = input.required<(imageId: string) => string | undefined>();

  private readonly _dialog = inject(UiDialogService);

  private readonly _cover = computed(() => this.event().images[0]);
  private readonly _gallery = computed(() => this.event().images.slice(1));

  private _src(image: InvitationImage): string {
    return this.imageUrl()(image.id) ?? '';
  }

  private _openImage(image: InvitationImage, number: number): void {
    this._dialog.open<void, RsvpImageDialogData>(RsvpImageDialog, {
      data: {
        src: this._src(image),
        width: image.width,
        height: image.height,
        number,
        total: this.event().images.length,
      },
    });
  }
}
