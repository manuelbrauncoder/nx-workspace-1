import { extendConfig } from '@server/core/config';
import { z } from 'zod';

function isTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** The shared settings of every API app plus those of the portfolio. */
export const config = extendConfig(
  {
    // where clients reach this API; the base of the image URLs in the portfolio content
    publicUrl: z.url().transform((url) => new URL(url).origin),
    // merged into the shared `rateLimit` settings
    rateLimit: z.object({
      contactWindowMinutes: z.number().positive(),
      contactMaxRequests: z.number().int().positive(),
      // added later, the defaults keep the file of a running deployment valid
      pageViewsWindowMinutes: z.number().positive().default(15),
      pageViewsMaxRequests: z.number().int().positive().default(300),
    }),
    // the own page view counter, see features/analytics; added later, hence the defaults
    analytics: z
      .object({
        // the day a view counts for, e.g. "Europe/Berlin"
        timeZone: z
          .string()
          .refine(isTimeZone, 'Must be an IANA time zone')
          .default('Europe/Berlin'),
        // a country database in the MaxMind format (DB-IP Lite or GeoLite2 Country); without it
        // the country stays unknown
        geoipDatabase: z.string().min(1).optional(),
        // new combinations per day; beyond it referrer and ref are no longer kept, so made-up
        // values cannot grow the table without limit
        maxRowsPerDay: z.number().int().positive().default(5000),
        // older days are deleted; at least a year, the longest period the overview shows
        retentionDays: z.number().int().min(366).default(400),
      })
      .prefault({}),
    // SMTP account that forwards contact messages; disabled, nothing is sent (see shared/mail.ts)
    mail: z.object({
      enabled: z.boolean(),
      host: z.string().min(1),
      port: z.number().int().positive(),
      secure: z.boolean(),
      user: z.string().min(1),
      // sender, e.g. "Portfolio <api@example.com>"
      from: z.string().min(1),
      to: z.email(),
    }),
    // merged into the shared `uploads` settings
    uploads: z.object({
      maxImagesPerNote: z.number().int().positive(),
    }),
  },
  {
    // required while mail.enabled is true; an empty value counts as unset
    SMTP_PASSWORD: z
      .string()
      .optional()
      .transform((value) => value || undefined),
  },
);

if (config.mail.enabled && !config.env.SMTP_PASSWORD) {
  console.error('Invalid configuration: SMTP_PASSWORD must be set while mail.enabled is true');
  process.exit(1);
}
