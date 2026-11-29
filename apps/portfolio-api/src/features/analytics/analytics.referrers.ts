import type { ReferrerSource } from '@portfolio/contracts/analytics-limits';

/**
 * The domains of each known source, the domain itself and every subdomain. Checked in this order,
 * so webmail and AI assistants of a search engine come before the search engine.
 */
const SOURCES: readonly (readonly [ReferrerSource, readonly string[]])[] = [
  [
    'email',
    [
      'mail.google.com',
      'com.google.android.gm',
      'outlook.live.com',
      'outlook.office.com',
      'outlook.office365.com',
      'mail.yahoo.com',
      'mail.proton.me',
      'web.de',
      'gmx.net',
      'gmx.de',
      't-online.de',
      'posteo.de',
      'mailbox.org',
      'icloud.com',
    ],
  ],
  [
    'ai-assistant',
    [
      'chatgpt.com',
      'chat.openai.com',
      'perplexity.ai',
      'claude.ai',
      'gemini.google.com',
      'copilot.microsoft.com',
    ],
  ],
  ['google', ['com.google.android.googlequicksearchbox']],
  ['bing', ['bing.com']],
  ['duckduckgo', ['duckduckgo.com']],
  ['ecosia', ['ecosia.org']],
  ['yahoo', ['yahoo.com']],
  ['linkedin', ['linkedin.com', 'lnkd.in', 'com.linkedin.android']],
  ['xing', ['xing.com']],
  ['github', ['github.com', 'github.io']],
  ['x', ['x.com', 'twitter.com', 't.co']],
  ['facebook', ['facebook.com', 'fb.com', 'com.facebook.katana']],
  ['instagram', ['instagram.com']],
  ['reddit', ['reddit.com']],
  ['youtube', ['youtube.com', 'youtu.be']],
  ['stackoverflow', ['stackoverflow.com']],
  ['whatsapp', ['whatsapp.com', 'com.whatsapp']],
  ['slack', ['slack.com']],
  ['teams', ['teams.microsoft.com', 'teams.live.com']],
];

// google.com, google.de, google.co.uk and the other country domains of the search
const GOOGLE = /(^|\.)google(\.[a-z]{2,3}){1,2}$/;

/**
 * The source a referrer host stands for. Every other site is `other`: the host itself is never
 * stored, so a visit from a company tool or a company webmail does not name the company.
 */
export function referrerSource(host: string): ReferrerSource {
  const domain = host.toLowerCase().replace(/^www\./, '');
  const match = (candidate: string) => domain === candidate || domain.endsWith(`.${candidate}`);
  for (const [source, domains] of SOURCES) {
    if (domains.some(match)) return source;
  }
  return GOOGLE.test(domain) ? 'google' : 'other';
}
