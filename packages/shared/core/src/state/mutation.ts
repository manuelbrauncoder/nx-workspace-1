import { Signal, signal } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { toFailure } from '../failure/to-failure';
import { AsyncState, failed, idle, loading, success } from './async-state';

/** Runs the writes of a store and tracks the most recent one as an `AsyncState`. */
export interface Mutation {
  readonly state: Signal<AsyncState>;
  /**
   * Runs a write. On success it calls `onSuccess` with the result, e.g. to patch a loaded list,
   * and resolves with the result. On failure it resolves with `undefined`.
   */
  run<T>(operation: Observable<T>, onSuccess?: (result: T) => void): Promise<T | undefined>;
  /**
   * Runs a write when the caller only needs to know whether it worked, like a delete. Calls
   * `onSuccess` with the result as `run()` does and resolves with `true` or `false`.
   */
  succeeded<T>(operation: Observable<T>, onSuccess?: (result: T) => void): Promise<boolean>;
  /** Back to `idle`, e.g. to drop the failure of an earlier write. */
  reset(): void;
}

/** Creates a `Mutation`. Writes that must not share their state each get their own. */
export function mutation(): Mutation {
  const state = signal<AsyncState>(idle());

  async function attempt<T>(operation: Observable<T>): Promise<{ result: T } | undefined> {
    state.set(loading());
    try {
      const result = await firstValueFrom(operation);
      state.set(success());
      return { result };
    } catch (error) {
      state.set(failed(toFailure(error)));
      return undefined;
    }
  }

  return {
    state: state.asReadonly(),
    async run<T>(operation: Observable<T>, onSuccess?: (result: T) => void) {
      const outcome = await attempt(operation);
      if (!outcome) return undefined;
      onSuccess?.(outcome.result);
      return outcome.result;
    },
    async succeeded<T>(operation: Observable<T>, onSuccess?: (result: T) => void) {
      const outcome = await attempt(operation);
      if (!outcome) return false;
      onSuccess?.(outcome.result);
      return true;
    },
    reset: () => state.set(idle()),
  };
}
