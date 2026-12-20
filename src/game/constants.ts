import type { UpgradeCounts, UpgradeId } from './types';

export const SAVE_KEY = 'touchgrass.save.v1';
export const SIMULATOR_KEY = 'touchgrass.simulator.v1';

/**
 * Before upgrades, one pedometer step is worth exactly 1 'Gress.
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

export type UpgradeDefinition = {
  id: UpgradeId;
  name: string;
  description: string;
  gressPerStep: number;
  baseCost: number;
  costGrowth: number;
};

export const UPGRADES: UpgradeDefinition[] = [
  {
    id: 'walkingStick',
    name: 'Walking Stick',
    description: 'A steady rhythm. Each step pays a little more.',
    gressPerStep: 0.1,
    baseCost: 25,
    costGrowth: 1.15,
  },
  {
    id: 'trailShoes',
    name: 'Trail Shoes',
    description: 'Better grip for longer walks and daily errands.',
    gressPerStep: 0.25,
    baseCost: 80,
    costGrowth: 1.18,
  },
  {
    id: 'parkPass',
    name: 'Park Pass',
    description: 'You start seeking out the long way around.',
    gressPerStep: 0.5,
    baseCost: 250,
    costGrowth: 1.2,
  },
  {
    id: 'sunriseClub',
    name: 'Sunrise Club',
    description: 'Early miles. The meadow pays out generously.',
    gressPerStep: 1,
    baseCost: 800,
    costGrowth: 1.22,
  },
];

export const EMPTY_UPGRADES: UpgradeCounts = {
  walkingStick: 0,
  trailShoes: 0,
  parkPass: 0,
  sunriseClub: 0,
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
