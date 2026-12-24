# @inixiative/globals

> One of the [inixiative](https://www.inixiative.com) building blocks. Stop rediscovering what you need to build. See [all the projects](https://github.com/inixiative).

**Typed, realm-wide singletons and layered engine globals for TypeScript libraries: one settings store extended by module augmentation, with stacking sync and async override blocks, zero runtime dependencies, and a browser-safe root entry.**

Module-level state splits across duplicate installs or mixed `import`/`require` loads, in-place config mutation leaks across concurrent requests, and cloning config objects per call breaks runtime handle identity. `@inixiative/globals` avoids all three with two primitives: `realmSingleton` and `engineGlobals`.

## Install

```bash
bun add @inixiative/globals
# or
npm install @inixiative/globals
```

Libraries that register settings should list `@inixiative/globals` under `peerDependencies` so every package resolves the same copy and TypeScript merges all `EngineGlobalValues` declarations into one type.

## Two primitives

| Primitive | Purpose |
| --- | --- |
| [`realmSingleton`](#realm-singletons) | One value per JavaScript realm (one global object: the main thread, a worker, an isolate, or a `vm` context each have their own) across duplicate installs and ESM/CJS copies. |
| [`engineGlobals`](#author-a-library-that-registers-settings) | One typed settings store extended by libraries, with stacking [`with` and `withAsync` blocks](#scoped-sync-and-async-blocks) and an optional [`AsyncLocalStorage` hook](#re-enter-lost-async-context). |

## Author a library that registers settings

A library extends `EngineGlobalValues` through TypeScript module augmentation and calls `registerEngineGlobals` in the module that reads those settings:

```ts
// search.ts
import {
  type EngineGlobalDefaults,
  engineGlobals,
  registerEngineGlobals,
} from '@inixiative/globals';

declare module '@inixiative/globals' {
  interface EngineGlobalValues {
    'search.caseInsensitive': boolean;
    'search.limit': number;
  }
}

// Re-export from your package entry so bundled .d.ts files preserve the augmentation above.
export type SearchEngineGlobals = EngineGlobalDefaults<'search'>;

registerEngineGlobals(
  'search',
  { caseInsensitive: true, limit: 20 },
  {
    limit: (value) => {
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
        throw new Error('search.limit must be a positive integer');
      }
    },
  },
);

export const searchLimit = (): number => engineGlobals.get('search.limit');
```

- **Flat `<namespace>.<name>` paths:** The first dot-separated segment is the library's namespace. Multi-segment names after the namespace (such as `'search.filter.fuzzy'`) are valid and registered under `'search'` as `{ 'filter.fuzzy': ... }`.
- **Plain defaults or `undefined`:** Give `undefined` to a setting with no default, such as an optional runtime handle supplied by the application.
- **Validation on every write:** Optional validators run on `set`, `with`, `withAsync`, and retroactively during `registerEngineGlobals` if the application called `set` before the library loaded.
- **Duplicate library copies:** A second copy of the same library may register as well. It adds any settings the first copy lacked, and validators from both copies run on future writes (already-open blocks are not re-checked). Registering a different default for the same path throws.
- **Dual ESM and CJS types:** Ship both `.d.ts` and `.d.cts` declarations from your library, because CommonJS consumers resolve the `require` condition's `.d.cts` types and an augmentation emitted only in `.d.ts` does not reach them.

## Configure at boot and reset in tests

Once a library is loaded, its paths autocomplete and typecheck on `engineGlobals`:

```ts
import './search';
import { engineGlobals } from '@inixiative/globals';

engineGlobals.set('search.limit', 50);
engineGlobals.get('search.limit'); // 50

engineGlobals.reset();
engineGlobals.get('search.limit'); // 20 (library default)
```

- **Pre-load configuration:** `set` accepts paths whose library has not loaded yet so an app can configure everything at boot. `get` throws for any path no loaded library registers.
- **Reference identity preserved:** Values are held as given, never cloned or deep-merged. Runtime handles keep their exact reference identity; treat objects returned by `get` as read-only.
- **Clearing boot overrides:** `reset()` clears every app-set value while keeping all library registrations intact. Passing `undefined` to `set` clears one path back to its library default (bypassing validators); that call typechecks only when the setting's declared type includes `undefined` (otherwise a cast is required).

## Scoped sync and async blocks

Use `engineGlobals.with` for synchronous overrides and `engineGlobals.withAsync` for overrides that follow an async task across awaits without leaking into concurrent requests:

```ts
import './search';
import { engineGlobals } from '@inixiative/globals';

// Synchronous block: active until the callback returns or throws
const previewLimit = engineGlobals.with({ 'search.limit': 5 }, () => {
  return engineGlobals.get('search.limit'); // 5
});

// Concurrent async blocks stay isolated through AsyncLocalStorage
const [limitA, limitB] = await Promise.all([
  engineGlobals.withAsync({ 'search.limit': 5 }, async () => {
    await Promise.resolve();
    return engineGlobals.get('search.limit'); // 5
  }),
  engineGlobals.withAsync({ 'search.limit': 100 }, async () => {
    await Promise.resolve();
    return engineGlobals.get('search.limit'); // 100
  }),
]);

// Blocks stack: innermost wins per path, omitted or undefined paths inherit
const stacked = await engineGlobals.withAsync({ 'search.limit': 5 }, async () => {
  return engineGlobals.with(
    { 'search.caseInsensitive': false, 'search.limit': undefined },
    () => ({
      limit: engineGlobals.get('search.limit'), // 5 (inherited from withAsync)
      caseInsensitive: engineGlobals.get('search.caseInsensitive'), // false (from with)
    }),
  );
});
```

Reads resolve one path at a time from innermost to outermost:

```text
read order: with { 'search.caseInsensitive': false } -> withAsync { 'search.limit': 5 } -> set -> default
```

| Property | `engineGlobals.with` | `engineGlobals.withAsync` |
| --- | --- | --- |
| Callback | Synchronous function; throws if it returns a promise or thenable | A function returning a promise or a lazy thenable (awaited inside the block) |
| Propagation | Runs only until the callback returns; scheduled microtasks and timers do not inherit it | Follows every `await` and work spawned inside the callback, even after it settles |
| Concurrent calls | No concurrency; blocks nest | Isolated per call; concurrent blocks never see each other |
| Runtime support | Any JavaScript runtime, including browsers | Node 20.16+ / 22.3+, Bun, and other runtimes providing `process.getBuiltinModule('node:async_hooks')`; rejects in browsers without running `fn` |

- **Omitted or `undefined` inherits:** Passing `undefined` in an override object is ignored (neither stored nor checked for registration) and falls through to the outer block, app value, or default. `null` is stored as a concrete override value.
- **Unregistered paths and realm mutations refused:** `with` throws and `withAsync` rejects for any non-`undefined` override on a path no loaded library registers. Calling `set` or `reset` inside an active `with` or `withAsync` block throws, because both mutate state shared by every other caller.
- **Sync and async nesting:** A `withAsync` call started inside a `with` block inherits the sync overrides and keeps them across awaits after the sync block exits. A `with` block opened inside a `withAsync` block overrides only synchronous reads until it returns.
- **Lazy thenables:** `withAsync` awaits `fn()` inside the `AsyncLocalStorage` `run` callback, so lazy thenables (such as Prisma queries that begin executing only when awaited) start inside the block.

## Re-enter lost async context

Code that runs a callback outside the async chain that started it (such as a queue, pool, or event emitter that invokes it on another turn) loses the active `withAsync` block. Import `engineGlobalsAsyncStorage` from the server-only `@inixiative/globals/async` subpath to capture the store and re-enter it:

```ts
import './search';
import { engineGlobals } from '@inixiative/globals';
import { engineGlobalsAsyncStorage } from '@inixiative/globals/async';

const storage = engineGlobalsAsyncStorage();

const capturedBlock = await engineGlobals.withAsync({ 'search.limit': 5 }, async () => {
  return storage.getStore();
});

// Outside the block, reads see the outer value (20); storage.run restores the captured block
const restoredLimit = storage.run(capturedBlock, () => engineGlobals.get('search.limit')); // 5
```

The root entry loads `node:async_hooks` through `process.getBuiltinModule` at runtime, so `dist/index.js` imports no Node module. Keeping `engineGlobalsAsyncStorage` under `@inixiative/globals/async` keeps the `AsyncLocalStorage` type out of `dist/index.d.ts`, so browser builds need no `@types/node`.

## Realm singletons

When a library holds an internal cache, brand `WeakMap`, or sentinel table in a module variable, duplicate installs or mixed ESM/CJS imports create two separate maps and break identity checks. `realmSingleton` attaches one non-enumerable, non-writable `Symbol.for(key)` property to `globalThis`:

```ts
import { realmSingleton } from '@inixiative/globals';

type IndexCache = WeakMap<object, readonly string[]>;

const searchIndexes = realmSingleton<IndexCache>(
  '@acme/search/indexes@1',
  () => new WeakMap(),
);

const sameCache = realmSingleton<IndexCache>(
  '@acme/search/indexes@1',
  () => new WeakMap(),
);
// sameCache === searchIndexes is true across duplicate installs and ESM/CJS loads
```

- **`init` runs once per key:** Even if `init` returns `undefined`, that result is stored and `init` does not run again. If `init` throws, nothing is stored and the next call retries.
- **Version every key:** Format keys as `@scope/package/name@version` and increment the version whenever the value's shape or contract changes so older copies never read an incompatible object.
- **Realm boundary:** Workers, isolates, and `vm` contexts each hold their own value.

## How it composes across inixiative packages

`@inixiative/json-rules`, `@inixiative/permissions`, `@inixiative/prisma-ddl`, and `@inixiative/rules-builder` list `@inixiative/globals` under `peerDependencies` so each registers its own settings through one shared store and a package can override another's setting without importing its internals. `@inixiative/prisma-raw-where` lists it under `dependencies` and uses `realmSingleton` only:

- [`@inixiative/json-rules`](https://github.com/inixiative/json-rules) registers `jsonRules.string.caseInsensitive`, `jsonRules.string.fuzzy`, `jsonRules.prismaOptions.datasource.provider`, `jsonRules.prismaOptions.anyNull`, `jsonRules.prismaOptions.rawWhere`, `jsonRules.sql.dialect`, and `jsonRules.clock.finestUnit`, and shares its compiled plan sentinel `WeakMap` via `realmSingleton('@inixiative/json-rules/emittedSentinels@1', ...)`.
- [`@inixiative/permissions`](https://github.com/inixiative/permissions) registers `permissions.idField` (`'id'` by default) and wraps its authorization walker, admitted-record reflection, and pseudo-record checks in `engineGlobals.with({ 'jsonRules.string.caseInsensitive': false, 'jsonRules.string.fuzzy': false }, fn)` so exact string matching holds even when an app enables case-insensitive or fuzzy filtering globally.
- [`@inixiative/prisma-ddl`](https://github.com/inixiative/prisma-ddl) registers `prismaDdl.concurrentIndexes` (`false`) and `prismaDdl.stagedCheckValidation` (`true`) so PostgreSQL index and constraint defaults live in the same boot file.
- [`@inixiative/rules-builder`](https://github.com/inixiative/rules-builder) registers `rulesBuilder.filter.caseInsensitive` (`true`) and `rulesBuilder.filter.fuzzy` (`{ maxRatio: 0.2, maxDistance: 1 }`) for client-side filter defaults.
- [`@inixiative/prisma-raw-where`](https://github.com/inixiative/prisma-raw-where) shares client brand and SQL leaf `WeakMap` registries through `realmSingleton` (`@inixiative/prisma-raw-where/clientBrands@1`, `@inixiative/prisma-raw-where/leaves@1`) so ESM and CJS copies recognize the same branded Prisma clients.

```ts
import '@inixiative/json-rules';
import '@inixiative/permissions';
import '@inixiative/prisma-ddl';
import { engineGlobals } from '@inixiative/globals';

// Boot configuration across all three packages in one place
engineGlobals.set('jsonRules.string.caseInsensitive', true);
engineGlobals.set('jsonRules.prismaOptions.datasource.provider', 'mysql');
engineGlobals.set('permissions.idField', 'uuid');
engineGlobals.set('prismaDdl.concurrentIndexes', true);

// @inixiative/permissions isolates exact string checks without changing app defaults
const insideAuthCheck = engineGlobals.with(
  { 'jsonRules.string.caseInsensitive': false, 'jsonRules.string.fuzzy': false },
  () => ({
    caseInsensitive: engineGlobals.get('jsonRules.string.caseInsensitive'), // false
    idField: engineGlobals.get('permissions.idField'), // 'uuid' (inherited)
  }),
);
```

## Exports

### `@inixiative/globals`

| Export | Kind | Description |
| --- | --- | --- |
| `realmSingleton` | Function | Returns the single value held in this JavaScript realm under `key`, calling `init` once. |
| `registerEngineGlobals` | Function | Registers a namespace's default values and optional validators in `engineGlobals`. |
| `engineGlobals` | Object | Store with `get`, `set`, `reset`, `with`, and `withAsync`. |
| `EngineGlobalValues` | Interface | Augmentation target mapping `<namespace>.<name>` paths to value types. |
| `EngineGlobalPath` | Type | Union of all declared keys in `EngineGlobalValues`. |
| `EngineGlobalOverrides` | Type | Partial map of `EngineGlobalPath` to override values (`undefined` inherits). |
| `EngineGlobalNamespace` | Type | Union of first dot-separated segments across `EngineGlobalPath`. |
| `EngineGlobalDefaults<Namespace>` | Type | Object type mapping a namespace's local setting names to their value types. |
| `EngineGlobalValidators<Namespace>` | Type | Optional per-setting `(value: unknown) => void` validator map for a namespace. |

### `@inixiative/globals/async`

| Export | Kind | Description |
| --- | --- | --- |
| `engineGlobalsAsyncStorage` | Function | Returns the `AsyncLocalStorage<unknown>` backing `engineGlobals.withAsync`. |

## When to use a global

Use `engineGlobals` for realm-wide defaults configured at boot and narrow scoped overrides around an operation. Settings tied to a single database client, HTTP connection, tenant, or request belong as explicit options on that instance or function call.

**Footprint (`v0.1.1`):** 280 lines (11.3 KB) of production TypeScript across 7 files in `src/`; 509 lines (20.0 KB) of TypeScript under `test/` (38 tests, 84 `expect()` calls across 5 test files); 5.6 KB minified ESM root bundle (`dist/index.js`) and 696 B async bundle (`dist/async.js`) with zero runtime dependencies.

## Documentation

- [Verb catalog (`docs/VERBS.md`)](./docs/VERBS.md): every runtime export and `engineGlobals` method (enforced by `test/verbs.test.ts`), plus the vocabulary.

## Contributing

Contributions are welcome. Read the [contributing guide](https://github.com/inixiative/.github/blob/main/CONTRIBUTING.md) before you open a pull request. Aron Greenspan and the inixiative project own inixiative. You keep ownership of what you contribute and give them full rights to use it under the contributor agreement.

## License

MIT
