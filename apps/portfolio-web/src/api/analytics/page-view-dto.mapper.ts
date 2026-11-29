import { Service } from '@angular/core';
import { DtoMapper } from '../dto-mapper';
import { PageViewDto } from './analytics.dto';
import { PageView } from './page-view';

@Service()
export class PageViewDtoMapper extends DtoMapper<PageViewDto, PageView> {
  toModel(dto: PageViewDto): PageView {
    return {
      path: dto.path,
      entry: dto.entry,
      referrer: dto.referrer,
      ref: dto.ref,
      language: dto.lang,
    };
  }

  /** Leaves out what is not set, the backend reads referrer and ref of an entry only. */
  toDto(view: PageView): PageViewDto {
    return {
      path: view.path,
      entry: view.entry,
      lang: view.language,
      ...(view.entry && view.referrer ? { referrer: view.referrer } : {}),
      ...(view.entry && view.ref ? { ref: view.ref } : {}),
    };
  }
}
