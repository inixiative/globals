import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as asyncApi from '../src/engineGlobalsAsyncStorage';
import * as rootApi from '../src/index';

const doc = readFileSync(join(import.meta.dir, '../docs/VERBS.md'), 'utf8');

test('docs/VERBS.md has a row for every export and every engineGlobals method', () => {
  const names = [
    ...Object.keys(rootApi),
    ...Object.keys(asyncApi),
    ...Object.keys(rootApi.engineGlobals).map((method) => `engineGlobals.${method}`),
  ];
  expect(names.filter((name) => !doc.includes(`| \`${name}\` |`))).toEqual([]);
});
