import type { HealthSnapshot } from '../game/types';

export type PermissionState =
  | 'unknown'
  | 'unavailable'
  | 'prompt'
  | 'granted'
  | 'denied'
  | 'needsInstall'
  | 'needsUpdate';

export type HealthClient = {
  platformLabel: string;
  getPermissionState: () => Promise<PermissionState>;
  requestPermissions: () => Promise<PermissionState>;
  readSnapshot: () => Promise<HealthSnapshot>;
  openSettings: () => Promise<void>;
};
