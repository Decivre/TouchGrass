import { Platform } from 'react-native';

import { isJoggingSpeed } from '../game/engine';
import { estimateSpeedMps } from '../game/motion';

export type MotionPermissionState = 'unknown' | 'granted' | 'denied' | 'unavailable';

export type MotionReading = {
  speedMps: number | null;
  jogging: boolean;
  source: 'platform' | 'accelerometer' | 'none';
};

type AccelerometerModule = typeof import('expo-sensors').Accelerometer;
type HealthKitModule = typeof import('@kingstinct/react-native-healthkit');
type HealthConnectModule = typeof import('react-native-health-connect');

const PLATFORM_SPEED_MAX_AGE_MS = 8000;

function accelerometer(): AccelerometerModule | null {
  if (Platform.OS === 'web') {
    return null;
  }
  try {
    return require('expo-sensors').Accelerometer as AccelerometerModule;
  } catch {
    return null;
  }
}

export async function getMotionPermissionState(): Promise<MotionPermissionState> {
  const sensor = accelerometer();
  if (!sensor) {
    return 'unavailable';
  }
  try {
    const current = await sensor.getPermissionsAsync();
    if (current.granted) {
      return 'granted';
    }
    if (current.status === 'denied') {
      return 'denied';
    }
    return 'unknown';
  } catch {
    return 'unavailable';
  }
}

export async function requestMotionPermission(): Promise<MotionPermissionState> {
  const sensor = accelerometer();
  if (!sensor) {
    return 'unavailable';
  }
  try {
    const result = await sensor.requestPermissionsAsync();
    return result.granted ? 'granted' : 'denied';
  } catch {
    return 'unavailable';
  }
}

async function readIosPlatformSpeedMps(): Promise<number | null> {
  if (Platform.OS !== 'ios') {
    return null;
  }
  try {
    const hk = require('@kingstinct/react-native-healthkit') as HealthKitModule;
    if (!hk.isHealthDataAvailable()) {
      return null;
    }
    const end = new Date();
    const start = new Date(end.getTime() - PLATFORM_SPEED_MAX_AGE_MS);
    const speeds: number[] = [];
    for (const identifier of ['HKQuantityTypeIdentifierRunningSpeed', 'HKQuantityTypeIdentifierWalkingSpeed'] as const) {
      const samples = await hk.queryQuantitySamples(identifier, {
        limit: 1,
        ascending: false,
        unit: 'm/s',
        filter: { date: { startDate: start, endDate: end } },
      });
      const quantity = samples[0]?.quantity;
      if (typeof quantity === 'number' && quantity >= 0) {
        speeds.push(quantity);
      }
    }
    return speeds.length > 0 ? Math.max(...speeds) : null;
  } catch {
    return null;
  }
}

async function readAndroidPlatformSpeedMps(): Promise<number | null> {
  if (Platform.OS !== 'android') {
    return null;
  }
  try {
    const mod = require('react-native-health-connect') as HealthConnectModule;
    const granted = await mod.getGrantedPermissions();
    const canReadSpeed = granted.some((item) => item.accessType === 'read' && item.recordType === 'Speed');
    if (!canReadSpeed) {
      return null;
    }
    const end = new Date();
    const start = new Date(end.getTime() - PLATFORM_SPEED_MAX_AGE_MS);
    const result = await mod.readRecords('Speed', {
      timeRangeFilter: {
        operator: 'between',
        startTime: start.toISOString(),
        endTime: end.toISOString(),
      },
    });
    const speeds = result.records.flatMap((record) =>
      'samples' in record ? record.samples.map((sample) => sample.speed.inMetersPerSecond) : [],
    );
    const usable = speeds.filter((speed) => Number.isFinite(speed) && speed >= 0);
    return usable.length > 0 ? Math.max(...usable) : null;
  } catch {
    return null;
  }
}

async function readPlatformSpeedMps(): Promise<number | null> {
  if (Platform.OS === 'ios') {
    return readIosPlatformSpeedMps();
  }
  if (Platform.OS === 'android') {
    return readAndroidPlatformSpeedMps();
  }
  return null;
}

export async function startMotionWatch(onReading: (reading: MotionReading) => void): Promise<() => void> {
  const sensor = accelerometer();
  if (!sensor) {
    onReading({ speedMps: null, jogging: false, source: 'none' });
    return () => undefined;
  }

  const permission = await getMotionPermissionState();
  if (permission !== 'granted') {
    const requested = permission === 'unknown' ? await requestMotionPermission() : permission;
    if (requested !== 'granted') {
      onReading({ speedMps: null, jogging: false, source: 'none' });
      return () => undefined;
    }
  }

  const stepTimes: number[] = [];
  let lastMagnitude = 1;
  let rising = false;
  let platformSpeedMps: number | null = null;
  let stopped = false;

  const publish = (cadenceStepsPerSecond: number) => {
    const estimate = estimateSpeedMps({
      platformSpeedMps,
      cadenceStepsPerSecond,
    });
    const speedMps = estimate?.speedMps ?? 0;
    onReading({
      speedMps,
      jogging: isJoggingSpeed(speedMps),
      source: estimate?.source ?? 'none',
    });
  };

  const pollPlatform = () => {
    void readPlatformSpeedMps().then((speed) => {
      if (!stopped) {
        platformSpeedMps = speed;
      }
    });
  };

  pollPlatform();
  const platformTimer = setInterval(pollPlatform, 2000);

  sensor.setUpdateInterval(100);
  const subscription = sensor.addListener(({ x, y, z }) => {
    const magnitude = Math.sqrt(x * x + y * y + z * z);
    const now = Date.now();
    if (!rising && magnitude - lastMagnitude > 0.12 && magnitude > 1.15) {
      rising = true;
      stepTimes.push(now);
    } else if (rising && magnitude < lastMagnitude) {
      rising = false;
    }
    lastMagnitude = magnitude;
    while (stepTimes.length > 0 && now - stepTimes[0] > 3000) {
      stepTimes.shift();
    }
    publish(stepTimes.length / 3);
  });

  return () => {
    stopped = true;
    clearInterval(platformTimer);
    subscription.remove();
  };
}
