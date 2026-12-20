/**
 * Every setting in `engineGlobals` and the value it holds. Empty here: a library adds its own
 * paths by module augmentation, so installing it extends the paths `engineGlobals` accepts.
 *
 * ```ts
 * declare module '@inixiative/globals' {
 *   interface EngineGlobalValues { 'permissions.idField': string }
 * }
 * ```
 */
// biome-ignore lint/suspicious/noEmptyInterface: libraries fill it by declaration merging
export interface EngineGlobalValues {}

export type EngineGlobalPath = keyof EngineGlobalValues;

/** Overrides for one block, by path. A path that is missing or `undefined` is inherited. */
export type EngineGlobalOverrides = {
  [Path in EngineGlobalPath]?: EngineGlobalValues[Path] | undefined;
};
