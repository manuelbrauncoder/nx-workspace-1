import { Service } from '@angular/core';
import { Localized } from '@core/i18n/localized';
import { DtoMapper } from '../dto-mapper';
import {
  ConsoleCommandSettings,
  DeveloperConsoleSettings,
  normalizeConsoleText,
  normalizeLineBreaks,
  Seo,
  SeoImage,
  SeoSettings,
} from './seo';
import { SeoDto, SeoInputDto } from './seo.dto';

const copy = (value: Localized<string>): Localized<string> => ({ de: value.de, en: value.en });
const trim = (value: Localized<string>): Localized<string> => ({
  de: value.de.trim(),
  en: value.en.trim(),
});
const copyImage = (image: SeoImage): SeoImage => ({
  id: image.id,
  url: image.url,
  width: image.width,
  height: image.height,
  alt: copy(image.alt),
});

const copyCommand = (command: ConsoleCommandSettings): ConsoleCommandSettings => ({
  name: command.name,
  description: command.description,
  output: command.output,
  url: command.url,
});

const copyConsole = (settings: DeveloperConsoleSettings): DeveloperConsoleSettings => ({
  enabled: settings.enabled,
  banner: settings.banner,
  greeting: settings.greeting,
  commands: settings.commands.map(copyCommand),
});

/** Tidied like the backend does it, the banner stays as typed; an empty text is left out. */
const toConsoleInput = (
  settings: DeveloperConsoleSettings,
): NonNullable<SeoInputDto['developerConsole']> => ({
  enabled: settings.enabled,
  banner: settings.banner?.trim() ? normalizeLineBreaks(settings.banner) : undefined,
  greeting: settings.greeting?.trim() || undefined,
  commands: settings.commands.map((command) => ({
    name: command.name.trim(),
    description: command.description.trim(),
    output: normalizeConsoleText(command.output),
    url: command.url?.trim() || undefined,
  })),
});

@Service()
export class SeoDtoMapper extends DtoMapper<SeoDto, Seo> {
  toModel(dto: SeoDto): Seo {
    return {
      title: copy(dto.title),
      description: copy(dto.description),
      ogImage: dto.ogImage && copyImage(dto.ogImage),
      awayTitle: dto.awayTitle && copy(dto.awayTitle),
      awayTitleDelaySeconds: dto.awayTitleDelaySeconds,
      developerConsole: dto.developerConsole && copyConsole(dto.developerConsole),
      updatedAt: new Date(dto.updatedAt),
    };
  }

  toDto(seo: Seo): SeoDto {
    return {
      title: copy(seo.title),
      description: copy(seo.description),
      ogImage: seo.ogImage && copyImage(seo.ogImage),
      awayTitle: seo.awayTitle && copy(seo.awayTitle),
      awayTitleDelaySeconds: seo.awayTitleDelaySeconds,
      developerConsole: seo.developerConsole && copyConsole(seo.developerConsole),
      updatedAt: seo.updatedAt.toISOString(),
    };
  }

  /**
   * The body of `PUT /seo`. The settings point to an uploaded image, `url` and size belong to the
   * image itself. A field left out is removed. The texts are tidied the way the backend stores
   * them.
   */
  toInputDto(settings: SeoSettings): SeoInputDto {
    return {
      title: trim(settings.title),
      description: trim(settings.description),
      ogImage: settings.ogImage && { id: settings.ogImage.id, alt: trim(settings.ogImage.alt) },
      awayTitle: settings.awayTitle && trim(settings.awayTitle),
      awayTitleDelaySeconds: settings.awayTitleDelaySeconds,
      developerConsole: settings.developerConsole && toConsoleInput(settings.developerConsole),
    };
  }
}
