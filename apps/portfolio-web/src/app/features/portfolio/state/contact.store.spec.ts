import { TestBed } from '@angular/core/testing';
import { ContactApi } from '@api/contact/contact.api';
import { PlausibleTracker } from '@core/analytics/plausible-tracker';
import { Failure } from '@core/failure/failure';
import { of, throwError } from 'rxjs';
import { ContactStore } from './contact.store';

const MESSAGE = { name: 'Ada', email: 'ada@example.com', message: 'Hallo!' };

describe('ContactStore', () => {
  const send = vi.fn();
  const track = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        ContactStore,
        { provide: ContactApi, useValue: { send } },
        { provide: PlausibleTracker, useValue: { track } },
      ],
    });
  });

  it('reports a sent message', async () => {
    send.mockReturnValue(of(undefined));
    const store = TestBed.inject(ContactStore);

    expect(await store.send(MESSAGE)).toBe(true);
    expect(send).toHaveBeenCalledWith(MESSAGE);
    expect(store.mutationState().loadingState).toBe('success');
    // nothing of the message itself
    expect(track).toHaveBeenCalledExactlyOnceWith('Contact message');
  });

  it('keeps the failure when sending fails and drops it on reset', async () => {
    send.mockReturnValue(throwError(() => new Failure('network', 'Offline')));
    const store = TestBed.inject(ContactStore);

    expect(await store.send(MESSAGE)).toBe(false);
    expect(store.mutationState().failure?.kind).toBe('network');
    expect(track).not.toHaveBeenCalled();

    store.resetMutations();

    expect(store.mutationState().loadingState).toBe('idle');
  });
});
