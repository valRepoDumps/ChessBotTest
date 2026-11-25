// any arguments, any return value
export type AnyFn = (...args: any[]) => any;

/** "Is this string one of the allowed values?", and tells TypeScript so. */
export function isOneOf<T extends string>(allowed: readonly T[], value: string): value is T {
  return (allowed as readonly string[]).includes(value);
}
