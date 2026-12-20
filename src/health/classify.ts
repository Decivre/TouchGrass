import { STEP_BASED_ACTIVITY_TYPES } from '../game/constants';
import type { WorkoutKind } from '../game/types';

const HEALTHKIT_STEP_BASED = new Set([
  'walking',
  'running',
  'hiking',
  'stairClimbing',
  'stairs',
  'wheelchairWalkPace',
  'wheelchairRunPace',
  'snowSports',
]);

const HEALTHKIT_STEP_BASED_IDS = new Set([
  24, // hiking
  37, // running
  44, // stair climbing
  52, // walking
  68, // stairs
  70, // wheelchair walk pace
  71, // wheelchair run pace
]);

const HEALTH_CONNECT_STEP_BASED = new Set([
  37, // hiking
  56, // running
  57, // running treadmill
  63, // snowshoeing
  68, // stair climbing
  79, // walking
  82, // wheelchair
]);

export type ActivityPlatform = 'ios' | 'android' | 'generic';

export function normalizeActivityType(activityType: string | number): string {
  if (typeof activityType === 'number') {
    return String(activityType);
  }
  return activityType
    .replace(/^HKWorkoutActivityType/, '')
    .replace(/[_-]/g, '')
    .replace(/^\w/, (char) => char.toLowerCase());
}

export function classifyWorkout(activityType: string | number, platform: ActivityPlatform = 'generic'): WorkoutKind {
  if (typeof activityType === 'number') {
    const stepBased = platform === 'ios' ? HEALTHKIT_STEP_BASED_IDS : HEALTH_CONNECT_STEP_BASED;
    return stepBased.has(activityType) ? 'stepBased' : 'other';
  }
  const normalized = normalizeActivityType(activityType);
  if (STEP_BASED_ACTIVITY_TYPES.has(normalized) || HEALTHKIT_STEP_BASED.has(normalized)) {
    return 'stepBased';
  }
  const compact = normalized.toLowerCase();
  if (
    compact.includes('walk') ||
    compact.includes('run') ||
    compact.includes('hik') ||
    compact.includes('stair') ||
    compact.includes('wheelchair')
  ) {
    return 'stepBased';
  }
  return 'other';
}

export function displayActivityName(activityType: string | number, platform: ActivityPlatform = 'generic'): string {
  if (typeof activityType === 'number') {
    const names = platform === 'ios' ? HEALTHKIT_NAMES : HEALTH_CONNECT_NAMES;
    return names[activityType] ?? `Workout ${activityType}`;
  }
  const normalized = normalizeActivityType(activityType);
  return normalized
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (char) => char.toUpperCase())
    .trim();
}

const HEALTHKIT_NAMES: Record<number, string> = {
  13: 'Cycling',
  16: 'Elliptical',
  20: 'Functional strength',
  24: 'Hiking',
  35: 'Rowing',
  37: 'Running',
  44: 'Stair climbing',
  46: 'Swimming',
  50: 'Strength training',
  52: 'Walking',
  57: 'Yoga',
  63: 'HIIT',
  68: 'Stairs',
};

const HEALTH_CONNECT_NAMES: Record<number, string> = {
  8: 'Biking',
  9: 'Stationary bike',
  16: 'Dancing',
  25: 'Elliptical',
  36: 'HIIT',
  37: 'Hiking',
  48: 'Pilates',
  53: 'Rowing',
  56: 'Running',
  57: 'Treadmill run',
  68: 'Stair climbing',
  70: 'Strength training',
  73: 'Open water swim',
  74: 'Pool swim',
  79: 'Walking',
  83: 'Yoga',
};
