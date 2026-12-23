import { personalLinkUrl } from './personal-link';

describe('personalLinkUrl', () => {
  it('builds the address of the personal page and encodes the token', () => {
    expect(personalLinkUrl('https://vyte.example', 'a/b')).toBe('https://vyte.example/rsvp/a%2Fb');
  });
});
