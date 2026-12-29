# Analytics

The portfolio counts its own page views, without cookies, without an outside service and without anything that points to a visitor. The admin reads the totals on `/admin/analytics`. A deployment can report to a self-hosted [Plausible](#plausible) as well. Both run side by side and know nothing of each other; everything up to that section is about the own counter.

```text
browser                         portfolio-api                      Postgres
PageViewTracker ── POST /analytics/page-views ──▶ recordPageView ──▶ page_view_counts (+1)
AnalyticsOverview ◀── GET /analytics/summary ─── summarize ◀──────── totals per day
```

## What is counted

| Value      | Where it comes from                                                 | Shown as                                 |
| ---------- | ------------------------------------------------------------------- | ---------------------------------------- |
| Page views | every page change to a page with `countPageViews()`                 | total, per day (per month for 12 months) |
| Visits     | the first counted page since the site was loaded (`entry`)          | total, per day                           |
| Pages      | the path without query and fragment, one of `PAGE_VIEW_PATHS`       | top 10 by views                          |
| Referrer   | host of `document.referrer` of the entry, reduced to a known source | top 10 by visits, none is "direct"       |
| Source     | `?ref=` of the entry, else `?utm_source=`, a slug of up to 40 chars | top 20 by visits                         |
| Country    | IP address of the request, looked up in a local GeoIP file          | top 10 by visits, unknown without a file |
| Device     | user agent, only `mobile` or `desktop`                              | share of visits                          |
| Language   | the active language of the site                                     | share of visits                          |

A reload counts as a new visit: nothing is stored on the device, so the site cannot tell. Visits are therefore an upper bound of the people.

## What is not counted

- **A signed-in admin**: the API checks the session (`isAdmin()`) and answers `204` without counting
- **A device that is left out**: "Do not count this device" on `/admin/analytics` sets `analytics.ignoreDevice` in `localStorage`, for the own phone without signing in. The tracker then sends nothing
- **Bots**: the tracker only runs in the browser after the app started, which most crawlers never do. The API drops user agents with `bot`, `crawl`, `spider`, `headless` and the like, and requests without one
- **Private pages**: counting is opt-in per route with `countPageViews()` in [app.routes.ts](../../apps/portfolio-web/src/app/app.routes.ts), today the start page and the legal pages. Admin, sign-in and the 404 page are not counted
- **Unknown paths**: the API only accepts the paths in `PAGE_VIEW_PATHS` (`analytics-limits.ts` of the contracts). A new public page goes into `countPageViews()` and into that list; the tracker logs a warning for a counted page that is missing there

## What is stored

`page_view_counts` holds totals, never single requests: one row per day and combination of path, entry, referrer source, ref, country, device and language, with a counter. There is no IP address, no hash, no time of day. The IP address is only used for the country lookup in the local file and is dropped afterwards. The day is the day in `analytics.timeZone`.

The endpoint is public, so the table is protected against made-up values:

- **Fixed paths**: only `PAGE_VIEW_PATHS`, anything else is a 400
- **Limit per day**: once a day has `analytics.maxRowsPerDay` combinations (default 5000), a new combination keeps neither referrer nor ref. A source counted earlier that day keeps counting, a flood of new ones adds to the rows without a source. Path, device, language and country have few values, so the table stays bounded
- **Retention**: days older than `analytics.retentionDays` (default 400, the overview reads at most 365) are deleted, once a day on the first view
- **Rate limit**: `rateLimit.pageViewsMaxRequests` per IP and window. Behind a CDN every visitor would share its IP; `trustProxy` must be the exact number of proxies in front of the API, never `true`

**Request log**: the API leaves `POST /analytics/page-views` out of its request log (`createServer({ unloggedPaths })`), otherwise the container log would hold the IP address and user agent of every page view. Errors are still logged, without the request.

## Links with a source

Add `?ref=<source>` to a link you share, e.g. `https://example.com/?ref=application` in a job application or `?ref=cv` in the CV. `utm_source` works as well, for links that already carry it. `ref` is the better choice in documents read by people: it is short and some blocker lists strip `utm_*` from URLs.

The tracker reads the source of the entry and removes `ref` and every `utm_*` parameter from the address (`replaceUrl`), so a link copied from the address bar does not carry them on. A source that is not a slug (`a-z`, `0-9`, `-`) is dropped.

Prefer sources that stand for many readers (`application`, `cv`, `linkedin`). A source per company makes the visits of one recruiter identifiable: that is personal data, needs a mention in the privacy policy and a deletion after the application process.

The referrer would do the same if it kept the host: a link opened from a company tool or a company webmail (`jira.firma-x.de`) names the company. The site sends the host, but the API only stores the source it stands for (`REFERRER_SOURCES` in the contracts, the domains in [analytics.referrers.ts](../../apps/portfolio-api/src/features/analytics/analytics.referrers.ts)): search engines, AI assistants, LinkedIn, XING, GitHub, social networks, messengers, `email` for known webmail, and `other` for every other site. A new source goes into both files and gets a label in the texts of `/admin/analytics`.

## Countries

The country needs a database file in the MaxMind format, e.g. "IP to Country Lite" by DB-IP (free, CC BY 4.0, monthly updates) or GeoLite2 Country by MaxMind (free account). Set its path in `analytics.geoipDatabase` and mount the file read-only into the container, e.g. at `/app/geoip/country.mmdb`. Without the key, or when the file cannot be read (logged once as a warning), every country is unknown and counting goes on. The file is read when the first view arrives; a new file needs a restart.

## Plausible

Off by default. A deployment turns it on in the mounted `app-config.json` of `portfolio-web`:

```json
"plausible": { "domain": "example.com", "endpoint": "https://plausible.example.com/api/event" }
```

`domain` is the name of the site in Plausible. Both keys are required, otherwise the app does not start: the library would send to plausible.io without an endpoint. Without `plausible` the library is not even loaded.

| Event                  | When                                                                      |
| ---------------------- | ------------------------------------------------------------------------- |
| `pageview`             | every page change to a page with `countPageViews()`                       |
| `engagement`           | sent by the library for a counted page: time on the page and scroll depth |
| `Outbound Link: Click` | a click on a link to another site, with its URL                           |
| `Contact message`      | the contact form was sent. Nothing of the message                         |

- **Goals**: add `Outbound Link: Click` and `Contact message` as custom event goals in the settings of the site, Plausible shows them only then
- **Left out**: private pages, a signed-in admin and a device with "Do not count this device", as for the own counter. Also `localhost` and automated browsers, so neither development nor the E2E tests send anything
- **What is sent**: the URL without fragment and with no query parameter but `ref`, `source` and `utm_*`, and the referrer without its path. The tracker reads the URL of the navigation, because `PageViewTracker` removes the source from the address bar
- **Proxy**: the reverse proxy in front of Plausible must pass on the IP address of the visitor (`X-Forwarded-For`). Otherwise all visitors look like one and the countries are wrong
- **Differences in the numbers**: Plausible recognizes a visitor for a day, the own counter counts each reload as a visit. Blockers may stop requests to Plausible

Another app turns it on with `providePlausible()` ([provide-plausible.ts](../../packages/shared/core/src/analytics/provide-plausible.ts)) in its `app.config.ts`, `countPageViews()` on its public routes and the key in its config. Never put it on a route with a token in the path.

## Privacy policy

This text covers the own counter, [Plausible](#privacy-policy-for-plausible) needs its own.

The counter sets no cookie and stores nothing on the visitor's device. The only thing it reads is the opt-out flag in `localStorage` that the owner sets on his own devices; for everyone else it is empty. It therefore needs no consent banner. It still processes the IP address briefly and belongs in the privacy policy, e.g.:

> For a statistic of the page views, this site counts on its own server which page was opened, the kind of site a visitor came from (e.g. a search engine or LinkedIn, other sites only as "other"), the language, whether a mobile device was used and the country derived from the IP address. The IP address is not stored and not written to the server logs for this purpose, the values are only kept as daily totals for at most 400 days. No cookies are used. Links may carry a parameter such as `?ref=application` that names where the link was published. Legal basis is Art. 6 (1) (f) GDPR, our interest in knowing how the site is used.

The text is a suggestion, not legal advice. Edit the privacy policy in `/admin/legal/privacy`.

### Privacy policy for Plausible

Plausible sets no cookies and stores nothing on the device, but it keeps more than the own counter: single events instead of daily totals, a visitor id (a hash of IP address, user agent and domain with a salt that changes daily) and the host of the referrer, also of a company tool. Add this before `plausible` is set in production, e.g.:

> This site also uses Plausible Analytics, which we run on our own server. It records the pages opened, the time spent and scroll depth, clicks on external links, whether the contact form was sent (not its content), the site a visitor came from, browser, operating system, device type and the location derived from the IP address. To count visitors, a pseudonymous value is formed from the IP address and the browser identification with a key that changes daily. The IP address itself is not stored. No cookies are used and nothing is passed to third parties. Legal basis is Art. 6 (1) (f) GDPR, our interest in knowing how the site is used.

Check it against the own instance: its hosting, the logs of the proxy in front of it and how long the data is kept.

## Code

| Part                                                                                                  | What it does                                                           |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [packages/portfolio/contracts/src/analytics.ts](../../packages/portfolio/contracts/src/analytics.ts)  | Request and response schemas, the formats in `analytics-limits.ts`     |
| [apps/portfolio-api/src/features/analytics/](../../apps/portfolio-api/src/features/analytics)         | Table, service (counting, bots, device, summary), GeoIP lookup, routes |
| [apps/portfolio-web/src/api/analytics/](../../apps/portfolio-web/src/api/analytics)                   | API classes and mappers                                                |
| [apps/portfolio-web/src/app/features/analytics/](../../apps/portfolio-web/src/app/features/analytics) | `PageViewTracker`, `DeviceOptOut`, the page `/admin/analytics`         |
| [packages/shared/core/src/analytics/](../../packages/shared/core/src/analytics)                       | `PlausibleTracker`, `providePlausible()`, `countPageViews()`           |

`PageViewTracker` is app-wide (`@Service()`) and talks to `AnalyticsApi` directly: the tracker reports views of every page. `provideAnalytics()` in `app.config.ts` starts it and `PlausibleTracker` in the browser. The public API of the feature exports only `provideAnalytics()`, the page is loaded through `analytics.routes.ts` below `/admin`.
