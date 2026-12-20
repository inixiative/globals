import { engineGlobalsAsyncStorage } from './engineGlobalsAsyncStorage';
import {
  type EngineGlobalsBlock,
  engineGlobalsState,
  type RegisteredSetting,
} from './engineGlobalsState';
import type {
  EngineGlobalOverrides,
  EngineGlobalPath,
  EngineGlobalValues,
} from './engineGlobalValues';

// A sync block applies only in the async block it opened in: an async block opened inside it is
// further in, and already carries its overrides.
const currentBlock = (): EngineGlobalsBlock | undefined => {
  const { syncBlock, asyncStorage } = engineGlobalsState;
  const asyncBlock = asyncStorage?.getStore();
  if (syncBlock && syncBlock.openedInAsyncBlock === asyncBlock) return syncBlock.overrides;
  return asyncBlock as EngineGlobalsBlock | undefined;
};

const assertOutsideBlock = (operation: string): void => {
  if (currentBlock())
    throw new Error(
      `engineGlobals.${operation}() cannot run inside an engineGlobals block: it changes the settings every caller shares. Pass overrides to with() or withAsync() instead.`,
    );
};

const registeredSettingOrThrow = (path: string): RegisteredSetting => {
  const setting = engineGlobalsState.registeredSettings.get(path);
  if (!setting)
    throw new Error(`engineGlobals has no setting "${path}": no loaded library registers it.`);
  return setting;
};

const stackedBlock = (overrides: EngineGlobalOverrides): EngineGlobalsBlock => {
  const block = new Map(currentBlock());
  for (const [path, value] of Object.entries(overrides)) {
    if (value === undefined) continue;
    for (const validate of registeredSettingOrThrow(path).validators) validate(value);
    block.set(path, value);
  }
  return block;
};

const runInSyncBlock = <Result>(overrides: EngineGlobalsBlock, fn: () => Result): Result => {
  const outerBlock = engineGlobalsState.syncBlock;
  engineGlobalsState.syncBlock = {
    overrides,
    openedInAsyncBlock: engineGlobalsState.asyncStorage?.getStore(),
  };
  try {
    return fn();
  } finally {
    engineGlobalsState.syncBlock = outerBlock;
  }
};

const isThenable = (value: unknown): boolean =>
  typeof (value as { then?: unknown } | null | undefined)?.then === 'function';

/**
 * The settings inixiative libraries share, read and written by path. A read takes the innermost
 * block that sets the path, then the value the app set, then the library's default.
 *
 * `undefined` always means "not set here". Values are held as given, never copied or merged: treat
 * what `get` returns as read-only.
 */
export const engineGlobals = {
  get: <Path extends EngineGlobalPath>(path: Path): EngineGlobalValues[Path] => {
    const setting = registeredSettingOrThrow(path);
    const layer = [currentBlock(), engineGlobalsState.appValues].find(
      (values) => values?.get(path) !== undefined,
    );
    return (layer ? layer.get(path) : setting.defaultValue) as EngineGlobalValues[Path];
  },

  /**
   * Change a setting for the whole realm. Call it at boot; it throws inside a block. A setting whose
   * library has not loaded yet is checked when it registers.
   */
  set: <Path extends EngineGlobalPath>(path: Path, value: EngineGlobalValues[Path]): void => {
    assertOutsideBlock('set');
    if (value !== undefined)
      for (const validate of engineGlobalsState.registeredSettings.get(path)?.validators ?? [])
        validate(value);
    engineGlobalsState.appValues.set(path, value);
  },

  /** Drop every value the app set, back to the defaults. Throws inside a block. */
  reset: (): void => {
    assertOutsideBlock('reset');
    engineGlobalsState.appValues.clear();
  },

  /**
   * Run synchronous `fn` in a block that stacks `overrides` on the blocks around it. Work `fn`
   * only schedules runs outside the block. Throws when `fn` returns a promise.
   */
  with: <Result>(overrides: EngineGlobalOverrides, fn: () => Result): Result => {
    const result = runInSyncBlock(stackedBlock(overrides), fn);
    if (isThenable(result))
      throw new Error(
        'engineGlobals.with() takes a synchronous function, and this one returned a promise. Use engineGlobals.withAsync().',
      );
    return result;
  },

  /**
   * Run `fn` in a block that stacks `overrides` on the blocks around it and follows `fn` across
   * every await. Concurrent blocks do not see each other. Work `fn` starts keeps the block even
   * after `fn` settles. Rejects where the runtime has no `AsyncLocalStorage`, as in browsers.
   */
  withAsync: async <Result>(
    overrides: EngineGlobalOverrides,
    fn: () => PromiseLike<Result>,
  ): Promise<Result> => {
    const block = stackedBlock(overrides);
    // why: a Prisma query only starts when it is awaited, so that has to happen inside the block.
    return engineGlobalsAsyncStorage().run(block, async () => fn());
  },
};
