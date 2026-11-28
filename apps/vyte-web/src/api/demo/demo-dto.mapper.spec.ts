import { TestBed } from '@angular/core/testing';
import { DemoDtoMapper } from './demo-dto.mapper';

describe('DemoDtoMapper', () => {
  const mapper = () => TestBed.inject(DemoDtoMapper);

  it('turns the time of deletion into a date', () => {
    expect(mapper().toModel({ expiresAt: '2026-12-01T09:00:00.000Z' })).toEqual({
      expiresAt: new Date('2026-12-01T09:00:00.000Z'),
    });
  });

  it('maps back to the wire format', () => {
    expect(mapper().toDto({ expiresAt: new Date('2026-12-01T09:00:00.000Z') })).toEqual({
      expiresAt: '2026-12-01T09:00:00.000Z',
    });
  });
});
