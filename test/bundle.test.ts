import { afterEach, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIST = join(import.meta.dir, '../dist');

type Root = typeof import('../src/index');
type Async = typeof import('../src/async');

const esm = (await import(join(DIST, 'index.js'))) as Root;
const esmAsync = (await import(join(DIST, 'async.js'))) as Async;
const cjs = require(join(DIST, 'index.cjs')) as Root;
const cjsAsync = require(join(DIST, 'async.cjs')) as Async;

const register = (copy: Root) =>
  copy.registerEngineGlobals('bundleLib', { idField: 'id' } as object);
const path = 'bundleLib.idField' as never;

afterEach(() => esm.engineGlobals.reset());

describe('built ESM and CJS copies in one realm', () => {
  test('share singletons, registrations, settings and blocks', async () => {
    expect(esm.engineGlobals).not.toBe(cjs.engineGlobals);
    const key = '@inixiative/globals/test-bundle@1';
    expect(cjs.realmSingleton(key, () => new Map())).toBe(esm.realmSingleton(key, () => new Map()));

    register(esm);
    register(cjs);
    esm.engineGlobals.set(path, 'uuid' as never);
    expect(cjs.engineGlobals.get(path)).toBe('uuid' as never);

    esm.engineGlobals.with({ [path]: 'sync' }, () =>
      expect(cjs.engineGlobals.get(path)).toBe('sync' as never),
    );
    await cjs.engineGlobals.withAsync({ [path]: 'async' }, async () => {
      await Promise.resolve();
      expect(esm.engineGlobals.get(path)).toBe('async' as never);
    });
    expect(cjsAsync.engineGlobalsAsyncStorage()).toBe(esmAsync.engineGlobalsAsyncStorage());
  });

  test('the root entry imports no module', () => {
    const transpiler = new Bun.Transpiler({ loader: 'js' });
    for (const file of ['index.js', 'index.cjs'])
      expect(transpiler.scanImports(readFileSync(join(DIST, file), 'utf8'))).toEqual([]);
  });
});

describe('built types', () => {
  test('a browser library extends the settings without Node types', () => {
    const tsc = Bun.spawnSync([
      process.execPath,
      'x',
      'tsc',
      '-p',
      join(import.meta.dir, 'consumer/browser/tsconfig.json'),
    ]);
    expect(tsc.stdout.toString()).toBe('');
    expect(tsc.exitCode).toBe(0);
  }, 30_000);

  test('a server passes the async storage as an AsyncLocalStorage<unknown>', () => {
    const tsc = Bun.spawnSync([
      process.execPath,
      'x',
      'tsc',
      '-p',
      join(import.meta.dir, 'consumer/server/tsconfig.json'),
    ]);
    expect(tsc.stdout.toString()).toBe('');
    expect(tsc.exitCode).toBe(0);
  }, 30_000);
});

describe('a runtime without AsyncLocalStorage', () => {
  test('runs sync blocks and rejects withAsync without running fn', () => {
    const script = `
      process.getBuiltinModule = undefined;
      const { engineGlobals, registerEngineGlobals } = await import(${JSON.stringify(join(DIST, 'index.js'))});
      registerEngineGlobals('browserLib', { mode: 'loose' });
      const inside = engineGlobals.with({ 'browserLib.mode': 'strict' }, () => engineGlobals.get('browserLib.mode'));
      let ran = false;
      const error = await engineGlobals.withAsync({}, async () => { ran = true; }).catch((e) => e.message);
      console.log(JSON.stringify({ inside, ran, error }));
    `;
    const { stdout } = Bun.spawnSync([process.execPath, '-e', script]);
    const { inside, ran, error } = JSON.parse(stdout.toString());
    expect(inside).toBe('strict');
    expect(ran).toBe(false);
    expect(error).toContain('needs AsyncLocalStorage');
  });
});
