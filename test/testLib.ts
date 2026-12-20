import { registerEngineGlobals } from '../src/index';

declare module '../src/index' {
  interface EngineGlobalValues {
    'testLib.idField': string;
    'testLib.mode': 'loose' | 'strict';
    'testLib.handle': object | null | undefined;
    'lateLib.mode': string;
    'invalidLib.size': number;
    'copiedLib.size': number;
    'absentLib.mode': string;
    'blockLib.mode': string;
    'asyncLib.mode': string;
    'growingLib.first': number;
    'growingLib.second': number;
  }
}

const assertMode = (value: unknown): void => {
  if (value !== 'loose' && value !== 'strict') throw new Error('testLib.mode is loose or strict');
};

registerEngineGlobals(
  'testLib',
  { idField: 'id', mode: 'loose', handle: undefined },
  { mode: assertMode },
);
