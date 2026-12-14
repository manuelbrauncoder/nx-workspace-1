// The models belong to the API layer. The UI of the feature imports them from here, so only
// `model` and `state` know the API layer.
export {
  CONSOLE_BUILTIN_COMMANDS,
  CONSOLE_LIMITS,
  SEO_LIMITS,
  hasHiddenConsoleCharacters,
  isAllowedConsoleUrl,
  isReservedConsoleName,
} from '@api/seo/seo';
export type {
  ConsoleBuiltinCommand,
  ConsoleCommandSettings,
  DeveloperConsoleSettings,
  Seo,
  SeoSettings,
} from '@api/seo/seo';
