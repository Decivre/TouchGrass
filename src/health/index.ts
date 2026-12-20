import { Platform } from 'react-native';

import { createAndroidHealthClient } from './android';
import { createIosHealthClient } from './ios';
import { createSimulatorClient } from './simulator';
import type { HealthClient } from './types';

export function createNativeHealthClient(): HealthClient {
  if (Platform.OS === 'ios') {
    return createIosHealthClient();
  }
  if (Platform.OS === 'android') {
    return createAndroidHealthClient();
  }
  return createSimulatorClient();
}

export function createHealthClient(useSimulator: boolean): HealthClient {
  if (useSimulator || Platform.OS === 'web') {
    return createSimulatorClient();
  }
  return createNativeHealthClient();
}

export { createSimulatorClient } from './simulator';
export type { HealthClient, PermissionState } from './types';
