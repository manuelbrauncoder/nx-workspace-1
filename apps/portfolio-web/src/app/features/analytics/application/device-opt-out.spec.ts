import { TestBed } from '@angular/core/testing';
import { DeviceOptOut } from './device-opt-out';

describe('DeviceOptOut', () => {
  afterEach(() => localStorage.clear());

  it('counts a device that was never left out', () => {
    expect(TestBed.inject(DeviceOptOut).ignored()).toBe(false);
  });

  it('keeps the choice in this browser', () => {
    TestBed.inject(DeviceOptOut).set(true);
    expect(localStorage.getItem('analytics.ignoreDevice')).toBe('1');

    TestBed.resetTestingModule();
    const again = TestBed.inject(DeviceOptOut);
    expect(again.ignored()).toBe(true);

    again.set(false);
    expect(again.ignored()).toBe(false);
    expect(localStorage.getItem('analytics.ignoreDevice')).toBeNull();
  });
});
