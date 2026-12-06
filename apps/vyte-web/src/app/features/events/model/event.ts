// The models belong to the API layer. The UI of the feature imports them from here, so only
// `model` and `state` know the API layer.
export {
  EVENT_ADDRESS_MAX_LENGTH,
  EVENT_DESCRIPTION_MAX_LENGTH,
  EVENT_IMAGES_MAX,
  EVENT_IMAGE_MAX_BYTES,
  EVENT_IMAGE_TYPES,
  EVENT_LOCATION_NAME_MAX_LENGTH,
  EVENT_TITLE_MAX_LENGTH,
  SAVE_THE_DATE_NOTE_MAX_LENGTH,
} from '@api/events/event';
export type { EventCounts, EventDraft, EventImage, VyteEvent } from '@api/events/event';
