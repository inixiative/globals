import { engineGlobals, registerEngineGlobals } from '@inixiative/globals';

declare module '@inixiative/globals' {
  interface EngineGlobalValues {
    'consumer.idField': string;
    'consumer.filter.fuzzy': boolean | { maxDistance: number };
  }
}

registerEngineGlobals('consumer', { idField: 'id', 'filter.fuzzy': { maxDistance: 1 } });
// @ts-expect-error no library declares this namespace
registerEngineGlobals('consumr', { idField: 'id' });
// @ts-expect-error every setting needs a default
registerEngineGlobals('consumer', { idField: 'id' });

export const idField: string = engineGlobals.get('consumer.idField');
engineGlobals.with({ 'consumer.filter.fuzzy': false }, () => idField);
// @ts-expect-error no library declares this path
engineGlobals.get('consumer.missing');
// @ts-expect-error the setting holds a string
engineGlobals.set('consumer.idField', 1);
// @ts-expect-error overrides are flat paths
engineGlobals.with({ consumer: { idField: 'uuid' } }, () => idField);
