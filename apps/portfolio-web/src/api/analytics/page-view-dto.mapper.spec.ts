import { PageViewDto } from './analytics.dto';
import { PageViewDtoMapper } from './page-view-dto.mapper';

describe('PageViewDtoMapper', () => {
  const mapper = new PageViewDtoMapper();

  it('maps an entry with referrer and ref in both directions', () => {
    const dto: PageViewDto = {
      path: '/',
      entry: true,
      referrer: 'linkedin.com',
      ref: 'cv',
      lang: 'de',
    };

    const view = mapper.toModel(dto);

    expect(view).toEqual({
      path: '/',
      entry: true,
      referrer: 'linkedin.com',
      ref: 'cv',
      language: 'de',
    });
    expect(mapper.toDto(view)).toEqual(dto);
  });

  // not symmetric on purpose: the backend only reads the source of the first page of a visit
  it('leaves referrer and ref out of a later page', () => {
    expect(
      mapper.toDto({
        path: '/imprint',
        entry: false,
        referrer: 'linkedin.com',
        ref: 'cv',
        language: 'en',
      }),
    ).toEqual({ path: '/imprint', entry: false, lang: 'en' });
  });

  it('leaves out what is not set', () => {
    expect(mapper.toDto({ path: '/', entry: true, language: 'en' })).toEqual({
      path: '/',
      entry: true,
      lang: 'en',
    });
  });
});
