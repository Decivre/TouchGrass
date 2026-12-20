import { ESTIMATED_STRIDE_METERS, JOGGING_SPEED_MPS } from './constants';

export type SpeedSample = {
  speedMps: number;
  source: 'platform' | 'accelerometer';
};

export function speedFromPaceSecondsPerMeter(paceSecondsPerMeter: number): number | null {
  if (!Number.isFinite(paceSecondsPerMeter) || paceSecondsPerMeter <= 0) {
    return null;
  }
  return 1 / paceSecondsPerMeter;
}

export function speedFromCadence(stepsPerSecond: number, strideMeters = ESTIMATED_STRIDE_METERS): number {
  return Math.max(0, stepsPerSecond) * strideMeters;
}

export function estimateSpeedMps(input: {
  platformSpeedMps?: number | null;
  paceSecondsPerMeter?: number | null;
  cadenceStepsPerSecond?: number | null;
}): SpeedSample | null {
  if (input.platformSpeedMps != null && input.platformSpeedMps >= 0) {
    return { speedMps: input.platformSpeedMps, source: 'platform' };
  }
  const paceSpeed = input.paceSecondsPerMeter != null ? speedFromPaceSecondsPerMeter(input.paceSecondsPerMeter) : null;
  if (paceSpeed != null) {
    return { speedMps: paceSpeed, source: 'platform' };
  }
  if (input.cadenceStepsPerSecond != null && input.cadenceStepsPerSecond > 0) {
    return { speedMps: speedFromCadence(input.cadenceStepsPerSecond), source: 'accelerometer' };
  }
  return null;
}

export function joggingThresholdMps(): number {
  return JOGGING_SPEED_MPS;
}
