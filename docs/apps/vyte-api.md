# vyte-api

The backend of vyte, event planning with a guest list and a personal link per guest. It has the accounts of `server-auth` (sign-in, account links, the admin endpoints), the events with their images, the save the date and the guest photos, on the shared infrastructure of `server-core`. The guests and answers follow the [specification](../vyte/spec.md). Built like `express-api-base`, so this page only covers what differs.

| Item     | Value                                                                                          |
| -------- | ---------------------------------------------------------------------------------------------- |
| Folder   | [apps/vyte-api](../../apps/vyte-api)                                                           |
| Tags     | `type:api-app`, `scope:vyte`                                                                   |
| Locally  | <http://localhost:3300>, routes under `/api/v1`, API reference at <http://localhost:3300/docs> |
| Database | `vyte_api`, tests `vyte_api_test`                                                              |
| Libs     | `server-core`, `server-auth`, `vyte-contracts` (the event schemas)                             |
| Image    | `ghcr.io/<owner>/nx1-vyte-api`, tag `nx1-vyte-api-v*`, see [Deployment](../deployment.md)      |

## Running it

Once:

```bash
cp apps/vyte-api/.env.example apps/vyte-api/.env
```

Set `SESSION_SECRET` in that file (at least 32 characters, e.g. `openssl rand -hex 32`), then create the tables:

```bash
pnpm nx run vyte-api:db:migrate
```

Then, every time:

```bash
pnpm nx serve vyte-api
```

The targets are those of [express-api-base](express-api-base.md#running-it). The first start creates the admin from `admin` in [config/development.json](../../apps/vyte-api/config/development.json). The admin creates further accounts through account links. Every start also creates the legal pages that do not exist yet from [seed/legal](../../apps/vyte-api/seed/legal), see [Legal pages](#legal-pages).

## Endpoints

All under `/api/v1`, only `/health` and `/docs` are at the root.

| Path                                         | From          | Content                                                                                                              |
| -------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------- |
| `/auth/…`                                    | `server-auth` | Sign-in, sign-out, `/auth/me`; `POST /auth/sign-up` answers 403 while closed                                         |
| `/auth/account-invites/:token`               | `server-auth` | Account links: read the name, create the account and sign in (public)                                                |
| `/admin/…`                                   | `server-auth` | Users for admins: list, change role, delete, revoke sessions                                                         |
| `/admin/account-invites`                     | `server-auth` | Account links for admins: list open ones, create, revoke                                                             |
| `/demo`                                      | `vyte-api`    | Demo accounts: start one without sign-up (public), read the demo of the session, see [Demo accounts](#demo-accounts) |
| `/events/…`                                  | `vyte-api`    | Events and their images, see [Events](#events)                                                                       |
| `/events/:id/guests/…`                       | `vyte-api`    | The guest list for the hosts, see [Guests](#guests)                                                                  |
| `/events/:id/guest-groups…`                  | `vyte-api`    | Groups of guests with one shared link each, for the hosts, see [Guest groups](#guest-groups)                         |
| `/events/:id/members`, `/owner`, `/invites…` | `vyte-api`    | The team: members, hand-over and editor invites, see [Team](#team)                                                   |
| `/rsvp/:token…`                              | `vyte-api`    | The personal link of a guest: read and answer, public, see [Guest links](#guest-links)                               |
| `/group-invitations/:token…`                 | `vyte-api`    | The shared link of a guest group: read and answer, public, see [Guest groups](#guest-groups)                         |
| `/invites/:token…`                           | `vyte-api`    | The link of an editor invite: read, accept, or sign up through it, see [Team](#team)                                 |
| `/events/:id/save-the-date…`                 | `vyte-api`    | Save the date of an event, turned on, off and renewed by the hosts, see [Save the date](#save-the-date)              |
| `/save-the-date/:token…`                     | `vyte-api`    | The public save-the-date link: page, calendar file and cover, see [Save the date](#save-the-date)                    |
| `/photos/:token…`                            | `vyte-api`    | The photo link of a guest (place card): upload and see or delete own photos, see [Photos](#photos)                   |
| `/stand/:token…`                             | `vyte-api`    | The photo stand (shared QR code): device cookie, upload and own photos, see [Photos](#photos)                        |
| `/events/:id/photos…`, `/photo-stand…`       | `vyte-api`    | Host gallery with ZIP, and the photo stand turned on, off and renewed, see [Photos](#photos)                         |
| `/legal/…`                                   | `vyte-api`    | The legal pages: public HTML per language, read and saved by admins, see [Legal pages](#legal-pages)                 |
| `/health`                                    | `server-core` | `{ "status": "ok", "version": "…" }` with the version of `package.json`                                              |
| `/docs`                                      | `server-core` | OpenAPI document and Swagger UI, when `docs.enabled` is set                                                          |

## Events

Code in [src/features/events](../../apps/vyte-api/src/features/events): `events.table.ts` (tables `events`, `event_members`, `event_images`), `events.routes.ts`, `events.service.ts`, `events.images.ts` (multer), `events.time.ts` (past, local dates), `events.calendar.ts` (the `.ics` files, see [Calendar files](#calendar-files)), `events.user-deletion.ts`. The schemas are in [vyte-contracts](../libs/vyte-contracts.md).

| Method and path                        | Who           | Content                                                                       |
| -------------------------------------- | ------------- | ----------------------------------------------------------------------------- |
| `GET /events`                          | member        | `{ events }` with `role`, `counts`; upcoming first (soonest first), then past |
| `POST /events`                         | signed in     | 201, `{ event }`; the caller becomes owner                                    |
| `GET /events/{id}`                     | member        | `{ event }` with `role`, `counts`                                             |
| `PATCH /events/{id}`                   | owner, editor | `{ event }`, any subset of the fields                                         |
| `DELETE /events/{id}`                  | owner         | 204, also for a past event; the images and photos go with it                  |
| `POST /events/{id}/images`             | owner, editor | multipart field `images`, 201, `{ images }`, appended                         |
| `PUT /events/{id}/images/order`        | owner, editor | `{ ids }` lists every image once, `{ images }`; the first is the cover        |
| `GET /events/{id}/images/{imageId}`    | member        | the WebP file, `Cache-Control: private, immutable`                            |
| `DELETE /events/{id}/images/{imageId}` | owner, editor | `{ images }`; the rest move up                                                |

Rules in short:

- **404 or 403**: an event the user is not a member of is a 404, never a 403. An editor who deletes the event gets a 403.
- **Roles**: `event_members` holds the owner and the editors, every member route reads it. Creating an event inserts exactly one owner. Only the hand-over changes roles, see [Team](#team). The database does not enforce a single owner.
- **Past events** are computed, nothing is stored. An event is over at `endsAt`; an all-day event at the end of its last day; without an end at the end of the day it starts. All in the event's `timeZone`. Writes answer 409, the files stay readable, the owner can still delete. An editor can still leave, see [Team](#team). Turning a save-the-date link off still works, see [Save the date](#save-the-date).
- **Caching**: the JSON answers of the event routes (`GET`, `POST`, `PATCH`) send `Cache-Control: no-store`, because they carry the save-the-date link and the photo stand link (`photoStand`, `null` while it is off). The image files keep `private, immutable`.
- **Uploads**: membership and past are checked before multer reads the body, so a non-member or a past event never gets files parsed. Multer takes no text fields. Files above `uploads.maxFileSizeMb` answer 413.
- **Images**: up to 6 per event, `position` 0 is the cover. All-or-nothing: one invalid file or a passed limit stores nothing. More than 6 in total answers 409, and so does a request with 7 files. A request with 8 or more files is cut off by multer before the service runs and answers 400. Each file goes through `processImage()` and `saveImage()` of `server-core`, stored as WebP. Deleting an image renumbers the rest.
- **Description**: sanitized with `sanitizeRichText()` of `@server/core/rich-text` to `RICH_TEXT_TAGS`; a link keeps its `href` only if `isAllowedRichTextHref(…, 'text')` of `@contracts/rich-text` allows it (absolute `http`, `https` or `mailto`).
- **Counts**: every event answer carries `counts` (`invited`, `coming`, `comingChildren`, `declined`, `pending`, `atMost`), computed from the guest list in one query per list, see section 5 of the [specification](../vyte/spec.md#5-guest-list-overview). `coming` is the accepted guests plus their companions, `comingChildren` how many of those are children, `atMost` all guests plus all allowances
- **Deleting a user**: `events.user-deletion.ts` registers an `onUserDeleted()` hook. The hook runs in the transaction that deletes the user and gets it. It locks every event the user is a member of, then deletes the events the user owns, and removes their files (images and photos) after the commit. Memberships as editor go with the user. If the hook throws, the deletion is rolled back. See [Authentication](../backend/authentication.md#deleting-a-user). Expired demo accounts go the same way, see [Demo accounts](#demo-accounts).
- **One event for a demo account**: `createEvent()` locks the demo row and answers 409 for the second event (`DEMO_EVENTS_MAX` of [vyte-contracts](../libs/vyte-contracts.md#contents)). Deleting the event frees the place.

## Guests

Code in [src/features/guests](../../apps/vyte-api/src/features/guests): `guests.table.ts` (table `guests`, cascade with the event), `guests.routes.ts` (mounted at `/events/:id/guests`), `guests.service.ts`, `guests.openapi.ts`. The schemas are in [vyte-contracts](../libs/vyte-contracts.md#contents), the tokens come from `src/shared/token.ts`.

| Method and path                                  | Who           | Content                                                                                                            |
| ------------------------------------------------ | ------------- | ------------------------------------------------------------------------------------------------------------------ |
| `GET /events/{id}/guests`                        | member        | `{ guests }` with tokens, by name; also for a past event                                                           |
| `GET /events/{id}/guests/export`                 | member        | the guest list as a CSV file, `?lang=de` (default) or `en`; also for a past event, see the rules below             |
| `POST /events/{id}/guests`                       | owner, editor | 201, `{ guest }`                                                                                                   |
| `POST /events/{id}/guests/bulk`                  | owner, editor | `{ names, maxCompanions, groupId }`, 201, `{ guests }`                                                             |
| `PATCH /events/{id}/guests/{guestId}`            | owner, editor | name, note, `maxCompanions` or `groupId`, `{ guest }`                                                              |
| `PUT /events/{id}/guests/{guestId}/response`     | owner, editor | `{ response, companions, childCompanions }` recorded by a host, `{ guest }`                                        |
| `DELETE /events/{id}/guests/{guestId}`           | owner, editor | 204; the personal link stops working                                                                               |
| `POST /events/{id}/guests/{guestId}/token`       | owner, editor | new link, `{ guest }`; the old token answers 404 from now on                                                       |
| `POST /events/{id}/guests/{guestId}/photo-token` | owner, editor | new photo link, `{ guest }`; the old one answers 404, 409 once the upload window has closed. See [Photos](#photos) |

Rules in short:

- **Access**: every route runs the membership check of the events, so a non-member gets 404. Reads work on past events, every write answers 409 there.
- **Limits**: 500 guests per event, a request that would pass it answers 409. A pasted list takes up to 100 names (400 beyond), each name is one guest with the same allowance. Allowances run from 0 to 10 companions.
- **Answers**: a host answer of `accepted` sets `answeredBy: 'host'`, `declined` counts no companions. More companions than the allowance answers 400. `companions` is everyone the guest brings, `childCompanions` (default 0) how many of them are children; more children than companions answers 400.
- **Lowering the allowance**: if the guest has more companions than the new `maxCompanions`, the companions drop to it, `childCompanions` only as far as needed, and `companionsReduced` becomes `true`. The next answer, by the host or by the guest, clears the flag.
- **Edits never change the answer**: name, note, allowance and group are the only fields `PATCH` takes.
- **Group**: `groupId` when adding, pasting or changing guests puts them into a group of the event, `null` takes them out. An unknown group or one of another event answers 400. See [Guest groups](#guest-groups).
- **Locks**: a write locks the event row, so limits are counted against a stable list. Answers and allowance changes lock the guest row, so two answers at once end as one of them.
- **Tokens**: 32 random bytes, base64url, unique. A guest has two: `token` for the answer link and `photoToken` for the photo link, which only uploads photos and never shows or changes the answer. The link is never in a query string, see [Authentication](../backend/authentication.md#what-the-request-log-keeps).
- **Caching**: the whole router sends `Cache-Control: no-store`, the lists carry live tokens. The export carries no token, but names and notes, so it gets the same header.
- **CSV export**: `GET /events/{id}/guests/export` answers the guest list as a file, one row per guest sorted by name: name, allowance, answer, companions, adults and children among them, people, message, note, group, answered by and the time of the answer (`YYYY-MM-DD HH:mm` in the event's `timeZone`). Other values of `lang` answer 400. UTF-8 with BOM, `;` between cells, CRLF between rows, every cell quoted. Headings and answers are German, English with `lang=en`. The file name is `<title>-gaeste.csv` or `<title>-guests.csv`: the title reduced to letters and digits, at most 60 characters. Code in [guests.export.ts](../../apps/vyte-api/src/features/guests/guests.export.ts), `exportGuests()` in [guests.service.ts](../../apps/vyte-api/src/features/guests/guests.service.ts). The query schema is in [vyte-contracts](../libs/vyte-contracts.md#contents).
- **Formula guard**: a cell that starts with `=`, `+`, `-` or `@` (also after leading blanks, or with a tab or CR first) gets a `'` in front. So does such a character after a `,` or `;` inside a cell, for a spreadsheet that splits on `,`. Line breaks inside a cell become spaces, so every guest stays on one line.

## Guest links

Code in [src/features/rsvp](../../apps/vyte-api/src/features/rsvp): `rsvp.routes.ts` (mounted at `/rsvp`), `rsvp.service.ts`, `rsvp.invitation.ts` (what a personal link and a group link show of the event), `rsvp.openapi.ts`. The guest's page is the web app's, the API serves what it reads and writes. Public, no session.

| Method and path                      | Content                                                                                                                                                                                                                 |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /rsvp/{token}`                  | `{ invitation }`, see below                                                                                                                                                                                             |
| `PUT /rsvp/{token}`                  | `{ response, companions, childCompanions, message }` of the guest, `{ invitation }` with the new answer                                                                                                                 |
| `GET /rsvp/{token}/images/{imageId}` | an image of the event, the WebP file                                                                                                                                                                                    |
| `GET /rsvp/{token}/preview`          | the cover cut to 1200 × 630 as JPEG for `og:image` (`PREVIEW_IMAGE` in `@vyte/contracts/preview-image`, `previewImage()` in `@server/core/images`), `private, no-cache`; 404 without an image or once the event is past |
| `GET /rsvp/{token}/calendar`         | the `.ics` file of the event with place name and address, 404 once the event is past                                                                                                                                    |

Rules in short:

- **Two shapes of `invitation`**: `past: false` carries `open` (whether answers are open), `answersUntil` (until when), the event without guest list (host names only, never an email, no tokens) and the guest's own answer. `past: true` carries the title only, and the images stop too (404).
- **Open until**: the `rsvpDeadline`, or the start of the event without one. Not after that and not once the event is past, `PUT` answers 409 `Answers are closed`. Companions are checked against the allowance (400). A decline counts no companions. The message is stored trimmed, an empty one means none.
- **Same 404 for every bad link**: unknown, renewed, removed, malformed. The body is the same.
- **Rate limit**: `PUT` is limited, per client IP, with `rateLimit.rsvpWindowMinutes` and `rateLimit.rsvpMaxRequests` (429 when exceeded). The other `GET`s have no limit, because the web app renders the page on the server and every guest arrives from the same IP. `GET /rsvp/{token}/preview` (and the one of the save the date) is the exception: messengers fetch it from their own IPs, so it has its own generous limit, `rateLimit.previewWindowMinutes` (15) and `rateLimit.previewMaxRequests` (300). Its render is cached in memory per image (`previewImage()` in `@server/core/images`, at most 100 entries, dropped by `removeImages()`), parallel requests share one render A token of 32 random bytes cannot be guessed.
- **Caching**: the invitation answers, `PUT` and the calendar file send `Cache-Control: no-store`. Images send `private, no-cache`, so a renewed link or the end of the event takes effect at once.
- **Start of a group**: for a guest of a group with a start time, `startsAt` and `endsAt` of the event and the calendar file are the ones of the group. `answersUntil`, `open` and `past` still follow the event.
- **Calendar**: the same 404 as a bad link once the event is past. The file is described in [Calendar files](#calendar-files).

## Guest groups

Code in [src/features/guest-groups](../../apps/vyte-api/src/features/guest-groups): `guest-groups.table.ts` (table `guest_groups`, cascade with the event), `guest-groups.routes.ts` (host router at `/events/:id/guest-groups`, public router at `/group-invitations`), `guest-groups.service.ts`, `guest-groups.openapi.ts`. The schemas are in [vyte-contracts](../libs/vyte-contracts.md#contents).

| Method and path                                                            | Who           | Content                                                                                                      |
| -------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------ |
| `GET /events/{id}/guest-groups`                                            | member        | `{ groups }` with tokens, oldest first; also for a past event                                                |
| `POST /events/{id}/guest-groups`                                           | owner, editor | `{ name, maxCompanions, startTime, maxGuests }`, 201, `{ group }` with its link                              |
| `PATCH /events/{id}/guest-groups/{groupId}`                                | owner, editor | any of these fields, `{ group }`                                                                             |
| `DELETE /events/{id}/guest-groups/{groupId}`                               | owner, editor | 204; its guests stay, `groupId` becomes `null`                                                               |
| `POST /events/{id}/guest-groups/{groupId}/token`                           | owner, editor | new link, `{ group }`; the old one answers 404. Also turns a link on again                                   |
| `DELETE /events/{id}/guest-groups/{groupId}/token`                         | owner, editor | turns the link off, `{ group }`; also after the event                                                        |
| `GET /group-invitations/{token}`                                           | public        | `{ invitation }`: the event, `maxCompanions`, `open`, `full`, `answersUntil`; after the event the title only |
| `POST /group-invitations/{token}`                                          | public        | `{ name, response, companions, childCompanions, message }`, 201, `{ guest: { token } }`                      |
| `GET /group-invitations/{token}/calendar`, `/images/{imageId}`, `/preview` | public        | as under `/rsvp/{token}`                                                                                     |

Rules in short:

- **Every answer is a new guest** with `groupId`, the allowance of the group, a `token` and a `photoToken`, `answeredBy: 'guest'`. Names are not matched, so the link does not reveal who is on the list. Changing the answer goes through the personal link.
- **Limit of a group**: with `maxGuests` the link answers 409 once the group has that many guests, counting those the hosts added and those who declined, not the companions. Hosts can go beyond it. `full` in the invitation says that the group or the event takes no more guests, not which of them.
- **Limits**: 20 groups per event. Answers count against the 500 guests of an event and `demo.maxGuests`, 409 when full. The event row is locked first, then the link is read again, so a link renewed or turned off at the same moment no longer adds a guest.
- **Start time**: `HH:mm` on the first local day of the event, `atLocalTime()` in [events.time.ts](../../apps/vyte-api/src/features/events/events.time.ts) turns it into an instant on every read, so it follows a moved event and the change of the clocks. At or after the end of the event it answers 400; when a later change of the event moves the end before it, the guests see no end and the calendar file has no `DTEND`. All-day events ignore it.
- **Allowance**: a change counts for the next answers. The allowance of a guest is changed on the guest.
- **Same 404 for every bad link**: unknown, malformed, renewed, turned off, of a deleted group.
- **Rate limit**: `POST` has its own limiter with the settings of the answers (`rateLimit.rsvpWindowMinutes`, `rateLimit.rsvpMaxRequests`), `/preview` one with `rateLimit.previewWindowMinutes` and `rateLimit.previewMaxRequests`. The other reads have none, as for guest links.

## Team

Code in [src/features/team](../../apps/vyte-api/src/features/team): `team.table.ts` (table `editor_invites`), `team.routes.ts` (mounted at `/events/:id`, `requireAuth` per route), `team.service.ts`, `team.openapi.ts`. Code in [src/features/invites](../../apps/vyte-api/src/features/invites): `invites.routes.ts` (mounted at `/invites`), `invites.service.ts`, `invites.openapi.ts`. The schemas are in [vyte-contracts](../libs/vyte-contracts.md#contents). The link routes read their token through `tokenParams()` in [src/shared/token-params.ts](../../apps/vyte-api/src/shared/token-params.ts), the guest links do the same.

| Method and path                          | Who                        | Content                                                                                                   |
| ---------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------- |
| `GET /events/{id}/members`               | member                     | `{ members }`: owner first, then the editors by join time                                                 |
| `DELETE /events/{id}/members/{userId}`   | owner; editor for themself | 204; removes an editor or leaves, the owner cannot be removed (409)                                       |
| `PUT /events/{id}/owner`                 | owner                      | `{ userId }` of an editor, swaps the roles, `{ members }`                                                 |
| `GET /events/{id}/invites`               | owner                      | `{ invites }`: open invites with their tokens, `no-store`                                                 |
| `POST /events/{id}/invites`              | owner                      | 201, `{ invite }` with token and expiry, `no-store`                                                       |
| `DELETE /events/{id}/invites/{inviteId}` | owner                      | 204, only an unused invite                                                                                |
| `GET /invites/{token}`                   | anyone                     | `{ invite }`: event title, start, `allDay`, `timeZone`, the owner's name if set, `no-store`               |
| `POST /invites/{token}/accept`           | signed in                  | `{ event }`, the caller is an editor now, `no-store`                                                      |
| `POST /invites/{token}/sign-up`          | anyone                     | 201, `{ event }`; `{ email, password, name? }` creates the account, signs in, makes an editor, `no-store` |

Rules in short:

- **Members**: every member sees the list, a non-member gets 404. Each row carries `userId`, `name`, `email`, `role` and `joinedAt`.
- **Removing**: the owner removes an editor (an editor removing someone else gets 403, a past event 409). An editor leaves, also after the event. Nobody removes the owner: the owner hands the event over first, or deletes it.
- **Hand-over**: owner only, upcoming events only (409 on a past one), 409 when handing over to oneself, 404 when the target is no member. The target's row is locked. The old owner becomes an editor first, so the single-owner index holds at every step. Anything but one row changed on each side rolls the hand-over back.
- **Invites**: owner only. A link works once and for 7 days. An event has at most 10 open invites (409 beyond); used, expired and revoked ones do not count. Creating one for a past event answers 409. Revoking takes an unused invite; a used one stays as the record of who joined through it.
- **Accepting**: the first use makes the caller an editor, up to 10 editors (409 beyond, the link stays open). A member who opens the link gets the event and the link stays open. The editor who used the link gets the event again while they are a member; after they left, the link answers 404.
- **Demo accounts**: a demo account cannot create an invite (403, after the owner and upcoming checks) and cannot accept one (403, checked before the link is read), so no event goes to an account that is deleted after `demo.days`. Its link stays open for the person it was meant for.
- **Sign-up through a link**: works while sign-up is closed, the link is the permission. The link is checked before the password is hashed, and checked again inside the transaction. A taken email answers 409 and leaves the link open. The name is optional.
- **Same 404 for every dead link**: unknown, malformed, used, expired, revoked, or one to a past event. The body is the same on all three routes.
- **Rate limit**: accepting and signing up count against the sign-up limit of `server-auth`. Reading the link has none.
- **Locks**: the event row first, then the invite row. Two people with one link make exactly one editor.
- **Caching**: the routes that return tokens send `Cache-Control: no-store`. That includes accepting and signing up through an invite, because they answer with the event and its save-the-date link.

## Save the date

Code in [src/features/save-the-date](../../apps/vyte-api/src/features/save-the-date): `save-the-date.routes.ts` (host router at `/events/:id/save-the-date`, public router at `/save-the-date`), `save-the-date.service.ts`, `save-the-date.openapi.ts`. The table `events` has the columns `save_the_date_token` (unique, `null` while it is off) and `save_the_date_note`. The schemas are in [vyte-contracts](../libs/vyte-contracts.md#contents).

| Method and path                         | Who           | Content                                                                                                                       |
| --------------------------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `PUT /events/{id}/save-the-date`        | owner, editor | `{ note }` (optional, empty means none); turns it on, creates the link once, or changes the note, `{ event }`                 |
| `DELETE /events/{id}/save-the-date`     | owner, editor | turns it off and removes the note, `{ event }`; also after the event                                                          |
| `POST /events/{id}/save-the-date/token` | owner, editor | new link, `{ event }`; the old one answers 404 from now on                                                                    |
| `GET /save-the-date/{token}`            | public        | `{ saveTheDate }`: title, date, `allDay`, `timeZone`, place name, note, cover size; after the event only `past` and the title |
| `GET /save-the-date/{token}/calendar`   | public        | the `.ics` file with the place name only, 404 once the event is past                                                          |
| `GET /save-the-date/{token}/cover`      | public        | the image at position 0, `private, no-cache`; 404 without an image or once the event is past                                  |
| `GET /save-the-date/{token}/preview`    | public        | the cover cut to 1200 × 630 as JPEG for `og:image`, `private, no-cache`; 404 without an image or once the event is past       |

Rules in short:

- **Host routes**: `requireAuth` and `Cache-Control: no-store`. A non-member gets 404, as everywhere in the events.
- **Turning on and renewing** need an upcoming event (409 on a past one). Renewing while it is off answers 404. A change of the note needs an upcoming event too.
- **Turning off** works after the event, so a link that went somewhere unwanted can still be stopped. It removes the note as well.
- **Public link**: one token per event, no session. An unknown, renewed, turned-off or malformed link answers the same 404 with the same body. Once the event is past, the page shows only the title, and the calendar file and the cover answer 404.
- **Privacy**: the link shows the place name, never the address or the names of hosts and guests.
- **Rate limit**: none on the reads, because the web app renders the page on the server and every visitor would share its IP. The save-the-date routes have no public writes.
- **Caching**: the host routes and the page send `no-store`. The cover is `private, no-cache`, so turning the link off or renewing it takes effect at once.

## Photos

Code in [src/features/photos](../../apps/vyte-api/src/features/photos): `photos.table.ts` (table `event_photos`, cascade with the event, `guest_id` set null with the guest), `photos.routes.ts` (the photo link at `/photos`, the stand at `/stand`, the host gallery at `/events/:id/photos`, the stand settings at `/events/:id/photo-stand`), `photos.service.ts`, `photos.openapi.ts`. The ZIP writer is [src/shared/zip.ts](../../apps/vyte-api/src/shared/zip.ts), the device cookie helper [src/shared/cookies.ts](../../apps/vyte-api/src/shared/cookies.ts). The schemas are in [vyte-contracts](../libs/vyte-contracts.md#contents). The limits are config, see [section 3](../vyte/spec.md#3-domain-model).

| Method and path                        | Who                | Content                                                                                                |
| -------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------ |
| `GET /photos/{token}`                  | public             | `{ upload }`: event title, guest name, own photos, `limit`, `left`, `open`, `opensAt`, `closesAt`      |
| `POST /photos/{token}`                 | public             | multipart with one file in `photo`, 201, `{ upload }`                                                  |
| `GET /photos/{token}/{photoId}`        | public             | an own photo, the WebP file                                                                            |
| `DELETE /photos/{token}/{photoId}`     | public             | 200, `{ upload }` without the photo; also outside the window                                           |
| `GET /stand/{token}`                   | public             | `{ upload }` with the photos of this device, `guestName` is `null`                                     |
| `POST /stand/{token}/device`           | public             | 204; sets the device cookie `vyte_stand_device` if the device has none                                 |
| `POST /stand/{token}`                  | public             | multipart with one file in `photo` and an optional `name`, 201, `{ upload }`; 409 without the cookie   |
| `GET /stand/{token}/{photoId}`         | public, own device | an own photo of this device                                                                            |
| `DELETE /stand/{token}/{photoId}`      | public, own device | 200, `{ upload }`; also outside the window                                                             |
| `GET /events/{id}/photos`              | member             | `{ photos }` newest first, with `uploaderName` and `hidden`; also after the event                      |
| `GET /events/{id}/photos/archive`      | member             | ZIP of the visible photos, `photos.zip`, entries `<uploader>-<n>.webp`                                 |
| `GET /events/{id}/photos/{photoId}`    | member             | the WebP file, hidden ones too                                                                         |
| `PATCH /events/{id}/photos/{photoId}`  | owner, editor      | `{ hidden }`, 200 with `{ photo }`                                                                     |
| `DELETE /events/{id}/photos/{photoId}` | owner, editor      | 204                                                                                                    |
| `PUT /events/{id}/photo-stand`         | owner, editor      | turns it on and creates its link once, `{ event }`; 409 once the event is past                         |
| `DELETE /events/{id}/photo-stand`      | owner, editor      | turns it off, `{ event }`; also after the event, the photos stay                                       |
| `POST /events/{id}/photo-stand/token`  | owner, editor      | new link, `{ event }`; the old one answers 404; 404 while it is off, 409 once the upload window closed |

Rules in short:

- **Window**: uploads are open from `startsAt` until `photos.uploadDaysAfterEnd` days after the end, computed like past events in `uploadWindow()`. Outside it an upload answers 409. Renewing a link works until the window closes, so a link that went around can be stopped after the event.
- **Limits**: `photos.maxPerGuest` per guest through the photo link, `photos.maxPerDevice` per device at the stand, `photos.maxPerStand` photos through the stand in all, `photos.maxPerEvent` in all. Each one beyond answers 409. The guest's count and the device's count are the ones an upload sees in `left`.
- **Checks twice**: link, window and limits are checked before multer reads the body (`assertCanUpload()`), so a refused upload costs no file. They are checked again after the image is stored, under the lock of the event row, and the link is resolved again there. Parallel uploads cannot pass a limit; the file of a refused upload is removed.
- **Parallel uploads**: at most 8 uploads are read at once in the process. More answer 503 before their body is read. Image processing runs two at a time.
- **Images**: one file per request in `photo`. Accepted are the formats `processImage()` allows (JPEG, PNG, WebP, GIF and AVIF; SVG is refused), stored as WebP, metadata dropped. Both sides are bounded to `photos.maxImageWidth`, the aspect ratio is kept. The guest upload takes no text field, the stand takes only `name`.
- **Device**: `POST /stand/{token}/device` gives the device its id, once, so parallel first uploads of one phone share it. The cookie holds 32 random bytes, base64url. It is http-only, `SameSite=Lax`, path `/api/v1/stand`, 30 days, and `Secure` where the session cookie is. An upload without it answers 409, and a device sees and deletes only the photos with its own id. Without the cookie the page shows no photos.
- **Names**: the stand's `name` is trimmed, at most 60 characters, and has no control, format or private-use characters; empty means none. A guest's photo takes the guest's name at upload time. Removing a guest keeps the photo, with `guestId` set to `null`.
- **Rate limit**: uploads, the device call and the deletes through the public links count per client IP against `rateLimit.uploadWindowMinutes` and `rateLimit.uploadMaxRequests` (429). Reads have no limit, because the web app renders on the server.
- **One answer for every dead link**: unknown, renewed, turned off or malformed links answer the same 404 with the same body on every route.
- **Archive**: the ZIP is written as it is read, without compression, since WebP is compressed already. Entries are named `<uploader>-<n>.webp` (letters and digits of the name, counted without case). Hidden photos are left out, a file that has vanished is skipped. The sizes are summed before the first byte: more than 4 GiB answers 409, as ZIP without ZIP64 cannot hold it. Once the download has started, an error cuts the connection and is logged. No package is used, `src/shared/zip.ts` writes the archive itself.
- **Hiding**: `PATCH` changes only what the ZIP takes. A hidden photo stays in the host list and its file stays served.
- **Deleting**: a photo's file goes with the photo, the photos go with their event, and with an owner's events when the owner is deleted (see [Events](#events)).
- **Caching**: photo files send `private, no-cache`, so a deleted photo or a renewed link takes effect at once. The JSON answers, the ZIP and the device call send `Cache-Control: no-store`.

## Legal pages

Code in [src/features/legal](../../apps/vyte-api/src/features/legal): `legal.table.ts` (table `legal_pages`, one row per page with `html` as `{ de, en }`), `legal.routes.ts` (mounted at `/legal`), `legal.service.ts`, `legal.seed.ts`, `legal.openapi.ts`. The schemas are in [vyte-contracts](../libs/vyte-contracts.md#contents). The start content is in [seed/legal](../../apps/vyte-api/seed/legal): `<page>.<de|en>.html` for each of the four pages.

| Method and path       | Who    | Content                                                                                                                                                                |
| --------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /legal/{page}`   | public | the HTML fragment of `imprint`, `privacy`, `accessibility` or `cookies`, in `?lang=de` (default) or `en`; `Content-Language` is set; 404 while the page does not exist |
| `GET /legal`          | admin  | `{ imprint, privacy, accessibility, cookies }`, each `{ de, en, updatedAt }` or `null` while not created                                                               |
| `PATCH /legal/{page}` | admin  | `{ de?, en? }`, answers `{ [page] }`; with both languages the page is created or replaced, with one only that language changes                                         |

Rules in short:

- **Pages**: the four keys of `legalPageKeys` in [vyte-contracts](../libs/vyte-contracts.md#contents) and no others. The HTML is sanitized with `sanitizeRichText(html, 'page')` on every write, so internal paths and `tel:` links stay, as in the web app's `profile="page"`. A language is at most 100 000 characters.
- **Seed at start**: `seedLegalOnStart('seed')` in [src/index.ts](../../apps/vyte-api/src/index.ts) runs after `seedAdmin()` on every start. It creates only the pages that do not exist yet (`onConflictDoNothing`), so a page an admin has saved is never overwritten. A broken seed file is logged and the start goes on; the missing page answers 404 until an admin creates it. The Dockerfile copies `seed/` into the image. Unlike [portfolio-api](portfolio-api.md) there is no `db:seed` target, the seed runs with the app.
- **Creating**: a page that does not exist yet is created by a `PATCH` with both languages. With one language only, the page has to exist (404 otherwise).
- **Access**: the public reads need no session and have no rate limit, because the web app renders the pages on the server. `GET /legal` and `PATCH` use `requireAdmin`, which reads the role from the database on every request.

## Demo accounts

Code in [src/features/demo](../../apps/vyte-api/src/features/demo): `demo.table.ts` (table `demo_accounts`: `user_id`, `expires_at`, `created_at`, cascade with the user), `demo.routes.ts` (mounted at `/demo`), `demo.service.ts`, `demo.cleanup.ts` (the timer), `demo.openapi.ts`. The schemas are in [vyte-contracts](../libs/vyte-contracts.md#contents) (`demo.ts`). The demo is the way for a presentation to try vyte without sign-up, see [section 4](../vyte/spec.md#demo-account) of the specification.

| Method and path | Who     | Content                                                                                                                                                                         |
| --------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /demo`    | public  | 201, `{ user, demo }`: creates the account and sets the session cookie; 403 while `demo.enabled` is off, 409 while `demo.maxActive` demo accounts exist or someone is signed in |
| `GET /demo`     | session | `{ demo }`: `{ expiresAt }` for a demo account, `null` for a regular one                                                                                                        |
| `DELETE /demo`  | session | 204: signs the demo out and deletes it with everything it created, clears the cookie; 403 for a regular account                                                                 |

Rules in short:

- **Account**: email `demo-<uuid>@demo.invalid` (the `.invalid` domain is reserved), name "Demo", a random password nobody knows. Sign-in with a password never works, the session of the start is the only way in. Every start creates a new account. A start while someone is signed in answers 409, so it never replaces the session of a host.
- **Closed**: `demo.enabled` is read per request and answers 403 before the rate limit counts, so a closed demo costs no quota.
- **Limit**: `demo.maxActive` counts every row of `demo_accounts`, also one whose time is up but that the cleanup has not taken yet. A cheap count before the slow password hash refuses a full demo early; the check that decides and the insert run under one advisory lock, so two parallel starts cannot both take the last place.
- **Lifetime**: `expires_at` is `demo.days` after the start. `scheduleDemoCleanup()` in [src/index.ts](../../apps/vyte-api/src/index.ts) deletes the expired accounts once at start and then every hour, through `deleteUserAccount()` of [server-auth](../libs/server-auth.md#in-an-app): sessions, events with guests, members, invites, photos and files, like an admin deletes an account. The timer is started outside `createApp()`, so the tests run without it. A failing run is logged and tried again on the next hour. Signing out in the web app calls `DELETE /demo`, which deletes the account the same way right away and frees its place.
- **Rate limit**: starts are limited per client IP with `rateLimit.demoWindowMinutes` and `rateLimit.demoMaxRequests` (429 when exceeded).
- **Other limits**: one event (`DEMO_EVENTS_MAX`), no editor invites and no accepting of invites, see [Events](#events) and [Team](#team). The event of a demo (`isDemoEvent()`: its owner has a row in `demo_accounts`) has at most `demo.maxGuests` guests (default 20) and `demo.maxPhotos` photos (default 30, stand and photo links together), both 409, checked under the lock of the event. Its description loses every link on create and update (`sanitizeRichText(html, 'text', { links: false })`), so anonymous demos cannot put phishing links on public pages under the domain of vyte. Everything else works as for a host: guest links, answers, save the date, photos.

## Calendar files

Code in [src/features/events/events.calendar.ts](../../apps/vyte-api/src/features/events/events.calendar.ts): `calendarFile()` builds the file, `fullLocation()` joins place name and address. The guest link ([Guest links](#guest-links)), the group link ([Guest groups](#guest-groups)) and the save the date ([Save the date](#save-the-date)) use it. The file is served as `event.ics` with `text/calendar; charset=utf-8` and `no-store`.

- **Format**: RFC 5545 with CRLF line ends. Lines longer than 75 octets are folded. Backslash, comma, semicolon and line breaks in text are escaped, control characters are dropped.
- **Identity**: `UID` is `<eventId>@vyte`, `DTSTAMP` is the time of the download.
- **Timed events**: `DTSTART` and `DTEND` in UTC. Without an end, `DTEND` is left out.
- **All-day events**: `DTSTART` and `DTEND` as dates (`VALUE=DATE`) in the event's time zone. The end is exclusive, the day after the last day.
- **Location**: the guest link puts place name and address into `LOCATION`, the save the date only the place name.

## Differences to express-api-base

- **Route prefix**: `createServer({ prefix: '/api/v1' })`, the OpenAPI document adds the same prefix
- **Sign-up closed**: `auth.signUpEnabled` is `false` in development and production. The shared sign-up route stays and answers 403. Accounts come from account links of an admin, see [server-auth](../libs/server-auth.md#in-an-app), or from a demo start, see [Demo accounts](#demo-accounts). Both account link routers are mounted here. Links work once and for 7 days, see [Authentication](../backend/authentication.md#account-links)
- **Cookie**: `sid` in development, `__Host-sid` in production (`session.cookieName`). The `__Host-` prefix requires `Secure`, which production sets
- **Docs off in production**: `docs.enabled` is `false` in [production.example.json](../../apps/vyte-api/config/production.example.json), so `/docs` is not mounted there
- **Port**: 3300 locally, 3000 in the container, so all products run side by side
- **Uploads**: the events and the guest photos store their files in the `uploads` folder of the base config, the Dockerfile and the stack provide it
- **Legal pages**: not built into the web app as in `angular-base`. The texts are rows of `legal_pages`, edited by admins, the seed in [seed/legal](../../apps/vyte-api/seed/legal) only supplies the start content, see [Legal pages](#legal-pages)
- **Cookie**: the photo stand sets its own cookie `vyte_stand_device`, see [Photos](#photos). It is not the session
- **Config**: own keys in [src/config/index.ts](../../apps/vyte-api/src/config/index.ts), merged into the shared `rateLimit`: `rateLimit.rsvpWindowMinutes` (default 15) and `rateLimit.rsvpMaxRequests` (default 60); the development and production files set these values, `test.json` uses 1000 for the tests. `rateLimit.uploadWindowMinutes` (default 15) and `rateLimit.uploadMaxRequests` (default 200) have defaults too, as have `rateLimit.previewWindowMinutes` (15) and `rateLimit.previewMaxRequests` (300; `test.json` 10000). Every key of this app's own config has a default, so an older config stays valid. The `photos.*` keys (limits of the guest photos) have defaults too, the values are in [section 3](../vyte/spec.md#3-domain-model) of the spec and in [Photos](#photos). The `demo.*` keys (`enabled` default `false`, `days` 3, `maxActive` 50) and `rateLimit.demoWindowMinutes` (60) and `rateLimit.demoMaxRequests` (5; `development.json` 20, `test.json` 1000) work the same way. `demo.enabled` is `true` in development and test, `false` in [production.example.json](../../apps/vyte-api/config/production.example.json). The web app must set `allowDemo` to match, see [vyte-web](vyte-web.md)
