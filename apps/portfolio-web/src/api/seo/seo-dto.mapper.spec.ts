import { TestBed } from '@angular/core/testing';
import { SeoSettings } from './seo';
import { SeoDtoMapper } from './seo-dto.mapper';
import { SeoDto } from './seo.dto';

const DTO: SeoDto = {
  title: { de: 'Titel', en: 'Title' },
  description: { de: 'Beschreibung', en: 'Description' },
  ogImage: {
    id: 'a3c1e0f2-5b7d-4c8e-9f10-112233445566',
    url: 'https://api.example.com/media/a3c1e0f2-5b7d-4c8e-9f10-112233445566',
    width: 1200,
    height: 630,
    alt: { de: 'Logo', en: 'Logo' },
  },
  awayTitle: { de: 'Bis gleich', en: 'See you' },
  awayTitleDelaySeconds: 5,
  developerConsole: {
    enabled: true,
    banner: ' /\\_/\\\n( o.o )',
    greeting: 'Hi there',
    commands: [
      { name: 'coffee', description: 'Refill', output: 'Done', url: 'https://example.com' },
    ],
  },
  updatedAt: '2026-12-11T09:00:00.000Z',
};

describe('SeoDtoMapper', () => {
  const mapper = () => TestBed.inject(SeoDtoMapper);

  it('maps in both directions', () => {
    const seo = mapper().toModel(DTO);

    expect(seo.updatedAt).toEqual(new Date(DTO.updatedAt));
    expect(seo.awayTitle).toEqual(DTO.awayTitle);
    expect(seo.developerConsole).toEqual(DTO.developerConsole);
    expect(mapper().toDto(seo)).toEqual(DTO);
  });

  it('leaves out what is not set', () => {
    const seo = mapper().toModel({ ...DTO, ogImage: undefined, awayTitle: undefined });

    expect(seo.ogImage).toBeUndefined();
    expect(seo.awayTitle).toBeUndefined();
    expect(mapper().toDto(seo)).toEqual({ ...DTO, ogImage: undefined, awayTitle: undefined });
  });

  it('sends only the reference of the image and trims the texts', () => {
    const settings: SeoSettings = {
      ...mapper().toModel(DTO),
      title: { de: ' Titel ', en: 'Title ' },
      awayTitle: { de: ' Bis gleich', en: 'See you ' },
    };

    expect(mapper().toInputDto(settings)).toEqual({
      title: { de: 'Titel', en: 'Title' },
      description: DTO.description,
      ogImage: { id: DTO.ogImage?.id, alt: { de: 'Logo', en: 'Logo' } },
      awayTitle: { de: 'Bis gleich', en: 'See you' },
      awayTitleDelaySeconds: 5,
      developerConsole: DTO.developerConsole,
    });
  });

  it('tidies the console texts like the backend, keeps the banner and leaves out empty ones', () => {
    const settings: SeoSettings = {
      ...mapper().toModel(DTO),
      developerConsole: {
        enabled: false,
        banner: '\r\n  /\\_/\\  \r\n',
        greeting: '  ',
        commands: [{ name: ' coffee ', description: ' Refill ', output: 'Done \n\n', url: ' ' }],
      },
    };

    expect(mapper().toInputDto(settings).developerConsole).toEqual({
      enabled: false,
      banner: '\n  /\\_/\\  \n',
      greeting: undefined,
      commands: [{ name: 'coffee', description: 'Refill', output: 'Done', url: undefined }],
    });
  });

  it('leaves the image and the away title out when they are not set', () => {
    const input = mapper().toInputDto({
      title: DTO.title,
      description: DTO.description,
      awayTitleDelaySeconds: 3,
    });

    expect(input.ogImage).toBeUndefined();
    expect(input.awayTitle).toBeUndefined();
  });
});
