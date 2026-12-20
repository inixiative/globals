import { afterEach, describe, expect, test } from 'bun:test';
import { engineGlobals, registerEngineGlobals } from '../src/index';
import './testLib';

afterEach(() => engineGlobals.reset());

const settings = () => [engineGlobals.get('testLib.idField'), engineGlobals.get('testLib.mode')];

describe('registerEngineGlobals', () => {
  test('adds settings that read their defaults and take set', () => {
    expect(settings()).toEqual(['id', 'loose']);
    engineGlobals.set('testLib.idField', 'uuid');
    expect(settings()).toEqual(['uuid', 'loose']);
  });

  test('keeps a value the app set before the library loaded', () => {
    engineGlobals.set('lateLib.mode', 'strict');
    expect(() => engineGlobals.get('lateLib.mode')).toThrow(/no loaded library registers it/);
    registerEngineGlobals('lateLib', { mode: 'loose' });
    expect(engineGlobals.get('lateLib.mode')).toBe('strict');
    engineGlobals.reset();
    expect(engineGlobals.get('lateLib.mode')).toBe('loose');
  });

  test('refuses an invalid value the app set before the library loaded', () => {
    engineGlobals.set('invalidLib.size', 'huge' as never);
    const size = (value: unknown) => {
      if (typeof value !== 'number') throw new Error('size is a number');
    };
    const register = () => registerEngineGlobals('invalidLib', { size: 1 }, { size });
    expect(register).toThrow('size is a number');
    expect(register).toThrow('size is a number');
    expect(() => engineGlobals.get('invalidLib.size')).toThrow(/no loaded library/);
    engineGlobals.reset();
    register();
    expect(engineGlobals.get('invalidLib.size')).toBe(1);
  });

  test('lets a newer copy add settings, and refuses a different default', () => {
    registerEngineGlobals('growingLib', { first: 1 } as never);
    registerEngineGlobals('growingLib', { first: 1, second: 2 });
    expect(engineGlobals.get('growingLib.second')).toBe(2);
    expect(() => registerEngineGlobals('growingLib', { first: 9, second: 2 })).toThrow(
      /"growingLib.first" is already registered with another default/,
    );
  });

  test('runs the validators of every copy', () => {
    const below = (limit: number) => (value: unknown) => {
      if (Number(value) >= limit) throw new Error(`must be below ${limit}`);
    };
    registerEngineGlobals('copiedLib', { size: 1 });
    registerEngineGlobals('copiedLib', { size: 1 }, { size: below(10) });
    registerEngineGlobals('copiedLib', { size: 1 }, { size: below(5) });
    expect(() => engineGlobals.set('copiedLib.size', 20)).toThrow('below 10');
    expect(() => engineGlobals.with({ 'copiedLib.size': 7 }, () => {})).toThrow('below 5');
    engineGlobals.set('copiedLib.size', 4);
    expect(() => registerEngineGlobals('copiedLib', { size: 1 }, { size: below(3) })).toThrow(
      'below 3',
    );
  });

  test('keeps the defaults of a library that registers inside a block', () => {
    engineGlobals.with({ 'testLib.idField': 'uuid' }, () =>
      registerEngineGlobals('blockLib', { mode: 'loose' }),
    );
    expect(engineGlobals.get('blockLib.mode')).toBe('loose');
  });
});

describe('engineGlobals.set', () => {
  test('runs the setting’s validator and keeps the old value when it throws', () => {
    expect(() => engineGlobals.set('testLib.mode', 'other' as 'strict')).toThrow(/loose or strict/);
    expect(engineGlobals.get('testLib.mode')).toBe('loose');
  });

  test('holds a runtime handle as given, and null as a value', () => {
    const handle = { nested: { live: true } };
    engineGlobals.set('testLib.handle', handle);
    expect(engineGlobals.get('testLib.handle')).toBe(handle);
    engineGlobals.with({ 'testLib.handle': null }, () =>
      expect(engineGlobals.get('testLib.handle')).toBeNull(),
    );
  });

  test('undefined takes the setting back to its default, past the validator', () => {
    engineGlobals.set('testLib.mode', 'strict');
    engineGlobals.set('testLib.mode', undefined as never);
    expect(engineGlobals.get('testLib.mode')).toBe('loose');
  });

  test('throws inside a block, and so does reset', () => {
    engineGlobals.with({}, () => {
      expect(() => engineGlobals.set('testLib.idField', 'uuid')).toThrow(/inside/);
      expect(() => engineGlobals.reset()).toThrow(/inside/);
    });
    expect(engineGlobals.get('testLib.idField')).toBe('id');
  });
});

describe('engineGlobals.with', () => {
  test('stacks: inherits from the blocks around it, and the innermost wins', () => {
    engineGlobals.set('testLib.idField', 'uuid');
    engineGlobals.with({ 'testLib.mode': 'strict' }, () => {
      expect(settings()).toEqual(['uuid', 'strict']);
      engineGlobals.with({ 'testLib.idField': 'key' }, () =>
        expect(settings()).toEqual(['key', 'strict']),
      );
      engineGlobals.with({ 'testLib.mode': 'loose' }, () =>
        expect(settings()).toEqual(['uuid', 'loose']),
      );
      expect(settings()).toEqual(['uuid', 'strict']);
    });
    expect(settings()).toEqual(['uuid', 'loose']);
  });

  test('inherits an undefined override', () => {
    engineGlobals.with({ 'testLib.idField': 'uuid' }, () =>
      engineGlobals.with({ 'testLib.idField': undefined }, () =>
        expect(engineGlobals.get('testLib.idField')).toBe('uuid'),
      ),
    );
  });

  test('ends the block when fn throws, and never starts it on an invalid override', () => {
    expect(() =>
      engineGlobals.with({ 'testLib.idField': 'uuid' }, () => {
        throw new Error('failed');
      }),
    ).toThrow('failed');
    let ran = false;
    expect(() =>
      engineGlobals.with({ 'testLib.mode': 'other' as 'strict' }, () => {
        ran = true;
      }),
    ).toThrow(/loose or strict/);
    expect(ran).toBe(false);
    expect(settings()).toEqual(['id', 'loose']);
  });

  test('refuses an override no loaded library registers', () => {
    expect(() => engineGlobals.with({ 'absentLib.mode': 'strict' }, () => {})).toThrow(
      /no setting "absentLib.mode"/,
    );
  });

  test('refuses a function that returns a promise', () => {
    expect(() => engineGlobals.with({}, async () => {})).toThrow(/withAsync/);
  });

  test('does not reach work fn only schedules', async () => {
    const seen = await new Promise<string>((resolve) => {
      engineGlobals.with({ 'testLib.idField': 'uuid' }, () => {
        queueMicrotask(() => resolve(engineGlobals.get('testLib.idField')));
      });
    });
    expect(seen).toBe('id');
  });
});
