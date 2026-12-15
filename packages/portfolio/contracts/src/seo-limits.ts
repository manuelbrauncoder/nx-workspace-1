// Plain constants without Zod, so the frontend can import them without bundling Zod.

/** Length of the title of the start page in search results and shared links. */
export const SEO_TITLE_MAX = 200;

/** Length of the meta description of the start page. */
export const SEO_DESCRIPTION_MAX = 300;

/** Length of the tab title while the visitor looks at another tab. */
export const SEO_AWAY_TITLE_MAX = 60;

/** Seconds a tab stays hidden before it shows the away title, at least. */
export const SEO_AWAY_DELAY_MIN = 1;

/** Seconds a tab stays hidden before it shows the away title, at most. */
export const SEO_AWAY_DELAY_MAX = 60;

/** Seconds a tab stays hidden before it shows the away title, unless an admin chose otherwise. */
export const SEO_AWAY_DELAY_DEFAULT = 3;

// The greeting for developers in the browser console. Its texts are English only: the console is
// a place for developers, not a page of the site.

/** Length of the banner above the greeting, e.g. ASCII art. */
export const CONSOLE_BANNER_MAX = 2000;

/** Length of the line below the boot lines, e.g. "You read consoles? We should talk." */
export const CONSOLE_GREETING_MAX = 200;

/** How many own commands an admin can add next to the built-in ones. */
export const CONSOLE_COMMANDS_MAX = 10;

/** Length of the name of a command. */
export const CONSOLE_COMMAND_NAME_MAX = 20;

/** Length of the line `help` shows for a command. */
export const CONSOLE_COMMAND_DESCRIPTION_MAX = 80;

/** Length of the answer of a command. */
export const CONSOLE_COMMAND_OUTPUT_MAX = 1000;

/** Length of the link below the answer of a command. */
export const CONSOLE_COMMAND_URL_MAX = 500;

/**
 * The name of a command: a lower-case word, as a visitor types it without brackets. The console
 * reads it as a variable, so it has to be a valid one.
 */
export const CONSOLE_COMMAND_NAME_PATTERN = /^[a-z][a-z0-9_]*$/;

/** Answered by the web app itself, from the portfolio content. An own command cannot use them. */
export const CONSOLE_BUILTIN_COMMANDS = [
  'help',
  'whoami',
  'ls',
  'skills',
  'contact',
  'hire',
] as const;

export type ConsoleBuiltinCommand = (typeof CONSOLE_BUILTIN_COMMANDS)[number];

/**
 * Names a visitor cannot reach as a command: words JavaScript reserves, which the console reads
 * as syntax, and the helpers of the browser devtools (`clear`, `keys` …), which win over a
 * variable of the page.
 */
const UNREACHABLE_NAMES = new Set([
  // reserved words, lower case only like the names
  ...['await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default'],
  ...['delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for'],
  ...['function', 'if', 'implements', 'import', 'in', 'instanceof', 'interface', 'let', 'new'],
  ...['null', 'package', 'private', 'protected', 'public', 'return', 'static', 'super'],
  ...['switch', 'this', 'throw', 'true', 'try', 'typeof', 'var', 'void', 'while', 'with'],
  ...['yield', 'arguments', 'eval', 'undefined'],
  // the command line API of the devtools
  ...['clear', 'copy', 'debug', 'dir', 'dirxml', 'inspect', 'keys', 'monitor', 'profile'],
  ...['table', 'undebug', 'unmonitor', 'values'],
  // globals that bundles and libraries look for: a command there would run on their check
  ...['define', 'exports', 'global', 'module', 'ng', 'process', 'require'],
]);

/** Whether a command name is taken by the web app, JavaScript or the devtools. */
export function isReservedConsoleName(name: string): boolean {
  return (
    (CONSOLE_BUILTIN_COMMANDS as readonly string[]).includes(name) || UNREACHABLE_NAMES.has(name)
  );
}

// Control characters except the line break (tabs and the ESC of ANSI codes included), DEL, and
// the bidi controls that reorder text. In the console they could disguise a line or a link.
// eslint-disable-next-line no-control-regex
const HIDDEN_CHARACTERS = /[\u0000-\u0009\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/;

/**
 * Whether a console text holds characters a reader cannot see: control characters, tabs, ANSI
 * escapes and bidi controls. A line break counts too, unless the text is a block.
 */
export function hasHiddenConsoleCharacters(text: string, { block = false } = {}): boolean {
  return HIDDEN_CHARACTERS.test(text) || (!block && text.includes('\n'));
}

/**
 * A link of a command: `http(s)` with a host and without user name or password, which could
 * fake the host (`https://github.com@evil.example`). Without `URL`, the lib runs everywhere.
 */
export function isAllowedConsoleUrl(url: string): boolean {
  const match = /^https?:\/\/([^/?#\s]+)[^\s]*$/i.exec(url);
  return url.length <= CONSOLE_COMMAND_URL_MAX && !!match && !match[1]!.includes('@');
}

/**
 * The banner exactly as typed, only with one kind of line break: spaces and empty lines, also at
 * the start and the end, are part of the art and give it room. API and editor both use it.
 */
export function normalizeLineBreaks(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}

/**
 * Tidies the answer of a command: one kind of line break, no spaces at the end
 * of a line, no empty lines around the text. Spaces at the start of a line stay, an answer may
 * hold a little ASCII art too. API and editor both use it, so the editor shows what is stored.
 */
export function normalizeConsoleText(text: string): string {
  const lines = normalizeLineBreaks(text)
    .split('\n')
    .map((line) => line.trimEnd());
  while (lines[0] === '') lines.shift();
  while (lines.at(-1) === '') lines.pop();
  return lines.join('\n');
}
