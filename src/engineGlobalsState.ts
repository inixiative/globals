import type { AsyncLocalStorage } from 'node:async_hooks';
import { realmSingleton } from './realmSingleton';

export type SettingValidator = (value: unknown) => void;

/** Every override in effect inside a block: its own over the ones it inherited. */
export type EngineGlobalsBlock = ReadonlyMap<string, unknown>;

type EngineGlobalsState = {
  readonly defaults: Map<string, unknown>;
  readonly validators: Map<string, SettingValidator>;
  readonly settings: Map<string, unknown>;
  syncBlock: EngineGlobalsBlock | undefined;
  asyncStorage: AsyncLocalStorage<unknown> | undefined;
};

export const engineGlobalsState = (): EngineGlobalsState =>
  realmSingleton('@inixiative/globals/engineGlobals@1', () => ({
    defaults: new Map(),
    validators: new Map(),
    settings: new Map(),
    syncBlock: undefined,
    asyncStorage: undefined,
  }));
