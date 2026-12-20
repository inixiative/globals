import type { AsyncLocalStorage } from 'node:async_hooks';
import { realmSingleton } from './realmSingleton';

export type SettingValidator = (value: unknown) => void;

type RegisteredSetting = {
  readonly defaultValue: unknown;
  readonly validate: SettingValidator | undefined;
};

/** Every override in effect inside a block: its own over the ones it inherited. */
export type EngineGlobalsBlock = ReadonlyMap<string, unknown>;

type EngineGlobalsState = {
  readonly registeredSettings: Map<string, RegisteredSetting>;
  /** What the app set, by path. */
  readonly appValues: Map<string, unknown>;
  /** The running `with` block, and the async block it opened in. */
  syncBlock:
    | { readonly overrides: EngineGlobalsBlock; readonly openedInAsyncBlock: unknown }
    | undefined;
  asyncStorage: AsyncLocalStorage<unknown> | undefined;
};

export const engineGlobalsState = (): EngineGlobalsState =>
  realmSingleton('@inixiative/globals/engineGlobals@1', () => ({
    registeredSettings: new Map(),
    appValues: new Map(),
    syncBlock: undefined,
    asyncStorage: undefined,
  }));
