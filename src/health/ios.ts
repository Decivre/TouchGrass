import { Linking, Platform } from 'react-native';

import { localDateKey, minutesBetween, startOfLocalDay, yesterdayKey } from '../game/dates';
import type { HealthSnapshot, HealthWorkout } from '../game/types';
import { classifyWorkout, displayActivityName } from './classify';
import type { HealthClient, PermissionState } from './types';

type HealthKitModule = typeof import('@kingstinct/react-native-healthkit');

const READ_TYPES = [
  'HKQuantityTypeIdentifierStepCount',
  'HKQuantityTypeIdentifierActiveEnergyBurned',
  'HKQuantityTypeIdentifierWalkingSpeed',
  'HKQuantityTypeIdentifierRunningSpeed',
  'HKWorkoutTypeIdentifier',
] as const;

let cached: HealthKitModule | null | undefined;

function kit(): HealthKitModule | null {
  if (cached !== undefined) {
    return cached;
  }
  cached = null;
  if (Platform.OS !== 'ios') {
    return null;
  }
  try {
    const mod = require('@kingstinct/react-native-healthkit') as HealthKitModule;
    if (mod.isHealthDataAvailable()) {
      cached = mod;
    }
  } catch {
    cached = null;
  }
  return cached;
}

function quantityValue(quantity: { quantity?: number; unit?: string } | undefined, fallbackUnit: string): number | null {
  if (!quantity || typeof quantity.quantity !== 'number') {
    return null;
  }
  if (!quantity.unit || quantity.unit === fallbackUnit || quantity.unit === 'kcal' || quantity.unit === 'Cal') {
    return quantity.quantity;
  }
  if (quantity.unit === 'kJ') {
    return quantity.quantity / 4.184;
  }
  if (quantity.unit === 's' || quantity.unit === 'sec') {
    return quantity.quantity;
  }
  if (quantity.unit === 'min') {
    return quantity.quantity * 60;
  }
  return quantity.quantity;
}

async function readSteps(hk: HealthKitModule, start: Date, end: Date): Promise<number> {
  const result = await hk.queryStatisticsForQuantity('HKQuantityTypeIdentifierStepCount', ['cumulativeSum'], {
    filter: { date: { startDate: start, endDate: end } },
    unit: 'count',
  });
  return Math.max(0, Math.floor(result.sumQuantity?.quantity ?? 0));
}

async function readWorkouts(hk: HealthKitModule, start: Date, end: Date): Promise<HealthWorkout[]> {
  const samples = await hk.queryWorkoutSamples({
    limit: 0,
    filter: { date: { startDate: start, endDate: end } },
  });
  const workouts: HealthWorkout[] = [];
  for (const sample of samples) {
    const json = typeof sample.toJSON === 'function' ? sample.toJSON() : sample;
    const startDate = new Date(json.startDate).toISOString();
    const endDate = new Date(json.endDate).toISOString();
    const durationSeconds = quantityValue(json.duration, 's') ?? minutesBetween(startDate, endDate) * 60;
    const energy = quantityValue(json.totalEnergyBurned, 'kcal');
    const activityType = json.workoutActivityType ?? 'other';
    workouts.push({
      id: json.uuid,
      activityType: displayActivityName(activityType, 'ios'),
      startDate,
      endDate,
      durationMinutes: durationSeconds / 60,
      energyKcal: energy,
      kind: classifyWorkout(activityType, 'ios'),
    });
    if (typeof sample.dispose === 'function') {
      sample.dispose();
    }
  }
  return workouts;
}

export function createIosHealthClient(): HealthClient {
  return {
    platformLabel: 'Apple Health',
    async getPermissionState(): Promise<PermissionState> {
      const hk = kit();
      if (!hk) {
        return 'unavailable';
      }
      try {
        const status = await hk.getRequestStatusForAuthorization({ toRead: [...READ_TYPES] });
        if (status === 1) {
          return 'prompt';
        }
        return 'granted';
      } catch {
        return 'prompt';
      }
    },
    async requestPermissions(): Promise<PermissionState> {
      const hk = kit();
      if (!hk) {
        return 'unavailable';
      }
      await hk.requestAuthorization({ toRead: [...READ_TYPES] });
      return 'granted';
    },
    async readSnapshot(): Promise<HealthSnapshot> {
      const hk = kit();
      const now = new Date();
      const todayStart = startOfLocalDay(now);
      const yesterdayStart = startOfLocalDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
      if (!hk) {
        return {
          today: localDateKey(now),
          yesterday: yesterdayKey(now),
          todaySteps: 0,
          yesterdaySteps: 0,
          joggingSteps: 0,
          workouts: [],
        };
      }
      const [todaySteps, yesterdaySteps, workouts] = await Promise.all([
        readSteps(hk, todayStart, now),
        readSteps(hk, yesterdayStart, todayStart),
        readWorkouts(hk, yesterdayStart, now),
      ]);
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
      try {
        await Linking.openURL('x-apple-health://');
      } catch {
        await Linking.openSettings();
      }
    },
  };
}
