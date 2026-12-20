import type { AsyncLocalStorage } from 'node:async_hooks';
import { engineGlobalsState } from './engineGlobalsState';

type AsyncHooks = { AsyncLocalStorage: new () => AsyncLocalStorage<unknown> };
type Process = { getBuiltinModule?: (id: string) => AsyncHooks | undefined };

// why: browser bundles reach this file, so node:async_hooks comes from the runtime, not an import.
const createAsyncStorage = (): AsyncLocalStorage<unknown> => {
  const { process } = globalThis as { process?: Process };
  const asyncHooks = process?.getBuiltinModule?.('node:async_hooks');
  if (!asyncHooks)
    throw new Error(
      'engineGlobals.withAsync() needs AsyncLocalStorage, which this runtime does not provide. Use engineGlobals.with() around synchronous work.',
    );
  return new asyncHooks.AsyncLocalStorage();
};

/**
 * The `AsyncLocalStorage` that carries `engineGlobals.withAsync` blocks. Code that resumes work
 * where async context was lost captures `getStore()` while the block is in effect, then re-enters
 * it with `run`.
 */
export const engineGlobalsAsyncStorage = (): AsyncLocalStorage<unknown> => {
  const state = engineGlobalsState();
  state.asyncStorage ??= createAsyncStorage();
  return state.asyncStorage;
};
