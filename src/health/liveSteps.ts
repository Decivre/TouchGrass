import { Platform } from 'react-native';

import { startOfLocalDay } from '../game/dates';

export type LiveStepHandlers = {
  onLiveTodaySteps: (todaySteps: number) => void;
  onHealthStoreChanged: () => void;
};

type PedometerModule = typeof import('expo-sensors').Pedometer;
type HealthKitModule = typeof import('@kingstinct/react-native-healthkit');

function pedometer(): PedometerModule | null {
  if (Platform.OS === 'web') {
    return null;
  }
  try {
    return require('expo-sensors').Pedometer as PedometerModule;
  } catch {
    return null;
  }
}

function healthKit(): HealthKitModule | null {
  if (Platform.OS !== 'ios') {
    return null;
  }
  try {
    const mod = require('@kingstinct/react-native-healthkit') as HealthKitModule;
    return mod.isHealthDataAvailable() ? mod : null;
  } catch {
    return null;
  }
}

export async function requestLiveStepPermissions(): Promise<void> {
  const meter = pedometer();
  if (!meter) {
    return;
  }
  try {
    await meter.requestPermissionsAsync();
  } catch {
    // Live watching can still fall back to health reads.
  }
}

/**
 * Foreground live step updates.
 *
 * iOS: Core Motion can stream steps, and HealthKit can notify when the step
 * store changes. Today's Core Motion total is merged with HealthKit on each tick.
 * Android: Health Connect cannot stream. The hardware step counter supplies live
 * deltas while the app is open; Health Connect is re-read on each tick and on a
 * short foreground poll because writer apps often lag the sensor.
 */
export async function startLiveStepWatch(
  handlers: LiveStepHandlers,
  currentTodaySteps: number,
): Promise<() => void> {
  const cleanups: Array<() => void> = [];
  let liveToday = Math.max(0, currentTodaySteps);
  let lastPedometerCount = 0;
  let stopped = false;

  const publish = (todaySteps: number) => {
    if (stopped) {
      return;
    }
    liveToday = Math.max(liveToday, Math.floor(todaySteps));
    handlers.onLiveTodaySteps(liveToday);
  };

  const meter = pedometer();
  if (meter) {
    try {
      const available = await meter.isAvailableAsync();
      if (available) {
        await meter.requestPermissionsAsync();
        if (Platform.OS === 'ios') {
          const pushDayTotal = async () => {
            try {
              const result = await meter.getStepCountAsync(startOfLocalDay(), new Date());
              if (result?.steps != null) {
                publish(result.steps);
              }
            } catch {
              handlers.onHealthStoreChanged();
            }
          };
          const subscription = meter.watchStepCount(() => {
            void pushDayTotal();
          });
          cleanups.push(() => subscription.remove());
          void pushDayTotal();
        } else {
          const subscription = meter.watchStepCount((result) => {
            const nextCount = Math.max(0, Math.floor(result.steps ?? 0));
            const increment = Math.max(0, nextCount - lastPedometerCount);
            lastPedometerCount = nextCount;
            if (increment > 0) {
              publish(liveToday + increment);
            }
            handlers.onHealthStoreChanged();
          });
          cleanups.push(() => subscription.remove());
        }
      }
    } catch {
      // Fall through to platform observers / polling.
    }
  }

  const hk = healthKit();
  if (hk) {
    try {
      const subscription = hk.subscribeToChanges('HKQuantityTypeIdentifierStepCount', () => {
        handlers.onHealthStoreChanged();
      });
      cleanups.push(() => subscription.remove());
    } catch {
      // HealthKit observer is unavailable in this binary.
    }
  }

  if (Platform.OS === 'android') {
    // Health Connect has no step observer. Poll while foregrounded so delayed
    // writer-app updates still land without waiting a full minute.
    const poll = setInterval(() => {
      handlers.onHealthStoreChanged();
    }, 3000);
    cleanups.push(() => clearInterval(poll));
  }

  return () => {
    stopped = true;
    cleanups.forEach((cleanup) => cleanup());
  };
}
