import { EMPTY, of, Subject, throwError } from 'rxjs';
import { Failure } from '../failure/failure';
import { mutation } from './mutation';

describe('mutation', () => {
  it('starts idle', () => {
    expect(mutation().state()).toEqual({ loadingState: 'idle', failure: undefined });
  });

  it('goes from loading to success and resolves with the result', async () => {
    const response = new Subject<string>();
    const save = mutation();

    const result = save.run(response);
    expect(save.state().loadingState).toBe('loading');

    response.next('saved');
    response.complete();

    expect(await result).toBe('saved');
    expect(save.state()).toEqual({ loadingState: 'success', failure: undefined });
  });

  it('resolves with undefined and exposes the failure when the write fails', async () => {
    const save = mutation();

    expect(await save.run(throwError(() => new Error('Speichern nicht möglich')))).toBeUndefined();

    expect(save.state().loadingState).toBe('failure');
    expect(save.state().failure).toBeInstanceOf(Failure);
  });

  it('drops an earlier failure on reset', async () => {
    const save = mutation();
    await save.run(throwError(() => new Error('Speichern nicht möglich')));

    save.reset();

    expect(save.state()).toEqual({ loadingState: 'idle', failure: undefined });
  });

  it('keeps the state of two mutations apart', async () => {
    const save = mutation();
    const remove = mutation();

    await save.run(of('saved'));

    expect(save.state().loadingState).toBe('success');
    expect(remove.state().loadingState).toBe('idle');
  });

  it('calls onSuccess with the result before it resolves', async () => {
    const save = mutation();
    const onSuccess = vi.fn();

    expect(await save.run(of('saved'), onSuccess)).toBe('saved');

    expect(onSuccess).toHaveBeenCalledWith('saved');
  });

  it('does not call onSuccess when the write fails', async () => {
    const save = mutation();
    const onSuccess = vi.fn();

    await save.run(
      throwError(() => new Error('Speichern nicht möglich')),
      onSuccess,
    );

    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('reports with succeeded whether a write without result worked', async () => {
    const remove = mutation();
    const onSuccess = vi.fn();

    expect(await remove.succeeded(of(undefined), onSuccess)).toBe(true);
    expect(onSuccess).toHaveBeenCalledOnce();

    expect(await remove.succeeded(throwError(() => new Error('Löschen nicht möglich')))).toBe(
      false,
    );
    expect(remove.state().loadingState).toBe('failure');
  });

  it('counts a write that emits nothing as failed', async () => {
    const remove = mutation();

    expect(await remove.succeeded(EMPTY)).toBe(false);
    expect(remove.state().loadingState).toBe('failure');
  });
});
