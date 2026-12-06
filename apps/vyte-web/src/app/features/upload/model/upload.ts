// The models belong to the API layer. The UI of the feature imports them from here, so only
// `model` and `state` know the API layer.
export { PHOTO_TYPES, PHOTO_UPLOADER_NAME_MAX_LENGTH } from '@api/upload/upload';
export type { OwnPhoto, Upload, UploadLink } from '@api/upload/upload';
