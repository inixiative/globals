import type { AsyncLocalStorage } from 'node:async_hooks';
import { realmSingleton } from './realmSingleton';

export type SettingValidator = (value: unknown) => void;

export type RegisteredSetting = {
  readonly defaultValue: unknown;
  /** One from each copy of the library that gave one. */
  readonly validators: Set<SettingValidator>;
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

export const engineGlobalsState = realmSingleton(
  '@inixiative/globals/engineGlobals@1',
  (): EngineGlobalsState => ({
    registeredSettings: new Map(),
    appValues: new Map(),
    syncBlock: undefined,
    asyncStorage: undefined,
  }),
);
