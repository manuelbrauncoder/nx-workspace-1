# Admin area

Everything under `/admin` is for admins only. One `adminGuard` on the parent route in [app.routes.ts](../../../apps/portfolio-web/src/app/app.routes.ts) protects it: signed out it leads to the sign-in page, a user without admin rights lands on the start page. Admins open it through "Administration" in the settings menu of the header (the gear, together with language and theme, actions from `injectAccountActions()` of the auth public API), below `md` in the drawer, where `AccountMenu` with `layout="list"` shows the user and its actions without a popup.

```text
/admin              AdminHub         feature admin
/admin/users        UserList         feature admin
/admin/messages     MessageList      feature admin
/admin/portfolio/…  editor           feature portfolio-editor, see Portfolio
/admin/legal/…      editor           feature legal-editor, see below
/admin/seo          SeoEditor        feature site-seo, see SEO
/admin/media        MediaLibrary     feature media, see Media library
/admin/analytics    AnalyticsOverview feature analytics, see Analytics
```

The features hang below the same parent, none imports another, except that the editors of the start page and of the SEO settings use `@features/media/public-api` for the image field. The hub links to the editors by their paths only. Its cards open the SEO editor and the media library.

## The feature `admin`

[src/app/features/admin/](../../../apps/portfolio-web/src/app/features/admin)

- `AdminStore` handles the accounts through [src/api/users](../../../apps/portfolio-web/src/api/users) (`GET`, `PATCH`, `DELETE /admin/users…`). The store loads them as soon as the area opens, so the hub can show the counts
- `InboxStore` handles the messages through the admin part of [src/api/contact](../../../apps/portfolio-web/src/api/contact) (`/contact/messages`). It is app-wide (`@Service()`), because the bell in the header and the pages of the area show the same list. Only an admin loads it, signing out drops it
- Users and messages each have a mutation of their own, so a failure on one page never shows up on the other. After a write the loaded list is patched, nothing is fetched again
- [public-api.ts](../../../apps/portfolio-web/src/app/features/admin/public-api.ts) exports `MessageBell` for the app shell and nothing else
- The signed-in admin comes from `AuthStore` through `@features/auth/public-api`

### Users

- A card per account, oldest first: name (the email for an account without a name), email, role, date of registration
- Actions in a menu: grant or remove admin rights, sign out everywhere, delete the account. Signing out and deleting ask first, deleting says that notes and images go as well
- A role change takes effect on the next request of that user, the toast says so
- The own account has no menu. The backend refuses to change or delete it (409), which also keeps at least one admin. Should a 409 come anyway, the page explains it

### Messages

- A card per message, newest first. Unread ones carry a marker and the hidden text "Ungelesen" for screen readers
- The text is shown as typed with its line breaks (`white-space: pre-line`), never as HTML
- "Antworten" opens the mail program through `mailto:` with a subject and marks the message as read. Marking read or unread and deleting are buttons on the card, deleting asks first

### Message bell

- An admin sees a bell in the header, on every width. A badge counts the unread messages (from 10 "9+", the name of the button carries the exact number)
- Its menu lists the five newest unread messages and always links to all of them. Choosing a message marks it as read and opens `/admin/messages`
- The list is loaded with the first page, after each navigation and when the menu opens. There is no timer. A reload of a loaded list stays `success`, so the open message page does not flash its skeleton

### Why cards and not a table

The lists stay short, and cards read well on a phone without scrolling sideways. A table would need a new UI wrapper. If the lists grow, a table wrapper around the Spartan table plus paging is the next step.

## SEO

[src/app/features/site-seo/](../../../apps/portfolio-web/src/app/features/site-seo)

`/admin/seo` sets how the site appears in search results and in shared links, the tab title while a visitor is away and the greeting in the browser console. `SiteSeoStore` loads the settings once through `GET /seo`. It is app-wide (`@Service()`), because the away title of every page reads the same settings and saves them as a whole with `PUT /seo`. The form holds both languages at once. A failed save shows `app-failure-alert` above the save button.

- **Search results and shared links**: title (up to 200 characters) and description (up to 300) per language, and the preview image (`app-image-field`, optional). Without an image the site's default image is used
- **Away title**: the text the tab shows while the visitor is on another tab or has minimized the window, up to 60 characters per language. It is optional, but both languages or none. Then the delay: 1 to 60 seconds, 3 by default. The stepper is disabled while the away title is empty
- **Greeting in the browser console**: a switch, the banner (a monospace textarea with `wrap="off"`, so ASCII art keeps its lines, saved exactly as typed including spaces and empty lines around it), one line of greeting and up to 10 own commands with name, description for `help`, answer (monospace, but wrapping, it holds sentences) and an optional link. On a phone the commands are separated by a line, from `md` each is a box. The remove button comes after the fields of a command and asks nothing, nothing is lost before saving. A new command puts the cursor into its name, removing one moves it to the add button, a save with errors to the first wrong field. The texts are English only, so one field each and `lang="en"`. A command name has to be a lower-case word, unique, not reserved (built-in commands, JavaScript, devtools, see [SEO settings](../api/cms-content.md#seo-settings)) and not already used by the browser (`DeveloperConsole.isNameFree()`). Tabs and invisible control characters are refused, links with user name or password too. Switched off and empty, nothing is stored. What the visitor sees is described in [Greeting in the browser console](#greeting-in-the-browser-console)
- A save shows at once in the tab it was made in, other open tabs get it on their next page load: each tab loads the settings once per visit, see [SEO](../../frontend/seo.md#title-while-the-tab-is-hidden)
- The start page takes its title, description and preview image from the same settings, see [Start page](portfolio.md)
- The image of the settings is protected like an image of the content: removing it from the library is refused with 409 while it is set, see [Media library](#media-library)

### Greeting in the browser console

`provideConsoleGreeting()` (`@features/site-seo/public-api`, in `app.config.ts` in place of `provideDeveloperGreeting()`) takes the time of the bootstrap and then loads `ConsoleGreeting` lazily, so it stays out of the first bundle. It waits for the settings of `SiteSeoStore` and greets once, only while `developerConsole.enabled` is on:

```
 __  __ ___                                           ← banner from the CMS
[    0.000] Manuel Braun v1.4.2 booting on Angular …  ← boot lines, real numbers
[    0.087] html received from the server
[    0.214] dom ready
[    0.413] app bootstrapped, environment: production
[    0.413] developer with open devtools detected
You read consoles? We should talk.                    ← greeting from the CMS
Type help and press Enter.
```

The commands are typed without brackets: `DeveloperConsole` (`@core/log/developer-console`) puts a getter on `window` for each name, the console shows `undefined` after the answer. `help` lists all commands. The built-in ones answer from the portfolio content in English (`model/console-answers.ts`): `whoami` (name, role, facts), `ls` (the published projects like `ls -l`, with stack and links), `skills`, `contact` (email, profiles, the contact form) and `hire`. The content loads through `PortfolioApi` on the first command that needs it, a visitor without devtools never loads it. The own commands answer with their text and link. Each built-in name is a key of `CONSOLE_BUILTIN_COMMANDS` in the contracts, so the API refuses it as an own name. A save in the editor shows on the next page load.

## Media library

[src/app/features/media/](../../../apps/portfolio-web/src/app/features/media)

`/admin/media` is the library of all uploaded images. It is a feature of its own, because the start page editor and the SEO editor both pick images from it.

- `MediaStore` is app-wide (`@Service()`) and not in the feature routes, so the image field of every form uploads to and picks from the same list. The list loads when the library or an image picker opens for the first time. The places where each image is used (`GET /portfolio` and `GET /seo`) load when the library opens. Like `AuthStore`, it is an app-wide store, not a feature store
- Every image with the places that use it, newest first. Only an unused image offers `Delete` (`DELETE /media/{id}`), which asks first. A 409 means that a section or the SEO settings still use it
- [public-api.ts](../../../apps/portfolio-web/src/app/features/media/public-api.ts) exports `ImageField`, the image form helpers, `MediaImage` and `mediaUsages()` for the other features. Nothing else of the feature is imported from outside. The lint rule allows this path for every feature (`MEDIA_PUBLIC_API` in `apps/portfolio-web/eslint.config.mjs`)

## Legal pages

[src/app/features/legal-editor/](../../../apps/portfolio-web/src/app/features/legal-editor)

- `/admin/legal` lists the four pages (imprint, privacy policy, accessibility statement, cookie policy) with the time of the last change, or that a page does not exist yet. Each card links to the editor and, once the page exists, to the page on the site
- `/admin/legal/:page` edits one page: German and English, each with `app-form-rich-text profile="page"`, so links may also point within the site (`/privacy`) or to a phone number. The route only matches the four pages (`legalPageMatch`), anything else is a 404
- Saving sends both languages with `PATCH /legal/<page>`, which also creates a missing page. The heading of a page is not part of the text, the site renders it
- `LegalEditorStore` loads all pages once through `GET /legal` and patches the saved page into the loaded list. See [Legal pages](legal-pages.md)

## Analytics

[src/app/features/analytics/](../../../apps/portfolio-web/src/app/features/analytics)

- `/admin/analytics` shows the page views of 7, 30 or 90 days or 12 months: totals, a bar chart with a table below it for screen readers, the top pages, referrers, sources (`?ref=`) and countries, and devices and languages as stacked bars
- "Do not count this device" leaves the browser out of the counter, see [Analytics](../analytics.md)

## Rules in short

- Every page below the hub starts with `app-ui-breadcrumb`: Administration › area › page. The names of the areas are shared texts (`admin.areas.*`), so pages of different features show the same trail
- Every admin page sits below `/admin` and gets no guard of its own
- `index: false` for every admin route
- The own account offers no actions that the backend refuses anyway
- After deleting a card, the focus goes to the heading of the page
