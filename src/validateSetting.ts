import { engineGlobalsState } from './engineGlobalsState';

export const validateSetting = (path: string, value: unknown): void => {
  if (value !== undefined) engineGlobalsState().registered.get(path)?.validate?.(value);
};
