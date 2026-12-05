// The models belong to the API layer. The UI of the feature imports them from here, so only
// `model` and `state` know the API layer.
export type { ReceivedMessage } from '@api/contact/received-message';
export type { User, UserRole } from '@api/users/user';
