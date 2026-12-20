import { isEqual } from 'lodash-es';
import { engineGlobalsState, type SettingValidator } from './engineGlobalsState';
import type { EngineGlobalPath, EngineGlobalValues } from './engineGlobalValues';

/** A namespace's settings and their defaults, by path relative to the namespace. */
export type EngineGlobalDefaults<Namespace extends string> = {
  [Path in EngineGlobalPath as Path extends `${Namespace}.${infer Setting}`
    ? Setting
    : never]: EngineGlobalValues[Path];
};

export type EngineGlobalValidators<Namespace extends string> = {
  [Setting in keyof EngineGlobalDefaults<Namespace>]?: SettingValidator;
};

/**
 * Add a library's settings to `engineGlobals`, under its own namespace. Call it in the module that
 * reads them. A validator throws on a value its setting cannot take; `set`, `with` and `withAsync`
 * run it, and registering runs it on a value the app set before the library loaded.
 *
 * A second copy of the library may register too: settings the first copy lacks are added, and a
 * different default for the same setting throws.
 */
export const registerEngineGlobals = <Namespace extends string>(
  namespace: Namespace,
  defaults: EngineGlobalDefaults<Namespace>,
  validators: EngineGlobalValidators<Namespace> = {},
): void => {
  if (!namespace || namespace.includes('.'))
    throw new Error(`engineGlobals namespace "${namespace}" must be one segment, without dots.`);

  const state = engineGlobalsState();
  const added = Object.entries<unknown>(defaults)
    .map(([setting, value]) => ({
      path: `${namespace}.${setting}`,
      value,
      validate: (validators as Record<string, SettingValidator | undefined>)[setting],
    }))
    .filter(({ path, value }) => {
      if (!state.defaults.has(path)) return true;
      if (isEqual(state.defaults.get(path), value)) return false;
      throw new Error(
        `engineGlobals setting "${path}" is already registered with another default.`,
      );
    });

  for (const { path, validate } of added) {
    const value = state.settings.get(path);
    if (value !== undefined) validate?.(value);
  }

  for (const { path, value, validate } of added) {
    state.defaults.set(path, value);
    if (validate) state.validators.set(path, validate);
  }
};
