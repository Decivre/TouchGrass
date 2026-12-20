export type AllyId = 'snake' | 'duck' | 'fox' | 'beetle';

export type LegacyAllyId = 'walkingStick' | 'trailShoes' | 'parkPass' | 'sunriseClub';

export type EquipmentId = 'bootsOfSpeed' | 'trailPoles' | 'cyclingGloves' | 'swimCap' | 'liftingStraps' | 'yogaMat';

export type EquipmentCondition = 'always' | 'joggingOrFaster';

export type AllyCounts = Record<AllyId, number>;

export type EquipmentCounts = Record<EquipmentId, number>;

export type ExerciseTag = 'steps' | 'cycling' | 'swimming' | 'strength' | 'mindBody';

export type WorkoutKind = 'stepBased' | 'other';

export type HealthWorkout = {
  id: string;
  activityType: string;
  startDate: string;
  endDate: string;
  durationMinutes: number;
  energyKcal: number | null;
  kind: WorkoutKind;
};

export type DayCredit = {
  day: string;
  steps: number;
};

export type GameSave = {
  version: 1;
  gress: number;
  lifetimeGress: number;
  /** Lifetime 'Gress earned before allies, equipment, or other multipliers. */
  trueGress: number;
  allies: AllyCounts;
  equipment: EquipmentCounts;
  todayCredit: DayCredit;
  todayJoggingCredit: DayCredit;
  yesterdayCredit: DayCredit;
  creditedWorkoutIds: string[];
  lastSyncAt: string | null;
  lastTodaySteps: number;
  lastYesterdaySteps: number;
  permissionPrompted: boolean;
  useSimulator: boolean;
};

export type HealthSnapshot = {
  today: string;
  yesterday: string;
  todaySteps: number;
  yesterdaySteps: number;
  /** Today's steps credited while motion indicated jogging speed or faster. */
  joggingSteps: number;
  workouts: HealthWorkout[];
};

export type SyncEvent =
  | { type: 'steps'; day: string; steps: number; gress: number }
  | { type: 'workout'; workout: HealthWorkout; gress: number; skippedAsSteps: boolean };

export type SyncResult = {
  save: GameSave;
  events: SyncEvent[];
  gressEarned: number;
};
