import { Component, computed, ElementRef, inject, linkedSignal, viewChild } from '@angular/core';
import {
  applyEach,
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
import { DeveloperConsole } from '@core/log/developer-console';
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
import { FormSwitch } from '@shared/form-controls/form-switch/form-switch';
import { FormText } from '@shared/form-controls/form-text/form-text';
import { FormTextarea } from '@shared/form-controls/form-textarea/form-textarea';
import { UiBreadcrumb, UiBreadcrumbItem } from '@shared/ui/breadcrumb/breadcrumb';
import { UiButton } from '@shared/ui/button/button';
import { UiCardImports } from '@shared/ui/card/card';
import { UiIcon } from '@shared/ui/icon/icon';
import { UiText } from '@shared/ui/text/text';
import { UiToastService } from '@shared/ui/toast/toast.service';
import {
  CONSOLE_BUILTIN_COMMANDS,
  CONSOLE_LIMITS,
  DeveloperConsoleSettings,
  isReservedConsoleName,
  Seo,
  SEO_LIMITS,
  SeoSettings,
} from '../../model/seo';
import { SiteSeoStore } from '../../state/site-seo.store';

/** An own command of the console. Empty `url`: no link. */
interface ConsoleCommandFormModel {
  name: string;
  description: string;
  output: string;
  url: string;
}

/** Empty texts: left out. */
interface DeveloperConsoleFormModel {
  enabled: boolean;
  banner: string;
  greeting: string;
  commands: ConsoleCommandFormModel[];
}

interface SeoFormModel {
  title: Localized<string>;
  description: Localized<string>;
  ogImage: ImageForm;
  /** Both empty: no away title. */
  awayTitle: Localized<string>;
  awayTitleDelaySeconds: number;
  developerConsole: DeveloperConsoleFormModel;
}

const URL_PATTERN = /^https?:\/\/\S+$/;

const isBlank = (text: string) => text.trim() === '';
const isEmpty = (text: Localized<string>) => isBlank(text.de) && isBlank(text.en);

const emptyCommand = (): ConsoleCommandFormModel => ({
  name: '',
  description: '',
  output: '',
  url: '',
});

const toConsoleModel = (
  settings: DeveloperConsoleSettings | undefined,
): DeveloperConsoleFormModel => ({
  enabled: settings?.enabled ?? false,
  banner: settings?.banner ?? '',
  greeting: settings?.greeting ?? '',
  commands: (settings?.commands ?? []).map((command) => ({
    name: command.name,
    description: command.description,
    output: command.output,
    url: command.url ?? '',
  })),
});

/** Switched off and empty: nothing to store. */
const fromConsoleModel = (
  model: DeveloperConsoleFormModel,
): DeveloperConsoleSettings | undefined =>
  !model.enabled && isBlank(model.banner) && isBlank(model.greeting) && !model.commands.length
    ? undefined
    : {
        enabled: model.enabled,
        banner: model.banner,
        greeting: model.greeting,
        // Field by field: Signal Forms marks each entry of a list with a symbol of its own.
        commands: model.commands.map((command) => ({
          name: command.name,
          description: command.description,
          output: command.output,
          url: command.url || undefined,
        })),
      };

const toModel = (seo: Seo | undefined): SeoFormModel => ({
  title: seo ? { ...seo.title } : localizedOf(''),
  description: seo ? { ...seo.description } : localizedOf(''),
  ogImage: toImageForm(seo?.ogImage),
  awayTitle: seo?.awayTitle ? { ...seo.awayTitle } : localizedOf(''),
  awayTitleDelaySeconds: seo?.awayTitleDelaySeconds ?? SEO_LIMITS.awayDelayDefault,
  developerConsole: toConsoleModel(seo?.developerConsole),
});

const fromModel = (model: SeoFormModel): SeoSettings => ({
  title: model.title,
  description: model.description,
  ogImage: fromImageForm(model.ogImage),
  awayTitle: isEmpty(model.awayTitle) ? undefined : model.awayTitle,
  awayTitleDelaySeconds: model.awayTitleDelaySeconds,
  developerConsole: fromConsoleModel(model.developerConsole),
});

/**
 * The SEO settings on `/admin/seo`: title, description and preview image of the start page, the
 * tab title while visitors look elsewhere and the greeting in the browser console. The first save
 * creates them.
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
    FormSwitch,
    FormText,
    FormTextarea,
    ImageField,
    UiBreadcrumb,
    UiButton,
    UiCardImports,
    UiIcon,
    UiText,
  ],
  styleUrl: './seo-editor.scss',
  templateUrl: './seo-editor.html',
})
export class SeoEditor {
  private readonly _store = inject(SiteSeoStore);
  private readonly _i18n = inject(I18nService);
  private readonly _toast = inject(UiToastService);
  private readonly _developerConsole = inject(DeveloperConsole);

  private readonly _breadcrumb: UiBreadcrumbItem[] = [
    { labelKey: 'admin.areas.hub', path: '/admin' },
    { labelKey: 'admin.areas.seo' },
  ];
  /** Each text has a field per language, labelled with the name of the language. */
  private readonly _languages = [
    { code: 'de', label: 'seoEditor.languages.de' },
    { code: 'en', label: 'seoEditor.languages.en' },
  ] as const;
  private readonly _maxCommands = CONSOLE_LIMITS.commands;
  private readonly _builtinCommands = CONSOLE_BUILTIN_COMMANDS.join(', ');
  // The button carries `UiButton`, so the element has to be asked for.
  private readonly _addCommandButton = viewChild('addCommand', {
    read: ElementRef<HTMLButtonElement>,
  });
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
      this._consoleRules(path.developerConsole);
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
      this._requiredText(language, limit);
    }
  }

  private _requiredText<K extends PathKind>(path: SchemaPathTree<string, K>, limit: number) {
    required(path, {
      message: () => this._i18n.translate('seoEditor.validation.required'),
    });
    // Spaces alone do not count, the backend trims them away.
    validate(path, ({ value }) =>
      value() !== '' && isBlank(value())
        ? { kind: 'blank', message: this._i18n.translate('seoEditor.validation.required') }
        : undefined,
    );
    this._maxLength(path, limit);
  }

  /** The console texts are English only, so one field each. */
  private _consoleRules<K extends PathKind>(path: SchemaPathTree<DeveloperConsoleFormModel, K>) {
    this._maxLength(path.banner, CONSOLE_LIMITS.banner);
    this._maxLength(path.greeting, CONSOLE_LIMITS.greeting);
    applyEach(path.commands, (command) => {
      this._requiredText(command.name, CONSOLE_LIMITS.commandName);
      validate(command.name, ({ value, valueOf }) => {
        const name = value().trim();
        const names = valueOf(path.commands).map((other) => other.name.trim());
        return this._commandNameError(name, names);
      });
      this._requiredText(command.description, CONSOLE_LIMITS.commandDescription);
      this._requiredText(command.output, CONSOLE_LIMITS.commandOutput);
      validate(command.url, ({ value }) =>
        value().trim() !== '' && !URL_PATTERN.test(value().trim())
          ? { kind: 'url', message: this._i18n.translate('seoEditor.console.validation.url') }
          : undefined,
      );
    });
  }

  /** What the console needs of a name: a free variable, once among the commands. */
  private _commandNameError(name: string, names: readonly string[]) {
    if (name === '') return undefined;
    if (!CONSOLE_LIMITS.commandNamePattern.test(name)) {
      return {
        kind: 'pattern',
        message: this._i18n.translate('seoEditor.console.validation.namePattern'),
      };
    }
    if (isReservedConsoleName(name) || !this._developerConsole.isNameFree(name)) {
      return {
        kind: 'reserved',
        message: this._i18n.translate('seoEditor.console.validation.nameReserved'),
      };
    }
    if (names.filter((other) => other === name).length > 1) {
      return {
        kind: 'duplicate',
        message: this._i18n.translate('seoEditor.console.validation.nameTwice'),
      };
    }
    return undefined;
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

  private _addCommand(): void {
    this._updateCommands((commands) => [...commands, emptyCommand()]);
  }

  private _removeCommand(index: number): void {
    this._updateCommands((commands) => commands.filter((_command, position) => position !== index));
    // The removed command took the focus with it.
    this._addCommandButton()?.nativeElement.focus();
  }

  private _updateCommands(
    change: (commands: ConsoleCommandFormModel[]) => ConsoleCommandFormModel[],
  ): void {
    this._model.update((model) => ({
      ...model,
      developerConsole: {
        ...model.developerConsole,
        commands: change(model.developerConsole.commands),
      },
    }));
  }

  private async _save(): Promise<void> {
    if (await this._store.save(fromModel(this._model()))) {
      this._toast.success(this._i18n.translate('seoEditor.saved'));
    }
  }
}
