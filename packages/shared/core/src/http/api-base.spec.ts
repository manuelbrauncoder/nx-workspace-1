import { Service } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../config/app-config';
import { ApiBase } from './api-base';

@Service()
class TestApi extends ApiBase {
  notesUrl(id: string): string {
    return this.url(`/notes/${id}`);
  }
}

describe('ApiBase', () => {
  it('puts the backend address in front of the path', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AppConfigService, useValue: { apiBaseUrl: 'https://api.example.com/v1' } },
      ],
    });

    expect(TestBed.inject(TestApi).notesUrl('a1')).toBe('https://api.example.com/v1/notes/a1');
  });
});
