import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { APP_NAME } from '@core/app-name';
import { APP_VERSION } from '@core/app-version';
import { AppFooter } from './app-footer';

describe('AppFooter', () => {
  function render(version: string | undefined) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: APP_NAME, useValue: 'Vyte' },
        { provide: APP_VERSION, useValue: version },
      ],
    });
    const fixture = TestBed.createComponent(AppFooter);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows copyright and version as two spans without a middle dot', () => {
    const element = render('1.2.3');

    const spans = Array.from(element.querySelectorAll('p.app-footer__meta > span'));
    expect(spans).toHaveLength(2);
    expect(spans[0].textContent).toContain('Vyte');
    expect(spans[1].textContent?.trim()).toBe('Version 1.2.3');
    expect(element.textContent).not.toContain('·');
  });

  it('leaves out the version when there is none', () => {
    const element = render(undefined);

    expect(element.querySelector('.app-footer__version')).toBeNull();
    expect(element.querySelectorAll('p.app-footer__meta > span')).toHaveLength(1);
  });

  it('names the portfolio as the one who builds vyte, with its logo', () => {
    const element = render('1.2.3');

    const link = element.querySelector<HTMLAnchorElement>('a.app-footer__powered-by')!;
    expect(link.getAttribute('href')).toBe('https://manuel-braun.net/?ref=vyte');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    // No normalising: Angular drops whitespace between tags, the name needs its space.
    expect(link.textContent?.trim()).toBe('Powered by Manuel Braun (öffnet in neuem Tab)');
    expect(link.querySelector('span[lang="en"]')?.textContent?.trim()).toBe('Powered by');
    expect(link.querySelector('img')?.getAttribute('src')).toBe('/powered-by-logo.svg');
    expect(link.querySelector('img')?.getAttribute('alt')).toBe('');
  });

  it('has no accessibility violations', async () => {
    const element = render('1.2.3');

    await expect(element).toBeAccessible();
  });
});
