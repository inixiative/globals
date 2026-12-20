import { engineGlobalsState } from './engineGlobalsState';

export const validateSetting = (path: string, value: unknown): void => {
  if (value !== undefined) engineGlobalsState().registeredSettings.get(path)?.validate?.(value);
};
