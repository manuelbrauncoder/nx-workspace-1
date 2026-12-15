import {
  hasHiddenConsoleCharacters,
  isAllowedConsoleUrl,
  isReservedConsoleName,
  normalizeConsoleText,
  normalizeLineBreaks,
} from '@portfolio/contracts/seo-limits';
import { describe, expect, it } from 'vitest';

// The console helpers of the contracts. They have no test target of their own, API and web app
// both rely on them.
describe('console text helpers', () => {
  it('unifies line breaks and keeps everything else of a banner', () => {
    expect(normalizeLineBreaks('\r\n  a  \r\rb \n')).toBe('\n  a  \n\nb \n');
  });

  it('tidies an answer, the spaces at the start of a line stay', () => {
    expect(normalizeConsoleText('\r\n\n  a  \r\n b\r\n\n')).toBe('  a\n b');
    expect(normalizeConsoleText(' \n \r\n')).toBe('');
  });

  it.each([
    ['a tab', 'a\tb', true],
    ['an ANSI escape', '\u001b[31m', true],
    ['DEL', 'a\u007fb', true],
    ['a bidi override', 'a‮b', true],
    ['a bidi isolate', 'a⁦b', true],
    ['a line break in a line', 'a\nb', true],
    ['an emoji with a joiner', '👩‍💻', false],
    ['plain text', 'Hi there', false],
  ])('finds %s in a line: %s', (_case, text, hidden) => {
    expect(hasHiddenConsoleCharacters(text)).toBe(hidden);
  });

  it('allows line breaks in a block only', () => {
    expect(hasHiddenConsoleCharacters('a\nb', { block: true })).toBe(false);
    expect(hasHiddenConsoleCharacters('a\n\tb', { block: true })).toBe(true);
  });

  it.each([
    ['https://example.com', true],
    ['http://example.com/path?q=1#top', true],
    ['https://github.com@evil.example/', false],
    ['https://user:secret@example.com', false],
    ['https://example.com/@ada', true],
    ['ftp://example.com', false],
    ['https://', false],
    ['https://exa mple.com', false],
    [`https://example.com/${'x'.repeat(500)}`, false],
  ])('allows the link %s: %s', (url, allowed) => {
    expect(isAllowedConsoleUrl(url)).toBe(allowed);
  });

  it.each(['help', 'whoami', 'delete', 'clear', 'process', 'ng'])('reserves %s', (name) => {
    expect(isReservedConsoleName(name)).toBe(true);
  });

  it('leaves other names free', () => {
    expect(isReservedConsoleName('coffee')).toBe(false);
  });
});
