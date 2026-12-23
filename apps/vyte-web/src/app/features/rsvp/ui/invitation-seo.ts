import { I18nService } from '@core/i18n/i18n.service';
import { formatLocalDate } from '@core/i18n/local-date';
import { InvitationEvent, PreviewImage } from '../model/invitation';

/**
 * The preview of a shared invitation link: date and place, never the name of the guest, the
 * group or the address, and the cover when the event has one.
 */
export function invitationSeo(
  event: InvitationEvent,
  preview: PreviewImage | undefined,
  i18n: I18nService,
) {
  const date = formatLocalDate(event.startsAt, i18n.locale(), 'weekdayDate', event.timeZone);
  return {
    title: event.title,
    description: event.locationName
      ? i18n.translate('rsvp.seo.descriptionAt', { date, place: event.locationName })
      : i18n.translate('rsvp.seo.description', { date }),
    image:
      preview && event.images.length > 0
        ? { ...preview, alt: i18n.translate('rsvp.seo.imageAlt', { title: event.title }) }
        : undefined,
  };
}
