import { append, moveToTop, prepend, replaceById, updateById, withoutId } from './list-updaters';

const item = (id: string, label = id) => ({ id, label });

describe('list updaters', () => {
  const list = [item('1'), item('2'), item('3')];

  it('puts a new item at the top', () => {
    expect(prepend(item('4'))(list).map((entry) => entry.id)).toEqual(['4', '1', '2', '3']);
  });

  it('adds items at the end', () => {
    expect(append(item('4'), item('5'))(list).map((entry) => entry.id)).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
    ]);
  });

  it('moves a changed item to the top without a duplicate', () => {
    const changed = moveToTop(item('2', 'neu'))(list);

    expect(changed.map((entry) => entry.id)).toEqual(['2', '1', '3']);
    expect(changed[0].label).toBe('neu');
  });

  it('replaces the item with the same id in its place', () => {
    const changed = replaceById(item('2', 'neu'))(list);

    expect(changed.map((entry) => entry.label)).toEqual(['1', 'neu', '3']);
  });

  it('drops the item with the id', () => {
    expect(withoutId('2')(list).map((entry) => entry.id)).toEqual(['1', '3']);
  });

  it('changes the item with the id in its place', () => {
    const changed = updateById('2', (entry: { id: string; label: string }) => ({
      ...entry,
      label: 'neu',
    }))(list);

    expect(changed.map((entry) => entry.label)).toEqual(['1', 'neu', '3']);
  });

  it('leaves the list it was given unchanged', () => {
    withoutId('1')(list);

    expect(list).toHaveLength(3);
  });
});
