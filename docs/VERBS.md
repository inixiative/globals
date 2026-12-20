# Verbs

Every operation `@inixiative/globals` performs has one name and one implementation.
`test/verbs.test.ts` fails when a runtime export or an `engineGlobals` method has no row here.

## `@inixiative/globals`

| Name | What it does |
| --- | --- |
| `realmSingleton` | The one value this JavaScript realm holds under a key, made the first time it is asked for. |
| `registerEngineGlobals` | Adds a library's settings, their defaults and their validators to `engineGlobals`. |
| `engineGlobals` | The one settings store the methods below read and write. |
| `engineGlobals.get` | Reads a setting: the innermost block that overrides it, then the value the app set, then the default. Throws when no loaded library registers it. |
| `engineGlobals.set` | Changes a setting for the whole realm, at boot, before or after its library loads. Throws inside a block. |
| `engineGlobals.reset` | Drops every value the app set, back to the defaults. Throws inside a block. |
| `engineGlobals.with` | Runs a synchronous function in a block of overrides. |
| `engineGlobals.withAsync` | Runs an async function in a block of overrides that follows it across awaits. |

## `@inixiative/globals/async`

| Name | What it does |
| --- | --- |
| `engineGlobalsAsyncStorage` | The `AsyncLocalStorage` that carries `withAsync` blocks, for code that re-enters async context. |

## Vocabulary

- **Realm**: one JavaScript global object. A worker, an isolate and a `vm` context are each their own.
- **Key**: names a realm singleton.
- **Block**: the overrides in effect while a `with` or `withAsync` function runs. Blocks stack: each
  inherits the ones around it, and the innermost wins for a setting it overrides.
- **Override**: the value a block gives a setting.
- **Default**: the value a library registers for a setting.
- **Setting**: one entry in `engineGlobals`, named by its path, `<namespace>.<name>`. Each library
  uses its own namespace.
