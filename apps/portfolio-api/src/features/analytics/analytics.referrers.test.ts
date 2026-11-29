import { describe, expect, it } from 'vitest';
import { referrerSource } from './analytics.referrers.js';

describe('referrerSource', () => {
  it.each([
    ['google.com', 'google'],
    ['www.google.de', 'google'],
    ['google.co.uk', 'google'],
    ['com.google.android.googlequicksearchbox', 'google'],
    ['linkedin.com', 'linkedin'],
    ['de.linkedin.com', 'linkedin'],
    ['com.linkedin.android', 'linkedin'],
    ['lnkd.in', 'linkedin'],
    ['t.co', 'x'],
    ['github.com', 'github'],
    ['someone.github.io', 'github'],
    // a webmail or assistant of a search engine is not the search
    ['mail.google.com', 'email'],
    ['gemini.google.com', 'ai-assistant'],
    ['navigator.web.de', 'email'],
    ['chatgpt.com', 'ai-assistant'],
    ['teams.microsoft.com', 'teams'],
  ])('%s is %s', (host, source) => {
    expect(referrerSource(host)).toBe(source);
  });

  it.each(['jira.firma-x.de', 'webmail.firma-x.de', 'google.evil.example', 'notgithub.com'])(
    '%s is other',
    (host) => {
      expect(referrerSource(host)).toBe('other');
    },
  );
});
