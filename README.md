# @inixiative/globals

> One of the [inixiative](https://www.inixiative.com) building blocks.

Two small primitives for libraries that need realm-wide state:

- **Realm singletons**: one value per JavaScript realm, shared by duplicate installs and by the ESM and CJS copies of a package.
- **Engine globals**: one settings store that every library extends with its own settings, read through blocks that stack, sync or async.

It has no runtime dependencies, and the root entry runs in browsers.

## Realm singletons

Module-level state is per copy of a module. Install a package twice, or load it once with `import` and once with `require`, and each copy has its own registry. `realmSingleton` gives them the same one:

```ts
import { realmSingleton } from '@inixiative/globals';

const specs = realmSingleton('@acme/schema/specs@1', () => new WeakMap<object, Spec>());
```

`init` runs once. If it throws, nothing is held and the next call tries again. The value cannot be replaced afterwards.

Write keys as `@scope/package/name@version`. Raise the version when the value's shape or behavior changes, so that an older copy of your package cannot read a value it does not understand.

## Engine globals

### Add your library's settings

Declare the paths and register their defaults in the module that reads them:

```ts
// src/engineGlobals.ts
import { type EngineGlobalDefaults, engineGlobals, registerEngineGlobals } from '@inixiative/globals';

declare module '@inixiative/globals' {
  interface EngineGlobalValues {
    'search.caseInsensitive': boolean;
    'search.limit': number;
  }
}

// Export this from your package's entry, so a bundled .d.ts keeps the declaration above.
export type SearchEngineGlobals = EngineGlobalDefaults<'search'>;

registerEngineGlobals(
  'search',
  { caseInsensitive: true, limit: 20 },
  {
    limit: (value) => {
      if (!Number.isInteger(value)) throw new Error('search.limit must be an integer');
    },
  },
);

export const searchLimit = (): number => engineGlobals.get('search.limit');
```

Installing your library now extends the paths `engineGlobals` accepts, in the types and in the store. Declare `@inixiative/globals` as a **peer dependency**: TypeScript merges the declarations only when every library resolves the same copy. Ship types for both ESM and CommonJS, because TypeScript keeps the two apart.

Defaults are plain data. Give `undefined` to a setting that has none, such as a runtime handle the app supplies.

Validators are optional. They run on every `set`, `with` and `withAsync`, and on a value the app set before your library loaded.

### Use them in an app

```ts
engineGlobals.set('search.limit', 50); // at boot, for the whole realm
engineGlobals.get('search.limit');
engineGlobals.reset(); // back to the defaults, for tests
```

### Blocks

A block overrides settings while a function runs:

```ts
engineGlobals.with({ 'search.limit': 5 }, () => search(query));

await engineGlobals.withAsync({ 'search.limit': 5 }, async () => {
  const query = await loadQuery();
  return search(query);
});
```

Blocks stack. Each one inherits from the blocks around it, and the innermost wins for a setting it overrides:

```
default  <-  set  <-  withAsync { 'search.limit': 5 }  <-  with { 'search.caseInsensitive': false }

inside the innermost block: limit = 5 (inherited), caseInsensitive = false
```

| | `with` | `withAsync` |
| --- | --- | --- |
| Takes | a synchronous function; throws when it returns a promise | an async function |
| Reaches | what runs before the function returns, not work it only schedules | everything the function starts, across awaits, even after it settles |
| Concurrent calls | cannot overlap | do not see each other |
| Runs in | any runtime | Node 20.16+ / 22.3+, Bun, Deno and other runtimes with `process.getBuiltinModule`; rejects in browsers |

- A path that is missing or `undefined` in the overrides is inherited. `null` is a value.
- `set` and `reset` throw inside a block, because they change what every other caller reads.
- Values are held as given, never copied or merged. Treat what `get` returns as read-only.
- `get`, `with` and `withAsync` throw for a path no loaded library registers. `set` accepts one, so an app can configure a library before importing it.

### Carry a block across lost async context

Some callbacks, such as Prisma query extensions, run where `AsyncLocalStorage` context has not survived. Capture the store's value while the `withAsync` block is in effect, and re-enter it in the callback:

```ts
import { engineGlobalsAsyncStorage } from '@inixiative/globals/async';

const storage = engineGlobalsAsyncStorage();
const block = storage.getStore();
onCallback(() => storage.run(block, handler));
```

### Two copies of one library

Both may register. The second adds any settings the first lacks, and the validators of both run. A block that is already open when the second copy loads is not checked again. A different default for the same setting throws, because the two copies would disagree about what the app gets.

## When to use a global

Use engine globals for realm-wide settings that an app sets at boot. Anything that belongs to one client, connection, tenant or request is an option on that instance or call.

[docs/VERBS.md](docs/VERBS.md) lists every operation.

## License

MIT
