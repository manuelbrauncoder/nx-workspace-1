import { Service } from '@angular/core';
import { Localized } from '@core/i18n/localized';
import { DtoMapper } from '../dto-mapper';
import { Seo, SeoImage, SeoSettings } from './seo';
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

@Service()
export class SeoDtoMapper extends DtoMapper<SeoDto, Seo> {
  toModel(dto: SeoDto): Seo {
    return {
      title: copy(dto.title),
      description: copy(dto.description),
      ogImage: dto.ogImage && copyImage(dto.ogImage),
      awayTitle: dto.awayTitle && copy(dto.awayTitle),
      awayTitleDelaySeconds: dto.awayTitleDelaySeconds,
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
      updatedAt: seo.updatedAt.toISOString(),
    };
  }

  /**
   * The body of `PUT /seo`. The settings point to an uploaded image, `url` and size belong to the
   * image itself. A field left out is removed.
   */
  toInputDto(settings: SeoSettings): SeoInputDto {
    return {
      title: trim(settings.title),
      description: trim(settings.description),
      ogImage: settings.ogImage && { id: settings.ogImage.id, alt: trim(settings.ogImage.alt) },
      awayTitle: settings.awayTitle && trim(settings.awayTitle),
      awayTitleDelaySeconds: settings.awayTitleDelaySeconds,
    };
  }
}
