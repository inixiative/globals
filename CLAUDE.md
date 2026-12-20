# globals: agent guide

Two primitives, `realmSingleton` and `engineGlobals`. Read `README.md` for behavior and
`docs/VERBS.md` for names.

- **It knows no library.** A setting's default, validation and meaning belong to the library that
  registers it. Never special-case a path or a kind of value here.
- **Reads are layered, never merged:** block, then the value the app set, then the default. Copying or merging state on
  `with` is what made json-rules lose registrations and break handle identity.
- **`with` stays off `AsyncLocalStorage`.** Through it, work a sync block only schedules would
  inherit the block. It records the async block it opened in, so another async
  block entered inside it wins.
- **The root entry imports no Node module and needs no Node types**, because browser libraries load
  it. Node types belong in `/async`.
- **Raise the `@1` in `src/engineGlobalsState.ts`** when the state's shape or behavior changes: every
  installed copy shares that object.

Verification: `bun run check`.
