import { dequal } from 'dequal';
import { engineGlobalsState, type SettingValidator } from './engineGlobalsState';
import type { EngineGlobalPath, EngineGlobalValues } from './engineGlobalValues';
import { validateSetting } from './validateSetting';

type NamespaceOf<Path> = Path extends `${infer Namespace}.${string}` ? Namespace : never;

/** The first segment of every declared path. */
export type EngineGlobalNamespace = NamespaceOf<EngineGlobalPath>;

/** A namespace's settings and their defaults, by name. */
export type EngineGlobalDefaults<Namespace extends string> = {
  [Path in EngineGlobalPath as Path extends `${Namespace}.${infer Name}`
    ? Name
    : never]: EngineGlobalValues[Path];
};

export type EngineGlobalValidators<Namespace extends string> = {
  [Name in keyof EngineGlobalDefaults<Namespace>]?: SettingValidator;
};

/**
 * Add a library's settings to `engineGlobals`, under its own namespace. Call it in the module that
 * reads them. A validator throws on a value its setting cannot take; `set`, `with` and `withAsync`
 * run it, and registering runs it on a value the app set before the library loaded.
 *
 * Defaults are plain data, or `undefined` for a setting with none. A second copy of the library may
 * register too: settings the first copy lacks are added, the first copy's validators stay, and a
 * different default for the same setting throws.
 */
export const registerEngineGlobals = <Namespace extends EngineGlobalNamespace>(
  namespace: Namespace,
  defaults: EngineGlobalDefaults<Namespace>,
  validators: EngineGlobalValidators<Namespace> = {},
): void => {
  const { registeredSettings, appValues } = engineGlobalsState();
  for (const [name, defaultValue] of Object.entries(defaults)) {
    const path = `${namespace}.${name}`;
    const existing = registeredSettings.get(path);
    if (existing && dequal(existing.defaultValue, defaultValue)) continue;
    if (existing)
      throw new Error(
        `engineGlobals setting "${path}" is already registered with another default.`,
      );

    const validate = (validators as Record<string, SettingValidator | undefined>)[name];
    registeredSettings.set(path, { defaultValue, validate });
    validateSetting(path, appValues.get(path));
  }
};
