import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormRoot } from '@angular/forms/signals';
import { injectResponseStatus } from '@core/http/response-status';
import { I18nService } from '@core/i18n/i18n.service';
import { LocalDatePipe } from '@core/i18n/local-date.pipe';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { injectPageSeo } from '@core/seo/inject-page-seo';
import { AsyncContent } from '@shared/async-content/async-content';
import { FailureAlert } from '@shared/failure-alert/failure-alert';
import { UiButton } from '@shared/ui/button/button';
import { UiIcon } from '@shared/ui/icon/icon';
import { UiText } from '@shared/ui/text/text';
import { UpcomingInvitation } from '../../model/invitation';
import { hostNames } from '../../model/invitation-time';
import { RsvpStore } from '../../state/rsvp.store';
import { AnswerFields } from '../answer-fields/answer-fields';
import { AnswerModel, answerRules, emptyAnswer, toRsvpAnswer } from '../answer-fields/answer-rules';
import { InvitationContent } from '../invitation-content/invitation-content';
import { invitationSeo } from '../invitation-seo';
import { InvitationWhen } from '../invitation-when/invitation-when';

/**
 * The personal page of a guest on `/rsvp/:token`: the invitation with its form, after answering
 * the thanks with the answer, after the deadline the event without a form, after the event only
 * that it is over.
 */
@Component({
  selector: 'app-rsvp',
  imports: [
    FormRoot,
    LocalDatePipe,
    TranslatePipe,
    AsyncContent,
    FailureAlert,
    UiButton,
    UiIcon,
    UiText,
    AnswerFields,
    InvitationContent,
    InvitationWhen,
  ],
  styleUrl: './rsvp.scss',
  templateUrl: './rsvp.html',
})
export class Rsvp {
  /** Route parameter, bound through `withComponentInputBinding()`. */
  readonly token = input.required<string>();

  private readonly _store = inject(RsvpStore);
  private readonly _i18n = inject(I18nService);
  private readonly _injector = inject(Injector);

  private readonly _heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly _formHeading = viewChild<ElementRef<HTMLElement>>('formHeading');

  /** The invitation before the event, `undefined` while loading and after the event. */
  private readonly _upcoming = computed((): UpcomingInvitation | undefined => {
    const invitation = this._store.invitation();
    return invitation && !invitation.past ? invitation : undefined;
  });

  /** "Antwort ändern" shows the form again over the thanks. */
  private readonly _editing = signal(false);
  private readonly _answered = computed(() => {
    const response = this._upcoming()?.guest.response;
    return response !== undefined && response !== 'pending';
  });
  private readonly _showThanks = computed(() => this._answered() && !this._editing());
  private readonly _showForm = computed(
    () => (this._upcoming()?.open ?? false) && (!this._answered() || this._editing()),
  );

  private readonly _hosts = computed(() => {
    const hosts = this._upcoming()?.event.hosts ?? [];
    return hosts.length > 0 ? hostNames(hosts, this._i18n.locale()) : undefined;
  });

  /** German and English conjugate for one host differently than for several. */
  private readonly _oneHost = computed(() => this._upcoming()?.event.hosts.length === 1);

  /** Handed to `InvitationContent`, so it keeps `this`. */
  private readonly _imageUrl = (imageId: string) => this._store.imageUrl(imageId);

  private readonly _until = computed(() => this._upcoming()?.answersUntil);

  private readonly _model = signal<AnswerModel>(emptyAnswer());
  private readonly _maxCompanions = computed(() => this._upcoming()?.guest.maxCompanions ?? 0);

  /** "Du bringst 1 Erwachsenen und 2 Kinder mit.", without children only the number of people. */
  private readonly _bringing = computed(() => {
    const guest = this._upcoming()?.guest;
    if (!guest) {
      return '';
    }
    const t = this._i18n;
    const { companions, childCompanions: count } = guest;
    if (count === 0) {
      return companions === 1
        ? t.translate('rsvp.thanks.withOne')
        : t.translate('rsvp.thanks.with', { count: companions });
    }
    const children =
      count === 1
        ? t.translate('rsvp.thanks.childrenOne')
        : t.translate('rsvp.thanks.children', { count });
    const adultCount = companions - count;
    if (adultCount === 0) {
      return t.translate('rsvp.thanks.withChildren', { children });
    }
    const adults =
      adultCount === 1
        ? t.translate('rsvp.thanks.adultsOne')
        : t.translate('rsvp.thanks.adults', { count: adultCount });
    return t.translate('rsvp.thanks.withBoth', { adults, children });
  });

  private readonly _sending = computed(
    () => this._store.answerMutationState().loadingState === 'loading',
  );

  private readonly _answerForm = form(
    this._model,
    (path) => answerRules(path, this._i18n, this._maxCompanions),
    { submission: { action: () => this._send() } },
  );

  private readonly _setResponseStatus = injectResponseStatus();

  constructor() {
    effect(() => this._store.select(this.token()));
    // `app-async-content` would set it, but the page shows its own message for this case.
    effect(() => {
      if (this._store.invitationState().failure?.kind === 'not-found') {
        this._setResponseStatus(404);
      }
    });
    injectPageSeo(() => {
      const invitation = this._store.invitation();
      if (!invitation || invitation.past) {
        return invitation && { title: invitation.event.title };
      }
      return invitationSeo(invitation.event, this._store.previewImage(), this._i18n);
    });
  }

  /** Fills the form with the answer so far, so changing starts from it. */
  private _edit(): void {
    const guest = this._upcoming()?.guest;
    if (!guest) {
      return;
    }
    this._model.set({
      response: guest.response === 'pending' ? null : guest.response,
      adults: guest.companions - guest.childCompanions,
      children: guest.childCompanions,
      message: guest.message ?? '',
    });
    this._answerForm().reset();
    this._store.resetMutations();
    this._editing.set(true);
    // The form is what the guest asked for, further down the page.
    afterNextRender(() => this._formHeading()?.nativeElement.focus(), { injector: this._injector });
  }

  private _cancelEdit(): void {
    this._editing.set(false);
    this._focusHeading();
  }

  private async _send(): Promise<void> {
    const answer = toRsvpAnswer(this._model());
    if (!answer) {
      return;
    }
    const saved = await this._store.answer(answer);
    if (saved) {
      this._editing.set(false);
      // The page changed from the form to the thanks. Its focused heading tells what happened,
      // a toast would only say the same twice.
      this._focusHeading();
    }
  }

  private _focusHeading(): void {
    afterNextRender(() => this._heading()?.nativeElement.focus(), { injector: this._injector });
  }
}
