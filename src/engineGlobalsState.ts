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
  readonly registered: Map<string, RegisteredSetting>;
  readonly settings: Map<string, unknown>;
  /** The running `with` block, and the async block it opened in. */
  syncBlock: { readonly block: EngineGlobalsBlock; readonly openedIn: unknown } | undefined;
  asyncStorage: AsyncLocalStorage<unknown> | undefined;
};

export const engineGlobalsState = (): EngineGlobalsState =>
  realmSingleton('@inixiative/globals/engineGlobals@1', () => ({
    registered: new Map(),
    settings: new Map(),
    syncBlock: undefined,
    asyncStorage: undefined,
  }));
