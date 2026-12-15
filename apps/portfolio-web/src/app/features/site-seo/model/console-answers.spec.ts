import {
  commandAnswer,
  contactAnswer,
  contactUrl,
  hireAnswer,
  lsAnswer,
  skillsAnswer,
  whoamiAnswer,
} from './console-answers';
import { Portfolio } from './portfolio';

const l = <T>(de: T, en: T) => ({ de, en });

const image = {
  id: 'a3c1e0f2-5b7d-4c8e-9f10-112233445566',
  url: 'https://api.example.com/media/a3c1e0f2-5b7d-4c8e-9f10-112233445566',
  width: 800,
  height: 600,
  alt: l('Bild', 'Image'),
};

const EMPTY: Portfolio = {
  hero: undefined,
  about: undefined,
  projects: undefined,
  skills: undefined,
  contact: undefined,
  settings: undefined,
};

const PORTFOLIO: Portfolio = {
  ...EMPTY,
  hero: {
    name: 'Ada Lovelace',
    roleAccent: l('Frontend', 'Frontend'),
    role: l('Entwicklerin', 'Developer'),
  },
  about: {
    headline: l('Über mich', 'About me'),
    description: l('Text', 'Text'),
    facts: l(['Aus London'], ['From London', 'Writes the first programs']),
    image,
  },
  projects: {
    headline: l('Projekte', 'Projects'),
    description: l('Text', 'Text'),
    items: [
      {
        title: 'Analytical Engine',
        description: l('<p>Text</p>', '<p>Text</p>'),
        stack: ['Angular', 'Nx'],
        githubUrl: 'https://github.com/ada/engine',
        testUrl: 'https://engine.example.com',
        images: [image],
        published: true,
        tags: [],
      },
      {
        title: 'Notes',
        description: l('<p>Text</p>', '<p>Text</p>'),
        stack: ['Express'],
        images: [image],
        published: true,
        tags: [],
      },
      {
        title: 'Secret Draft',
        description: l('<p>Text</p>', '<p>Text</p>'),
        stack: [],
        images: [image],
        published: false,
        tags: [],
      },
    ],
  },
  skills: {
    headline: l('Skills', 'Skills'),
    description: l('Text', 'Text'),
    sets: [
      {
        title: l('Oberfläche', 'Frontend'),
        skills: [
          { name: l('Angular', 'Angular'), points: l([], []) },
          { name: l('Barrierefreiheit', 'Accessibility'), points: l([], []) },
        ],
      },
    ],
  },
  settings: {
    email: 'ada@example.com',
    profiles: { github: 'https://github.com/ada', linkedin: 'https://linkedin.com/in/ada' },
  },
};

describe('console answers', () => {
  it('builds the link to the contact section with or without a slash at the end', () => {
    expect(contactUrl('https://ada.dev')).toBe('https://ada.dev/?ref=console#contact');
    expect(contactUrl('https://ada.dev/')).toBe('https://ada.dev/?ref=console#contact');
  });

  it('answers whoami with name, role and the facts in English', () => {
    expect(whoamiAnswer(PORTFOLIO)).toBe(
      [
        'Ada Lovelace',
        'Frontend Developer',
        '',
        '- From London',
        '- Writes the first programs',
      ].join('\n'),
    );
    expect(whoamiAnswer({ ...PORTFOLIO, about: undefined })).toBe(
      'Ada Lovelace\nFrontend Developer',
    );
    expect(whoamiAnswer(EMPTY)).toBe('nobody (yet)');
  });

  it('lists the published projects like ls -l, without drafts', () => {
    expect(lsAnswer(PORTFOLIO)).toBe(
      [
        'total 2',
        'drwxr-xr-x  analytical-engine/  Angular, Nx',
        '            code: https://github.com/ada/engine',
        '            live: https://engine.example.com',
        'drwxr-xr-x  notes/              Express',
      ].join('\n'),
    );
    expect(lsAnswer(EMPTY)).toBe('total 0');
  });

  it('lists the skills per set', () => {
    expect(skillsAnswer(PORTFOLIO)).toBe('Frontend\n  Angular, Accessibility');
    expect(skillsAnswer(EMPTY)).toBe('still learning');
  });

  it('lists the ways of contact and the form', () => {
    expect(contactAnswer(PORTFOLIO, 'https://ada.dev')).toBe(
      [
        'email     ada@example.com',
        'github    https://github.com/ada',
        'linkedin  https://linkedin.com/in/ada',
        'form      https://ada.dev/?ref=console#contact',
      ].join('\n'),
    );
    expect(contactAnswer(EMPTY, 'https://ada.dev')).toBe(
      'form      https://ada.dev/?ref=console#contact',
    );
  });

  it('grants hire and points to the contact form', () => {
    expect(hireAnswer('https://ada.dev')).toContain('Permission granted');
    expect(hireAnswer('https://ada.dev')).toMatch(/https:\/\/ada\.dev\/\?ref=console#contact$/);
  });

  it('prints an own command with its link below', () => {
    const coffee = { name: 'coffee', description: 'Refill', output: '☕ Done.' };

    expect(commandAnswer(coffee)).toBe('☕ Done.');
    expect(commandAnswer({ ...coffee, url: 'https://example.com' })).toBe(
      '☕ Done.\n→ https://example.com',
    );
  });
});
