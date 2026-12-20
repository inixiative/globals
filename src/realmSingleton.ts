/**
 * The one value this JavaScript realm holds under `key`, made by `init` the first time any copy of
 * the calling library asks for it. Duplicate installs, and a package loaded as both ESM and CJS,
 * get the same value. Workers, isolates and `vm` contexts each hold their own.
 *
 * Write keys as `@scope/package/name@version`, and raise the version when the value's shape or
 * behavior changes so that an older copy cannot read it.
 */
export const realmSingleton = <Value>(key: string, init: () => Value): Value => {
  const symbol = Symbol.for(key);
  if (!Object.hasOwn(globalThis, symbol))
    Object.defineProperty(globalThis, symbol, { value: init() });
  return (globalThis as unknown as Record<symbol, Value>)[symbol] as Value;
};
