import { computed, Resource, Signal } from '@angular/core';

/**
 * The value of a resource, or `fallback` while it has none. Reading `value()` of a failed
 * resource throws, so a store reads it through this instead of guarding every `computed`.
 * Like `hasValue()`, a loaded value is never `undefined`: a resource with `params` is typed
 * `T | undefined`, the signal is `T` once the fallback is a `T`.
 */
export function valueOr<T>(
  resource: Resource<T>,
  fallback: NoInfer<Exclude<T, undefined>>,
): Signal<Exclude<T, undefined>>;
export function valueOr<T, F>(
  resource: Resource<T>,
  fallback: F,
): Signal<Exclude<T, undefined> | F>;
export function valueOr<T, F>(
  resource: Resource<T>,
  fallback: F,
): Signal<Exclude<T, undefined> | F> {
  // `hasValue()` rules out `undefined`, but TypeScript cannot narrow a generic `T` with it.
  return computed(() =>
    resource.hasValue() ? (resource.value() as Exclude<T, undefined>) : fallback,
  );
}
