import type { AsyncLocalStorage } from 'node:async_hooks';
import { engineGlobalsAsyncStorage } from '@inixiative/globals/async';

export const bridges: AsyncLocalStorage<unknown>[] = [engineGlobalsAsyncStorage()];
