import { describe, expect, test } from 'bun:test';
import { realmSingleton } from '../src/index';

describe('realmSingleton', () => {
  test('runs init once per key and returns the same value after', () => {
    let runs = 0;
    const init = () => ({ run: ++runs });
    const first = realmSingleton('@inixiative/globals/test-once@1', init);
    expect(realmSingleton('@inixiative/globals/test-once@1', init)).toBe(first);
    expect(runs).toBe(1);
  });

  test('keeps a value of undefined instead of running init again', () => {
    let runs = 0;
    const init = () => {
      runs += 1;
      return undefined;
    };
    realmSingleton('@inixiative/globals/test-undefined@1', init);
    realmSingleton('@inixiative/globals/test-undefined@1', init);
    expect(runs).toBe(1);
  });

  test('holds each version of a key apart', () => {
    const first = realmSingleton('@inixiative/globals/test-version@1', () => new WeakMap());
    expect(realmSingleton('@inixiative/globals/test-version@2', () => new WeakMap())).not.toBe(
      first,
    );
  });

  test('holds nothing when init throws', () => {
    const key = '@inixiative/globals/test-throws@1';
    expect(() =>
      realmSingleton(key, () => {
        throw new Error('not ready');
      }),
    ).toThrow('not ready');
    expect(realmSingleton(key, () => 'ready')).toBe('ready');
  });

  test('cannot be replaced from outside and is not enumerable', () => {
    const key = '@inixiative/globals/test-fixed@1';
    realmSingleton(key, () => 'held');
    expect(() => Object.assign(globalThis, { [Symbol.for(key)]: 'other' })).toThrow(TypeError);
    expect(realmSingleton(key, () => 'other')).toBe('held');
    expect(Object.prototype.propertyIsEnumerable.call(globalThis, Symbol.for(key))).toBe(false);
  });
});
