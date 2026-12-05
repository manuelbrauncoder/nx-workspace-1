// The models belong to the API layer. The UI of the feature imports them from here, so only
// `model` and `state` know the API layer.
export { PLAYERS_MAX, PLAYER_NAME_MAX_LENGTH } from '@api/games/game';
export type { Game, NewGame } from '@api/games/game';
