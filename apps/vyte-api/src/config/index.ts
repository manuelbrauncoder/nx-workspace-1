import { extendConfig } from '@server/core/config';
import { z } from 'zod';

/** The shared settings of every API app plus those of this one. */
export const config = extendConfig({
  // merged into the shared `rateLimit` settings
  rateLimit: z.object({
    // answers through a guest link, per client IP; reading a link has no limit (server rendering)
    rsvpWindowMinutes: z.number().positive().default(15),
    rsvpMaxRequests: z.number().int().positive().default(60),
    // photo uploads through a guest's photo link or the photo stand, per client IP
    uploadWindowMinutes: z.number().positive().default(15),
    // a venue shares one IP over its Wi-Fi; parallel uploads are capped separately
    uploadMaxRequests: z.number().int().positive().default(200),
    // preview images of shared links, per client IP; fetched by messengers and their apps, not by
    // the server rendering, so this one read is limited. Generous: a 429 only loses a preview
    previewWindowMinutes: z.number().positive().default(15),
    previewMaxRequests: z.number().int().positive().default(300),
    // starting a demo account, per client IP; each start creates an account
    demoWindowMinutes: z.number().positive().default(60),
    demoMaxRequests: z.number().int().positive().default(5),
  }),
  // demo accounts for a presentation, see docs/vyte/spec.md section 4; off unless switched on
  demo: z
    .object({
      enabled: z.boolean(),
      // days until the account is deleted with everything it created
      days: z.number().positive(),
      // demo accounts that may exist at a time, a cap against mass sign-ups
      maxActive: z.number().int().positive(),
      // guests and photos of the one event of a demo, far below the limits of real events, so
      // anonymous demos cannot fill the disk or the processing of photos
      maxGuests: z.number().int().positive(),
      maxPhotos: z.number().int().positive(),
    })
    .default({ enabled: false, days: 3, maxActive: 50, maxGuests: 20, maxPhotos: 30 }),
  // guest photos, see docs/vyte/spec.md section 3; defaults so a config without them stays valid
  photos: z
    .object({
      maxPerGuest: z.number().int().positive(),
      maxPerDevice: z.number().int().positive(),
      // a ZIP without ZIP64 holds at most 65 535 files
      maxPerEvent: z.number().int().positive().max(65_535),
      // the share of the stand, so a stand link that went around cannot fill the event
      maxPerStand: z.number().int().positive(),
      uploadDaysAfterEnd: z.number().int().min(0),
      maxImageWidth: z.number().int().positive(),
    })
    .default({
      maxPerGuest: 6,
      maxPerDevice: 6,
      maxPerEvent: 1000,
      maxPerStand: 500,
      uploadDaysAfterEnd: 7,
      maxImageWidth: 2560,
    }),
});
