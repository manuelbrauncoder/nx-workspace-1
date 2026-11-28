import { mediaUsages } from './media-usage';
import { Portfolio } from './portfolio';

const portfolio = (parts: object): Portfolio => parts as Portfolio;

describe('mediaUsages', () => {
  it('names every place that shows an image, a project only once', () => {
    const usages = mediaUsages(
      portfolio({
        about: { image: { id: 'm1' } },
        projects: { items: [{ title: 'Vyte', images: [{ id: 'm1' }, { id: 'm1' }] }] },
        seo: { ogImage: { id: 'm2' } },
      }),
    );

    expect(usages.get('m1')).toEqual([
      { section: 'about' },
      { section: 'projects', project: 'Vyte' },
    ]);
    expect(usages.get('m2')).toEqual([{ section: 'seo' }]);
  });

  it('is empty without sections', () => {
    expect(mediaUsages(portfolio({})).size).toBe(0);
  });
});
