import type {
  AllyCounts,
  AllyId,
  EquipmentCondition,
  EquipmentCounts,
  EquipmentId,
  ExerciseTag,
  LegacyAllyId,
} from './types';

export const SAVE_KEY = 'touchgrass.save.v1';
export const SIMULATOR_KEY = 'touchgrass.simulator.v1';

/**
 * Before allies or equipment, one pedometer step is worth exactly 1 'Gress.
 * One 'Gress therefore represents the calories burned by one step.
 */
export const BASE_GRESS_PER_STEP = 1;
/**
 * Estimated calories in one step. Used only to turn workout calories into
 * step-equivalents: workout 'Gress = (workout kcal / KCAL_PER_STEP) × multipliers.
 */
export const KCAL_PER_STEP = 0.04;
/** Body mass assumed when a workout has no recorded calories. */
export const FALLBACK_BODY_MASS_KG = 70;
export const MIN_WORKOUT_MINUTES = 1;
export const DEFAULT_WORKOUT_MET = 5;

export type AllyUpgradeLevel = {
  level: number;
  /** PLACEHOLDER cost until Chris specifies upgrade prices. */
  cost: number;
};

export type AllyLevelThreshold = {
  level: number;
  /** PLACEHOLDER multiplier granted when the ally reaches this level. */
  multiplier: number;
};

export type AllyDefinition = {
  id: AllyId;
  name: string;
  description: string;
  /**
   * Mechanical value used in the ally formula.
   * For animals with legs this is the leg count. A snake uses 1 without being shown as having a leg.
   */
  legs: number;
  upgradeLevels: AllyUpgradeLevel[];
  levelThresholds: AllyLevelThreshold[];
};

/** Shared placeholder upgrade track. Replace per ally when real levels exist. */
export const PLACEHOLDER_ALLY_UPGRADE_LEVELS: AllyUpgradeLevel[] = [
  { level: 1, cost: 25 },
  { level: 2, cost: 40 },
  { level: 3, cost: 60 },
  { level: 4, cost: 90 },
  { level: 5, cost: 130 },
];

/** Shared placeholder thresholds. Replace when Chris specifies real ones. */
export const PLACEHOLDER_ALLY_LEVEL_THRESHOLDS: AllyLevelThreshold[] = [
  { level: 5, multiplier: 1.25 },
];

export type EquipmentDefinition = {
  id: EquipmentId;
  name: string;
  description: string;
  tags: ExerciseTag[];
  condition: EquipmentCondition;
  bonus: number;
  baseCost: number;
  costGrowth: number;
};

/** PLACEHOLDER jogging threshold: 2.2 m/s is about 7.9 km/h or 4.9 mph. */
export const JOGGING_SPEED_MPS = 2.2;
/** PLACEHOLDER stride used only when pace/speed is unavailable and speed is estimated from cadence. */
export const ESTIMATED_STRIDE_METERS = 1.05;

/**
 * Starter animal roster. Chris has not named the full ally list.
 * Leg counts are editable here. Upgrade levels, costs, and thresholds remain placeholders.
 */
export const ALLIES: AllyDefinition[] = [
  {
    id: 'snake',
    name: 'Snake',
    description: 'A snake that bounces along like a spring.',
    legs: 1,
    upgradeLevels: PLACEHOLDER_ALLY_UPGRADE_LEVELS,
    levelThresholds: PLACEHOLDER_ALLY_LEVEL_THRESHOLDS,
  },
  {
    id: 'duck',
    name: 'Duck',
    description: 'A cheerful companion for paths, ponds, and park loops.',
    legs: 2,
    upgradeLevels: PLACEHOLDER_ALLY_UPGRADE_LEVELS,
    levelThresholds: PLACEHOLDER_ALLY_LEVEL_THRESHOLDS,
  },
  {
    id: 'fox',
    name: 'Fox',
    description: 'A quick scout that covers ground with ease.',
    legs: 4,
    upgradeLevels: PLACEHOLDER_ALLY_UPGRADE_LEVELS,
    levelThresholds: PLACEHOLDER_ALLY_LEVEL_THRESHOLDS,
  },
  {
    id: 'beetle',
    name: 'Beetle',
    description: 'A small armored ally from the grass and garden beds.',
    legs: 6,
    upgradeLevels: PLACEHOLDER_ALLY_UPGRADE_LEVELS,
    levelThresholds: PLACEHOLDER_ALLY_LEVEL_THRESHOLDS,
  },
];

/** Old starter ids map onto the animal roster so existing saves keep their levels. */
export const LEGACY_ALLY_ID_MAP: Record<LegacyAllyId, AllyId> = {
  walkingStick: 'snake',
  trailShoes: 'duck',
  parkPass: 'fox',
  sunriseClub: 'beetle',
};

/**
 * Starter equipment. Boots of Speed is the first named item from Chris.
 * Other items remain a starter set and are easy to change.
 */
export const EQUIPMENT: EquipmentDefinition[] = [
  {
    id: 'bootsOfSpeed',
    name: 'Boots of Speed',
    description: 'They wake up when you jog or move faster, and boost only the ’Gress earned during that movement.',
    tags: [],
    condition: 'joggingOrFaster',
    bonus: 0.25,
    baseCost: 50,
    costGrowth: 1.18,
  },
  {
    id: 'trailPoles',
    name: 'Trail Poles',
    description: 'A steadier stride. Boosts step earnings only.',
    tags: ['steps'],
    condition: 'always',
    bonus: 0.1,
    baseCost: 40,
    costGrowth: 1.16,
  },
  {
    id: 'cyclingGloves',
    name: 'Cycling Gloves',
    description: 'Better grip on the bars. Boosts cycling workouts.',
    tags: ['cycling'],
    condition: 'always',
    bonus: 0.2,
    baseCost: 60,
    costGrowth: 1.18,
  },
  {
    id: 'swimCap',
    name: 'Swim Cap',
    description: 'Cleaner laps. Boosts swimming workouts.',
    tags: ['swimming'],
    condition: 'always',
    bonus: 0.2,
    baseCost: 60,
    costGrowth: 1.18,
  },
  {
    id: 'liftingStraps',
    name: 'Lifting Straps',
    description: 'A stronger hold. Boosts strength workouts.',
    tags: ['strength'],
    condition: 'always',
    bonus: 0.2,
    baseCost: 70,
    costGrowth: 1.18,
  },
  {
    id: 'yogaMat',
    name: 'Yoga Mat',
    description: 'A quieter floor. Boosts yoga, Pilates, and stretching.',
    tags: ['mindBody'],
    condition: 'always',
    bonus: 0.15,
    baseCost: 50,
    costGrowth: 1.16,
  },
];

export const EMPTY_ALLIES: AllyCounts = {
  snake: 0,
  duck: 0,
  fox: 0,
  beetle: 0,
};

export const EMPTY_EQUIPMENT: EquipmentCounts = {
  bootsOfSpeed: 0,
  trailPoles: 0,
  cyclingGloves: 0,
  swimCap: 0,
  liftingStraps: 0,
  yogaMat: 0,
};

export const STEP_BASED_ACTIVITY_TYPES = new Set([
  'walking',
  'running',
  'hiking',
  'stairClimbing',
  'stairs',
  'wheelchair',
  'snowshoeing',
  'runningTreadmill',
  'walk',
  'run',
  'hike',
]);
