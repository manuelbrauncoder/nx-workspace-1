import { Component, computed, inject, linkedSignal } from '@angular/core';
import {
  disabled,
  form,
  FormField,
  FormRoot,
  max,
  maxLength,
  min,
  PathKind,
  required,
  SchemaPathTree,
  validate,
} from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import { Localized, localizedOf } from '@core/i18n/localized';
import { TranslatePipe } from '@core/i18n/translate.pipe';
import {
  fromImageForm,
  ImageField,
  ImageForm,
  imageRules,
  toImageForm,
} from '@features/media/public-api';
import { AsyncContent } from '@shared/async-content/async-content';
import { FailureAlert } from '@shared/failure-alert/failure-alert';
import { FormStepper } from '@shared/form-controls/form-stepper/form-stepper';
import { FormText } from '@shared/form-controls/form-text/form-text';
import { FormTextarea } from '@shared/form-controls/form-textarea/form-textarea';
import { UiBreadcrumb, UiBreadcrumbItem } from '@shared/ui/breadcrumb/breadcrumb';
import { UiButton } from '@shared/ui/button/button';
import { UiText } from '@shared/ui/text/text';
import { UiToastService } from '@shared/ui/toast/toast.service';
import { Seo, SEO_LIMITS, SeoSettings } from '../../model/seo';
import { SiteSeoStore } from '../../state/site-seo.store';

interface SeoFormModel {
  title: Localized<string>;
  description: Localized<string>;
  ogImage: ImageForm;
  /** Both empty: no away title. */
  awayTitle: Localized<string>;
  awayTitleDelaySeconds: number;
}

const isBlank = (text: string) => text.trim() === '';
const isEmpty = (text: Localized<string>) => isBlank(text.de) && isBlank(text.en);

const toModel = (seo: Seo | undefined): SeoFormModel => ({
  title: seo ? { ...seo.title } : localizedOf(''),
  description: seo ? { ...seo.description } : localizedOf(''),
  ogImage: toImageForm(seo?.ogImage),
  awayTitle: seo?.awayTitle ? { ...seo.awayTitle } : localizedOf(''),
  awayTitleDelaySeconds: seo?.awayTitleDelaySeconds ?? SEO_LIMITS.awayDelayDefault,
});

const fromModel = (model: SeoFormModel): SeoSettings => ({
  title: model.title,
  description: model.description,
  ogImage: fromImageForm(model.ogImage),
  awayTitle: isEmpty(model.awayTitle) ? undefined : model.awayTitle,
  awayTitleDelaySeconds: model.awayTitleDelaySeconds,
});

/**
 * The SEO settings on `/admin/seo`: title, description and preview image of the start page, and
 * the tab title while visitors look elsewhere. The first save creates them.
 */
@Component({
  selector: 'app-seo-editor',
  imports: [
    FormField,
    FormRoot,
    RouterLink,
    TranslatePipe,
    AsyncContent,
    FailureAlert,
    FormStepper,
    FormText,
    FormTextarea,
    ImageField,
    UiBreadcrumb,
    UiButton,
    UiText,
  ],
  styleUrl: './seo-editor.scss',
  templateUrl: './seo-editor.html',
})
export class SeoEditor {
  private readonly _store = inject(SiteSeoStore);
  private readonly _i18n = inject(I18nService);
  private readonly _toast = inject(UiToastService);

  private readonly _breadcrumb: UiBreadcrumbItem[] = [
    { labelKey: 'admin.areas.hub', path: '/admin' },
    { labelKey: 'admin.areas.seo' },
  ];
  /** Each text has a field per language, labelled with the name of the language. */
  private readonly _languages = [
    { code: 'de', label: 'seoEditor.languages.de' },
    { code: 'en', label: 'seoEditor.languages.en' },
  ] as const;
  private readonly _saving = computed(() => this._store.mutationState().loadingState === 'loading');

  /** Starts from the stored settings and follows them after a save. */
  private readonly _model = linkedSignal(() => toModel(this._store.seo()));

  /** Submitted by `FormRoot`, which only runs the action once the form is valid. */
  private readonly _seoForm = form(
    this._model,
    (path) => {
      this._textRules(path.title, SEO_LIMITS.title);
      this._textRules(path.description, SEO_LIMITS.description);
      imageRules(path.ogImage, this._i18n, { optional: true });
      this._awayTitleRules(path.awayTitle);
      min(path.awayTitleDelaySeconds, SEO_LIMITS.awayDelayMin);
      max(path.awayTitleDelaySeconds, SEO_LIMITS.awayDelayMax);
      // Without a text there is nothing to wait for.
      disabled(path.awayTitleDelaySeconds, ({ valueOf }) => isEmpty(valueOf(path.awayTitle)));
    },
    { submission: { action: () => this._save() } },
  );

  constructor() {
    // A failure from an earlier visit does not belong here.
    this._store.resetMutations();
    this._store.load();
  }

  /** Both languages required. Messages are functions, so a visible error follows the language. */
  private _textRules<K extends PathKind>(
    path: SchemaPathTree<Localized<string>, K>,
    limit: number,
  ) {
    for (const language of [path.de, path.en]) {
      required(language, {
        message: () => this._i18n.translate('seoEditor.validation.required'),
      });
      // Spaces alone do not count, the backend trims them away.
      validate(language, ({ value }) =>
        value() !== '' && isBlank(value())
          ? { kind: 'blank', message: this._i18n.translate('seoEditor.validation.required') }
          : undefined,
      );
      this._maxLength(language, limit);
    }
  }

  /** Both languages or none: an away title in one language only would leave the other tab plain. */
  private _awayTitleRules<K extends PathKind>(path: SchemaPathTree<Localized<string>, K>) {
    for (const [language, other] of [
      [path.de, path.en],
      [path.en, path.de],
    ] as const) {
      validate(language, ({ value, valueOf }) =>
        isBlank(value()) && !isBlank(valueOf(other))
          ? {
              kind: 'required',
              message: this._i18n.translate('seoEditor.validation.bothLanguages'),
            }
          : undefined,
      );
      this._maxLength(language, SEO_LIMITS.awayTitle);
    }
  }

  private _maxLength<K extends PathKind>(path: SchemaPathTree<string, K>, limit: number): void {
    maxLength(path, limit, {
      message: () => this._i18n.translate('seoEditor.validation.tooLong', { max: limit }),
    });
  }

  private async _save(): Promise<void> {
    if (await this._store.save(fromModel(this._model()))) {
      this._toast.success(this._i18n.translate('seoEditor.saved'));
    }
  }
}
