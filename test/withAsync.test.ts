import { afterEach, describe, expect, test } from 'bun:test';
import { AsyncLocalStorage } from 'node:async_hooks';
import { engineGlobalsAsyncStorage } from '../src/async';
import { engineGlobals, registerEngineGlobals } from '../src/index';
import './testLib';

afterEach(() => engineGlobals.reset());

const idField = () => engineGlobals.get('testLib.idField');
const settings = () => [idField(), engineGlobals.get('testLib.mode')];
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 1));

describe('engineGlobals.withAsync', () => {
  test('holds across awaits, ends with fn, and returns its result', async () => {
    const result = await engineGlobals.withAsync({ 'testLib.idField': 'uuid' }, async () => {
      const before = idField();
      await tick();
      return [before, idField()];
    });
    expect(result).toEqual(['uuid', 'uuid']);
    expect(idField()).toBe('id');
  });

  test('keeps concurrent blocks apart', async () => {
    const read = (value: string) =>
      engineGlobals.withAsync({ 'testLib.idField': value }, async () => {
        await tick();
        return idField();
      });
    expect(await Promise.all([read('a'), read('b'), tick().then(idField)])).toEqual([
      'a',
      'b',
      'id',
    ]);
  });

  test('stacks with sync and async blocks on both sides', async () => {
    await engineGlobals.withAsync({ 'testLib.mode': 'strict' }, async () => {
      await engineGlobals.withAsync({ 'testLib.idField': 'uuid' }, async () => {
        await tick();
        expect(settings()).toEqual(['uuid', 'strict']);
        engineGlobals.with({ 'testLib.mode': 'loose' }, () =>
          expect(settings()).toEqual(['uuid', 'loose']),
        );
        expect(settings()).toEqual(['uuid', 'strict']);
      });
      expect(settings()).toEqual(['id', 'strict']);
    });
  });

  test('started inside a sync block, inherits it and outlives it', async () => {
    let started: Promise<string[][]> | undefined;
    engineGlobals.with({ 'testLib.idField': 'uuid', 'testLib.mode': 'strict' }, () => {
      started = engineGlobals.withAsync({ 'testLib.mode': 'loose' }, async () => {
        const before = settings();
        await tick();
        return [before, settings()];
      });
      expect(settings()).toEqual(['uuid', 'strict']);
    });
    expect(settings()).toEqual(['id', 'loose']);
    expect(await started).toEqual([
      ['uuid', 'loose'],
      ['uuid', 'loose'],
    ]);
  });

  test('a sync block does not leak into the async block’s scheduled work', async () => {
    const seen = await engineGlobals.withAsync({ 'testLib.idField': 'outer' }, async () => {
      let scheduled: Promise<string> | undefined;
      engineGlobals.with({ 'testLib.idField': 'inner' }, () => {
        scheduled = new Promise((resolve) => queueMicrotask(() => resolve(idField())));
      });
      return scheduled;
    });
    expect(seen).toBe('outer');
  });

  test('set from outside is visible inside, unless the block overrides it', async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const read = engineGlobals.withAsync({ 'testLib.mode': 'strict' }, async () => {
      await gate;
      return settings();
    });
    engineGlobals.set('testLib.idField', 'uuid');
    engineGlobals.set('testLib.mode', 'loose');
    release();
    expect(await read).toEqual(['uuid', 'strict']);
  });

  test('rejects on an invalid override or a throw, and ends the block', async () => {
    await expect(
      engineGlobals.withAsync({ 'testLib.mode': 'other' as 'strict' }, async () => {}),
    ).rejects.toThrow(/loose or strict/);
    await expect(
      engineGlobals.withAsync({ 'testLib.idField': 'uuid' }, () => {
        throw new Error('failed');
      }),
    ).rejects.toThrow('failed');
    expect(idField()).toBe('id');
  });

  test('refuses set inside, and lets a library register inside', async () => {
    await engineGlobals.withAsync({}, async () => {
      await tick();
      expect(() => engineGlobals.set('testLib.idField', 'uuid')).toThrow(/inside/);
      registerEngineGlobals('asyncLib', { mode: 'loose' } as object);
    });
    expect(engineGlobals.get('asyncLib.mode' as 'lateLib.mode')).toBe('loose');
  });
});

describe('engineGlobalsAsyncStorage', () => {
  test('carries a block to work that runs outside its async context', async () => {
    const storage = engineGlobalsAsyncStorage();
    expect(storage).toBeInstanceOf(AsyncLocalStorage);
    const captured = await engineGlobals.withAsync({ 'testLib.idField': 'uuid' }, async () =>
      storage.getStore(),
    );
    expect(idField()).toBe('id');
    expect(storage.run(captured, idField)).toBe('uuid');
    expect(storage.run(undefined, idField)).toBe('id');
  });
});
