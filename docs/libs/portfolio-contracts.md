# portfolio-contracts

The wire format between `portfolio-api` and `portfolio-web`: the schemas of the portfolio content, the SEO settings, the media, the contact messages, the legal pages and the page view counter. Like `contracts`, it imports nothing but `zod`.

| Item    | Value                                                                  |
| ------- | ---------------------------------------------------------------------- |
| Folder  | [packages/portfolio/contracts](../../packages/portfolio/contracts/src) |
| Alias   | `@portfolio/contracts/*`, e.g. `@portfolio/contracts/media`            |
| Tags    | `type:contract`, `scope:portfolio`                                     |
| Used by | `portfolio-api`, `portfolio-web`                                       |

## Contents

| File                  | What it holds                                                                                                                                  |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `portfolio.ts`        | Section keys, languages, input, update and output schemas of the start page                                                                    |
| `images.ts`           | Image references `{ id, alt }` and resolved images, shared by content and SEO                                                                  |
| `seo.ts`              | SEO settings: input, response and `SeoDto`, `SeoInputDto`, `SeoResponseDto`                                                                    |
| `seo-limits.ts`       | Lengths of the SEO texts, the away title delay and the console greeting, the rules for command names and `normalizeConsoleText()`, without Zod |
| `media.ts`            | The media schema; `MediaDto` and response wrappers                                                                                             |
| `contact.ts`          | Send, update and message schemas; `SendMessageDto`, `ContactMessageDto`, …                                                                     |
| `legal.ts`            | Page keys, input, update and output schemas; `LegalPageDto`, `LegalPagesDto`, …                                                                |
| `analytics.ts`        | Page view and summary schemas; `RecordPageViewDto`, `AnalyticsSummaryDto`, …                                                                   |
| `analytics-limits.ts` | Formats of path, host and `ref`, the periods and devices, without Zod                                                                          |

The sections of the start page are built with a helper that types them as `z.ZodType`, so no DTO types can be derived for them. `portfolio-web` keeps its hand-written `portfolio.dto.ts` for those. Only projects with `scope:portfolio` may import this lib.
