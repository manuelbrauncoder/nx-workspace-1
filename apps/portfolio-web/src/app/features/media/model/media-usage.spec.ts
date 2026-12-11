import { Portfolio, Seo } from './media';
import { mediaUsages } from './media-usage';

const portfolio = (parts: object): Portfolio => parts as Portfolio;
const seo = (parts: object): Seo => parts as Seo;

describe('mediaUsages', () => {
  it('names every place that shows an image, a project only once', () => {
    const usages = mediaUsages(
      portfolio({
        about: { image: { id: 'm1' } },
        projects: { items: [{ title: 'Vyte', images: [{ id: 'm1' }, { id: 'm1' }] }] },
      }),
      seo({ ogImage: { id: 'm2' } }),
    );

    expect(usages.get('m1')).toEqual([{ place: 'about' }, { place: 'projects', project: 'Vyte' }]);
    expect(usages.get('m2')).toEqual([{ place: 'seo' }]);
  });

  it('is empty without content', () => {
    expect(mediaUsages(portfolio({}), undefined).size).toBe(0);
    expect(mediaUsages(undefined, undefined).size).toBe(0);
  });
});
