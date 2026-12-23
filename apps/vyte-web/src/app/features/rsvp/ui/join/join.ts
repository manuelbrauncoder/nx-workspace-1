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
import { form, FormField, FormRoot, maxLength, pattern, required } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { injectResponseStatus } from '@core/http/response-status';
import { I18nService } from '@core/i18n/i18n.service';
import { LocalDatePipe } from '@core/i18n/local-date.pipe';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import { injectPageSeo } from '@core/seo/inject-page-seo';
import { AsyncContent } from '@shared/async-content/async-content';
import { FailureAlert } from '@shared/failure-alert/failure-alert';
import { FormText } from '@shared/form-controls/form-text/form-text';
import { UiButton } from '@shared/ui/button/button';
import { UiText } from '@shared/ui/text/text';
import { GUEST_NAME_MAX_LENGTH, UpcomingGroupInvitation } from '../../model/invitation';
import { hostNames } from '../../model/invitation-time';
import { ANSWERED_THROUGH_GROUP } from '../../model/personal-link';
import { GroupInvitationStore } from '../../state/group-invitation.store';
import { AnswerFields } from '../answer-fields/answer-fields';
import { AnswerModel, answerRules, emptyAnswer, toRsvpAnswer } from '../answer-fields/answer-rules';
import { InvitationContent } from '../invitation-content/invitation-content';
import { invitationSeo } from '../invitation-seo';

interface JoinModel {
  name: string;
  answer: AnswerModel;
}

/**
 * The page of a group link on `/join/:token`: the invitation, and a form that also asks for the
 * name, because the link does not tell who opened it. The answer creates a guest, whose personal
 * page `/rsvp/:token` takes over from there.
 */
@Component({
  selector: 'app-join',
  imports: [
    FormField,
    FormRoot,
    LocalDatePipe,
    TranslatePipe,
    AsyncContent,
    FailureAlert,
    FormText,
    UiButton,
    UiText,
    AnswerFields,
    InvitationContent,
  ],
  styleUrl: './join.scss',
  templateUrl: './join.html',
})
export class Join {
  /** Route parameter, bound through `withComponentInputBinding()`. */
  readonly token = input.required<string>();

  private readonly _store = inject(GroupInvitationStore);
  private readonly _i18n = inject(I18nService);
  private readonly _router = inject(Router);
  private readonly _injector = inject(Injector);

  /** Tells why there is no form, or that the event is over. */
  private readonly _statusHeading = viewChild<ElementRef<HTMLElement>>('statusHeading');

  private readonly _notFound = computed(
    () => this._store.invitationState().failure?.kind === 'not-found',
  );
  /** The invitation before the event, `undefined` while loading and after the event. */
  private readonly _upcoming = computed((): UpcomingGroupInvitation | undefined => {
    const invitation = this._store.invitation();
    return invitation && !invitation.past ? invitation : undefined;
  });
  private readonly _showForm = computed(() => {
    const invitation = this._upcoming();
    return !!invitation && invitation.open && !invitation.full;
  });

  private readonly _hosts = computed(() => {
    const hosts = this._upcoming()?.event.hosts ?? [];
    return hosts.length > 0 ? hostNames(hosts, this._i18n.locale()) : undefined;
  });
  /** German and English conjugate for one host differently than for several. */
  private readonly _oneHost = computed(() => this._upcoming()?.event.hosts.length === 1);

  /** Handed to `InvitationContent`, so it keeps `this`. */
  private readonly _imageUrl = (imageId: string) => this._store.imageUrl(imageId);

  private readonly _model = signal<JoinModel>({ name: '', answer: emptyAnswer() });
  private readonly _maxCompanions = computed(() => this._upcoming()?.maxCompanions ?? 0);

  private readonly _joinForm = form(
    this._model,
    (path) => {
      const t = this._i18n;
      required(path.name, { message: () => t.translate('join.form.nameRequired') });
      pattern(path.name, /\S/, { message: () => t.translate('join.form.nameRequired') });
      maxLength(path.name, GUEST_NAME_MAX_LENGTH, {
        message: () => t.translate('join.form.nameTooLong', { max: GUEST_NAME_MAX_LENGTH }),
      });
      answerRules(path.answer, t, this._maxCompanions);
    },
    {
      submission: {
        action: () => this._send(),
        // The button is far below the name, so the first field to fix comes into view.
        onInvalid: () => this._joinForm().errorSummary()[0]?.fieldTree().focusBoundControl(),
      },
    },
  );

  private readonly _failure = computed(() => this._store.answerMutationState().failure);
  private readonly _failureMessage = computed(() => {
    switch (this._failure()?.kind) {
      case 'conflict':
        return this._i18n.translate('join.form.conflict');
      case 'not-found':
        return this._i18n.translate('join.form.linkGone');
      default:
        return undefined;
    }
  });

  private readonly _setResponseStatus = injectResponseStatus();

  constructor() {
    effect(() => this._store.select(this.token()));
    // `app-async-content` would set it, but the page shows its own message for this case.
    effect(() => {
      if (this._notFound()) {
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

  /** The form counts as submitting until this is done, so the page change is part of it. */
  private async _send(): Promise<void> {
    const { name, answer: fields } = this._model();
    const answer = toRsvpAnswer(fields);
    if (!answer) {
      return;
    }
    const guestToken = await this._store.answer({ name, ...answer });
    if (guestToken) {
      // Replaces this page, so "back" does not lead to an empty form and a second guest.
      await this._router.navigate(['/rsvp', guestToken], {
        replaceUrl: true,
        info: ANSWERED_THROUGH_GROUP,
      });
    } else if (!this._showForm()) {
      // Closed, full or over by now: the form is gone, its place tells why.
      afterNextRender(() => this._statusHeading()?.nativeElement.focus(), {
        injector: this._injector,
      });
    }
  }
}
