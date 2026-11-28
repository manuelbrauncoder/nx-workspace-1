import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { toast } from '@spartan-ng/brain/sonner';
import { UiToastService } from '../toast.service';
import { UiToaster } from './toaster';

describe('UiToaster', () => {
  afterEach(() => vi.restoreAllMocks());

  async function render() {
    const fixture = TestBed.createComponent(UiToaster);
    await fixture.whenStable();
    const region = (role: string) =>
      document.querySelector<HTMLElement>(`body > p.sr-only[role="${role}"]`);
    return { fixture, region };
  }

  it('puts its live regions right into <body>, where an open dialog does not hide them', async () => {
    const { region } = await render();

    expect(region('status')?.getAttribute('aria-live')).toBe('polite');
    expect(region('alert')?.getAttribute('aria-live')).toBe('assertive');
  });

  it('keeps reading out the messages from there', async () => {
    vi.spyOn(toast, 'success').mockReturnValue(1);
    vi.spyOn(toast, 'error').mockReturnValue(1);
    const { region } = await render();

    TestBed.inject(UiToastService).success('Link kopiert');
    TestBed.inject(UiToastService).error('Abmelden fehlgeschlagen');
    await TestBed.inject(ApplicationRef).whenStable();

    expect(region('status')?.textContent?.trim()).toBe('Link kopiert');
    expect(region('alert')?.textContent?.trim()).toBe('Abmelden fehlgeschlagen');
  });

  it('removes its live regions with it', async () => {
    const { fixture, region } = await render();

    fixture.destroy();

    expect(region('status')).toBeNull();
    expect(region('alert')).toBeNull();
  });
});
