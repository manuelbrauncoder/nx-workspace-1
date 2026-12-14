import { Localized } from '@core/i18n/localized';
import {
  CONSOLE_BANNER_MAX,
  CONSOLE_BUILTIN_COMMANDS,
  CONSOLE_COMMAND_DESCRIPTION_MAX,
  CONSOLE_COMMAND_NAME_MAX,
  CONSOLE_COMMAND_NAME_PATTERN,
  CONSOLE_COMMAND_OUTPUT_MAX,
  CONSOLE_COMMAND_URL_MAX,
  CONSOLE_COMMANDS_MAX,
  CONSOLE_GREETING_MAX,
  hasHiddenConsoleCharacters,
  isAllowedConsoleUrl,
  isReservedConsoleName,
  normalizeConsoleText,
  normalizeLineBreaks,
  SEO_AWAY_DELAY_DEFAULT,
  SEO_AWAY_DELAY_MAX,
  SEO_AWAY_DELAY_MIN,
  SEO_AWAY_TITLE_MAX,
  SEO_DESCRIPTION_MAX,
  SEO_TITLE_MAX,
} from '@portfolio/contracts/seo-limits';

export type { ConsoleBuiltinCommand } from '@portfolio/contracts/seo-limits';
// The same rules as the backend, so the editor can check a command name and show the stored text.
export {
  CONSOLE_BUILTIN_COMMANDS,
  hasHiddenConsoleCharacters,
  isAllowedConsoleUrl,
  isReservedConsoleName,
  normalizeConsoleText,
  normalizeLineBreaks,
};

/** An uploaded image with its alt text, e.g. the preview image for shared links. */
export interface SeoImage {
  id: string;
  /** Public address on the backend, no cookie needed. */
  url: string;
  /** Size of the stored file in pixels. */
  width: number;
  height: number;
  alt: Localized<string>;
}

/** An own command of the console: what a visitor types and what the console answers. English only. */
export interface ConsoleCommandSettings {
  /** A lower-case word, typed without brackets. */
  name: string;
  /** The line `help` shows for it. */
  description: string;
  output: string;
  /** Printed below the answer. */
  url?: string;
}

/** The greeting for developers in the browser console of every page. English only. */
export interface DeveloperConsoleSettings {
  /** `false` keeps the texts, but the console stays quiet. */
  enabled: boolean;
  /** Above the boot lines, e.g. ASCII art. Stored as typed, spaces and empty lines included. */
  banner?: string;
  /** Below the boot lines. */
  greeting?: string;
  /** Next to the built-in ones, in the order `help` lists them. */
  commands: ConsoleCommandSettings[];
}

/** What an admin sets: how the start page appears in search results and shared links, and the tab title while the visitor is away. */
export interface SeoSettings {
  title: Localized<string>;
  description: Localized<string>;
  /** Without one the site uses its default image. */
  ogImage?: SeoImage;
  /** Without one the tab keeps the title of the page. */
  awayTitle?: Localized<string>;
  /** How long the tab stays hidden before it shows the away title. */
  awayTitleDelaySeconds: number;
  /** Without one the console stays quiet. */
  developerConsole?: DeveloperConsoleSettings;
}

/** The stored SEO settings. */
export interface Seo extends SeoSettings {
  updatedAt: Date;
}

// The limits of the backend, so the form can say so before sending.
export const SEO_LIMITS = {
  title: SEO_TITLE_MAX,
  description: SEO_DESCRIPTION_MAX,
  awayTitle: SEO_AWAY_TITLE_MAX,
  awayDelayMin: SEO_AWAY_DELAY_MIN,
  awayDelayMax: SEO_AWAY_DELAY_MAX,
  awayDelayDefault: SEO_AWAY_DELAY_DEFAULT,
} as const;

/** The limits of the console greeting, so the editor can say so before sending. */
export const CONSOLE_LIMITS = {
  banner: CONSOLE_BANNER_MAX,
  greeting: CONSOLE_GREETING_MAX,
  commands: CONSOLE_COMMANDS_MAX,
  commandName: CONSOLE_COMMAND_NAME_MAX,
  /** A `RegExp` kept as a value: a lower-case word, as typed without brackets. */
  commandNamePattern: CONSOLE_COMMAND_NAME_PATTERN,
  commandDescription: CONSOLE_COMMAND_DESCRIPTION_MAX,
  commandOutput: CONSOLE_COMMAND_OUTPUT_MAX,
  commandUrl: CONSOLE_COMMAND_URL_MAX,
} as const;
