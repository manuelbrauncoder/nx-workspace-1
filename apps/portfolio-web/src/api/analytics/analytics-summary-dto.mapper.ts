import { Service } from '@angular/core';
import { DtoMapper } from '../dto-mapper';
import { AnalyticsSummary } from './analytics-summary';
import { AnalyticsSummaryDto } from './analytics.dto';

@Service()
export class AnalyticsSummaryDtoMapper extends DtoMapper<AnalyticsSummaryDto, AnalyticsSummary> {
  toModel(dto: AnalyticsSummaryDto): AnalyticsSummary {
    return {
      days: dto.days,
      views: dto.views,
      visits: dto.visits,
      daily: dto.daily.map((row) => ({
        day: new Date(`${row.day}T00:00:00Z`),
        views: row.views,
        visits: row.visits,
      })),
      pages: dto.pages.map((row) => ({ ...row })),
      referrers: dto.referrers.map((row) => ({ ...row })),
      refs: dto.refs.map((row) => ({ ...row })),
      countries: dto.countries.map((row) => ({ ...row })),
      devices: dto.devices.map((row) => ({ ...row })),
      languages: dto.languages.map((row) => ({ language: row.lang, visits: row.visits })),
    };
  }

  toDto(summary: AnalyticsSummary): AnalyticsSummaryDto {
    return {
      days: summary.days,
      views: summary.views,
      visits: summary.visits,
      daily: summary.daily.map((row) => ({
        day: row.day.toISOString().slice(0, 10),
        views: row.views,
        visits: row.visits,
      })),
      pages: summary.pages.map((row) => ({ ...row })),
      referrers: summary.referrers.map((row) => ({ ...row })),
      refs: summary.refs.map((row) => ({ ...row })),
      countries: summary.countries.map((row) => ({ ...row })),
      devices: summary.devices.map((row) => ({ ...row })),
      languages: summary.languages.map((row) => ({ lang: row.language, visits: row.visits })),
    };
  }
}
