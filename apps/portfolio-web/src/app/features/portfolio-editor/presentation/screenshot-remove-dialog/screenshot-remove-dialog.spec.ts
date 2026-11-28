import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { loadI18nScopes } from '@core/i18n/testing/provide-i18n-testing';
import { UiDialogService } from '@shared/ui/dialog/dialog.service';
import { sectionEditorI18n } from '../section-editor/section-editor.i18n';
import { ScreenshotRemoval, ScreenshotRemoveDialog } from './screenshot-remove-dialog';

describe('ScreenshotRemoveDialog', () => {
  async function open() {
    await loadI18nScopes(sectionEditorI18n);
    const ref = TestBed.inject(UiDialogService).open<ScreenshotRemoval>(ScreenshotRemoveDialog, {
      closeButton: false,
    });
    await TestBed.inject(ApplicationRef).whenStable();
    const dialog = document.querySelector<HTMLElement>('cdk-dialog-container')!;
    const button = (label: string) =>
      Array.from(dialog.querySelectorAll('button')).find(
        (candidate) => candidate.textContent?.trim() === label,
      )!;
    return { ref, dialog, button };
  }

  it.each([
    ['Abbrechen', undefined],
    ['Auch aus Bibliothek löschen', 'delete'],
    ['Nur aus Projekt entfernen', 'remove'],
  ])('closes through "%s"', async (label, result) => {
    const { ref, button } = await open();

    button(label).click();

    await expect(ref.closed).resolves.toBe(result);
  });

  it('is accessible', async () => {
    const { ref, dialog, button } = await open();

    await expect(dialog).toBeAccessible();

    button('Abbrechen').click();
    await ref.closed;
  });
});
