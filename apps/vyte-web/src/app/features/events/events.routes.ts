import { Routes } from '@angular/router';
import { loadI18nScope } from '@core/i18n/i18n-scope';
import { routeSeo } from '@core/seo/route-seo';
import { EventsStore } from './state/events.store';
import { eventDetailI18n } from './ui/event-detail/event-detail.i18n';
import { eventEditorI18n } from './ui/event-editor/event-editor.i18n';
import { eventPhotoStandI18n } from './ui/event-photo-stand/event-photo-stand.i18n';
import { eventSaveTheDateI18n } from './ui/event-save-the-date/event-save-the-date.i18n';
import { eventsListI18n } from './ui/events-list/events-list.i18n';

// `/events`, `/events/new` and `/events/:id/edit`. An event itself opens in `EventFrame`, see
// `app.routes.ts`.
export const eventsRoutes: Routes = [
  {
    path: '',
    // The store lives as long as the feature.
    providers: [EventsStore],
    // Events are private, so none of these pages belongs into a search result.
    data: routeSeo({ index: false }),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'eventsList.title',
        canActivate: [loadI18nScope(eventsListI18n)],
        loadComponent: () => import('./ui/events-list/events-list').then((m) => m.EventsList),
      },
      {
        path: 'new',
        title: 'eventEditor.titleNew',
        canActivate: [loadI18nScope(eventEditorI18n)],
        loadComponent: () => import('./ui/event-editor/event-editor').then((m) => m.EventEditor),
      },
      {
        path: ':id/edit',
        title: 'eventEditor.titleEdit',
        canActivate: [loadI18nScope(eventEditorI18n)],
        loadComponent: () => import('./ui/event-editor/event-editor').then((m) => m.EventEditor),
      },
    ],
  },
];

/**
 * The overview of one event, the first tab below `EventFrame` on `/events/:id`. The store comes from the frame, which loads the event once for both.
 */
export const eventOverviewRoutes: Routes = [
  {
    path: '',
    title: 'eventDetail.title',
    // The title of the loaded event replaces this one, see `EventDetail`.
    canActivate: [loadI18nScope(eventDetailI18n)],
    loadComponent: () => import('./ui/event-detail/event-detail').then((m) => m.EventDetail),
  },
];

/** The save the date of one event, a tab below `EventFrame` on `/events/:id/save-the-date`. */
export const eventSaveTheDateRoutes: Routes = [
  {
    path: '',
    title: 'eventSaveTheDate.title',
    // The title of the loaded event joins this one, see `EventSaveTheDate`.
    canActivate: [loadI18nScope(eventSaveTheDateI18n)],
    loadComponent: () =>
      import('./ui/event-save-the-date/event-save-the-date').then((m) => m.EventSaveTheDate),
  },
];

/** The photo stand of one event, a tab below `EventFrame` on `/events/:id/photo-stand`. */
export const eventPhotoStandRoutes: Routes = [
  {
    path: '',
    title: 'eventPhotoStand.title',
    // The title of the loaded event joins this one, see `EventPhotoStand`.
    canActivate: [loadI18nScope(eventPhotoStandI18n)],
    loadComponent: () =>
      import('./ui/event-photo-stand/event-photo-stand').then((m) => m.EventPhotoStand),
  },
];
