import { ApplicationRef, Injector, resource, Signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { valueOr } from './resource-value';

describe('valueOr', () => {
  const settle = () => TestBed.inject(ApplicationRef).whenStable();

  it('gives the fallback while loading and the value once loaded', async () => {
    const loaded = resource({
      loader: () => Promise.resolve(['a']),
      injector: TestBed.inject(Injector),
    });
    const items = valueOr(loaded, []);

    expect(items()).toEqual([]);
    await settle();
    expect(items()).toEqual(['a']);
  });

  it('gives the fallback instead of throwing when the resource failed', async () => {
    const failing = resource({
      loader: () => Promise.reject(new Error('Laden nicht möglich')),
      injector: TestBed.inject(Injector),
    });
    const items = valueOr(failing, []);

    await settle();

    expect(failing.status()).toBe('error');
    expect(items()).toEqual([]);
  });

  it('types a loaded value without undefined, as hasValue() does', () => {
    const withParams = resource({
      params: () => 'a',
      loader: ({ params }) => Promise.resolve(params),
      injector: TestBed.inject(Injector),
    });

    // A compile error here means the signal is typed `string | undefined`.
    const text: Signal<string> = valueOr(withParams, '');

    expect(text()).toBe('');
  });
});
