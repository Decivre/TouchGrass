import { Linking, Platform } from 'react-native';

import { localDateKey, minutesBetween, startOfLocalDay, yesterdayKey } from '../game/dates';
import type { HealthSnapshot, HealthWorkout } from '../game/types';
import { classifyWorkout, displayActivityName } from './classify';
import type { HealthClient, PermissionState } from './types';

type HealthConnectModule = typeof import('react-native-health-connect');

const PERMISSIONS = [
  { accessType: 'read' as const, recordType: 'Steps' as const },
  { accessType: 'read' as const, recordType: 'ExerciseSession' as const },
  { accessType: 'read' as const, recordType: 'ActiveCaloriesBurned' as const },
];

const SPEED_PERMISSION = { accessType: 'read' as const, recordType: 'Speed' as const };

let cached: HealthConnectModule | null | undefined;

function hc(): HealthConnectModule | null {
  if (cached !== undefined) {
    return cached;
  }
  cached = null;
  if (Platform.OS !== 'android') {
    return null;
  }
  try {
    cached = require('react-native-health-connect') as HealthConnectModule;
  } catch {
    cached = null;
  }
  return cached;
}

function hasPermission(
  granted: { accessType: string; recordType: string }[],
  recordType: string,
): boolean {
  return granted.some((item) => item.accessType === 'read' && item.recordType === recordType);
}

async function ensureInitialized(mod: HealthConnectModule): Promise<boolean> {
  try {
    return await mod.initialize();
  } catch {
    return false;
  }
}

async function readSteps(mod: HealthConnectModule, start: Date, end: Date): Promise<number> {
  const result = await mod.aggregateRecord({
    recordType: 'Steps',
    timeRangeFilter: {
      operator: 'between',
      startTime: start.toISOString(),
      endTime: end.toISOString(),
    },
  });
  return Math.max(0, Math.floor((result as { COUNT_TOTAL?: number }).COUNT_TOTAL ?? 0));
}

async function sessionEnergy(mod: HealthConnectModule, startIso: string, endIso: string): Promise<number | null> {
  try {
    const result = await mod.aggregateRecord({
      recordType: 'ActiveCaloriesBurned',
      timeRangeFilter: {
        operator: 'between',
        startTime: startIso,
        endTime: endIso,
      },
    });
    const kcal = (result as { ACTIVE_CALORIES_TOTAL?: { inKilocalories?: number } }).ACTIVE_CALORIES_TOTAL?.inKilocalories;
    return typeof kcal === 'number' && kcal > 0 ? kcal : null;
  } catch {
    return null;
  }
}

async function readWorkouts(mod: HealthConnectModule, start: Date, end: Date): Promise<HealthWorkout[]> {
  const { records } = await mod.readRecords('ExerciseSession', {
    timeRangeFilter: {
      operator: 'between',
      startTime: start.toISOString(),
      endTime: end.toISOString(),
    },
  });
  const workouts: HealthWorkout[] = [];
  for (const record of records as Array<{
    startTime: string;
    endTime: string;
    exerciseType: number;
    title?: string;
    metadata?: { id?: string };
  }>) {
    const energyKcal = await sessionEnergy(mod, record.startTime, record.endTime);
    workouts.push({
      id: record.metadata?.id ?? `${record.startTime}-${record.exerciseType}`,
      activityType: record.title || displayActivityName(record.exerciseType, 'android'),
      startDate: record.startTime,
      endDate: record.endTime,
      durationMinutes: minutesBetween(record.startTime, record.endTime),
      energyKcal,
      kind: classifyWorkout(record.exerciseType, 'android'),
    });
  }
  return workouts;
}

export function createAndroidHealthClient(): HealthClient {
  return {
    platformLabel: 'Health Connect',
    async getPermissionState(): Promise<PermissionState> {
      const mod = hc();
      if (!mod) {
        return 'unavailable';
      }
      const status = await mod.getSdkStatus();
      if (status === mod.SdkAvailabilityStatus.SDK_UNAVAILABLE) {
        return 'needsInstall';
      }
      if (status === mod.SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
        return 'needsUpdate';
      }
      const initialized = await ensureInitialized(mod);
      if (!initialized) {
        return 'unavailable';
      }
      const granted = await mod.getGrantedPermissions();
      const needed = PERMISSIONS.every((permission) => hasPermission(granted, permission.recordType));
      return needed ? 'granted' : 'prompt';
    },
    async requestPermissions(): Promise<PermissionState> {
      const mod = hc();
      if (!mod) {
        return 'unavailable';
      }
      const current = await createAndroidHealthClient().getPermissionState();
      if (current === 'needsInstall' || current === 'needsUpdate' || current === 'unavailable') {
        return current;
      }
      await ensureInitialized(mod);
      const granted = await mod.requestPermission([...PERMISSIONS, SPEED_PERMISSION]);
      const needed = PERMISSIONS.every((permission) => hasPermission(granted, permission.recordType));
      return needed ? 'granted' : 'denied';
    },
    async readSnapshot(): Promise<HealthSnapshot> {
      const mod = hc();
      const now = new Date();
      const todayStart = startOfLocalDay(now);
      const yesterdayStart = startOfLocalDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
      if (!mod) {
        return {
          today: localDateKey(now),
          yesterday: yesterdayKey(now),
          todaySteps: 0,
          yesterdaySteps: 0,
          joggingSteps: 0,
          workouts: [],
        };
      }
      await ensureInitialized(mod);
      const granted = await mod.getGrantedPermissions();
      const todaySteps = hasPermission(granted, 'Steps') ? await readSteps(mod, todayStart, now) : 0;
      const yesterdaySteps = hasPermission(granted, 'Steps') ? await readSteps(mod, yesterdayStart, todayStart) : 0;
      const workouts = hasPermission(granted, 'ExerciseSession') ? await readWorkouts(mod, yesterdayStart, now) : [];
      return {
        today: localDateKey(now),
        yesterday: yesterdayKey(now),
        todaySteps,
        yesterdaySteps,
        joggingSteps: 0,
        workouts,
      };
    },
    async openSettings() {
      const mod = hc();
      try {
        if (mod?.openHealthConnectSettings) {
          mod.openHealthConnectSettings();
          return;
        }
      } catch {
        // Fall through to the Play Store or system settings.
      }
      try {
        await Linking.openURL('market://details?id=com.google.android.apps.healthdata');
      } catch {
        await Linking.openSettings();
      }
    },
  };
}
