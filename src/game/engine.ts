import {
  ALLIES,
  BASE_GRESS_PER_STEP,
  DEFAULT_WORKOUT_MET,
  EMPTY_ALLIES,
  EMPTY_EQUIPMENT,
  EQUIPMENT,
  JOGGING_SPEED_MPS,
  LEGACY_ALLY_ID_MAP,
  FALLBACK_BODY_MASS_KG,
  KCAL_PER_STEP,
  MIN_WORKOUT_MINUTES,
} from './constants';
import { localDateKey, yesterdayKey } from './dates';
import type {
  AllyCounts,
  AllyId,
  EquipmentCounts,
  EquipmentId,
  ExerciseTag,
  GameSave,
  HealthSnapshot,
  HealthWorkout,
  SyncEvent,
  SyncResult,
} from './types';

export function createInitialSave(now: Date = new Date()): GameSave {
  const today = localDateKey(now);
  const yesterday = yesterdayKey(now);
  return {
    version: 1,
    gress: 0,
    lifetimeGress: 0,
    trueGress: 0,
    allies: { ...EMPTY_ALLIES },
    equipment: { ...EMPTY_EQUIPMENT },
    todayCredit: { day: today, steps: 0 },
    todayJoggingCredit: { day: today, steps: 0 },
    yesterdayCredit: { day: yesterday, steps: 0 },
    creditedWorkoutIds: [],
    lastSyncAt: null,
    lastTodaySteps: 0,
    lastYesterdaySteps: 0,
    permissionPrompted: false,
    useSimulator: false,
  };
}

export function allyDefinition(id: AllyId) {
  const ally = ALLIES.find((item) => item.id === id);
  if (!ally) {
    throw new Error(`Unknown ally: ${id}`);
  }
  return ally;
}

export function allyHighestLevel(allies: AllyCounts, id: AllyId): number {
  const maxLevel = allyDefinition(id).upgradeLevels.reduce((max, entry) => Math.max(max, entry.level), 0);
  return Math.max(0, Math.min(maxLevel, Math.floor(allies[id] ?? 0)));
}

export function allyThresholdMultiplier(id: AllyId, level: number): number {
  return allyDefinition(id).levelThresholds.reduce((multiplier, threshold) => {
    return level >= threshold.level ? multiplier * threshold.multiplier : multiplier;
  }, 1);
}

/** legs × highest purchased level × reached threshold multipliers. Zero if unpurchased. */
export function allyGressPerStep(id: AllyId, level: number): number {
  if (level <= 0) {
    return 0;
  }
  const ally = allyDefinition(id);
  return ally.legs * level * allyThresholdMultiplier(id, level);
}

/**
 * PLACEHOLDER combination until Chris says how several allies stack.
 * Current stand-in: base 1 'Gress/step plus the sum of each ally's contribution.
 */
export function allyMultiplier(allies: AllyCounts): number {
  return ALLIES.reduce((rate, ally) => rate + allyGressPerStep(ally.id, allyHighestLevel(allies, ally.id)), BASE_GRESS_PER_STEP);
}

export function gressPerStep(allies: AllyCounts): number {
  return allyMultiplier(allies);
}

export function equipmentMultiplier(equipment: EquipmentCounts, tags: ExerciseTag[]): number {
  return EQUIPMENT.reduce((multiplier, item) => {
    if (item.condition !== 'always' || !item.tags.some((tag) => tags.includes(tag))) {
      return multiplier;
    }
    return multiplier + item.bonus * (equipment[item.id] ?? 0);
  }, 1);
}

export function exerciseTagsForWorkout(workout: HealthWorkout): ExerciseTag[] {
  const value = workout.activityType.toLowerCase();
  const tags: ExerciseTag[] = [];
  if (workout.kind === 'stepBased' || value.includes('walk') || value.includes('run') || value.includes('hik')) {
    tags.push('steps');
  }
  if (value.includes('cycl') || value.includes('bik')) {
    tags.push('cycling');
  }
  if (value.includes('swim')) {
    tags.push('swimming');
  }
  if (value.includes('strength') || value.includes('weight') || value.includes('lift')) {
    tags.push('strength');
  }
  if (value.includes('yoga') || value.includes('pilates') || value.includes('stretch')) {
    tags.push('mindBody');
  }
  return tags;
}

export function stepPayoutRate(save: Pick<GameSave, 'allies' | 'equipment'>): number {
  return allyMultiplier(save.allies) * equipmentMultiplier(save.equipment, ['steps']);
}

export function bootsMultiplier(equipment: EquipmentCounts): number {
  return EQUIPMENT.reduce((multiplier, item) => {
    if (item.condition !== 'joggingOrFaster') {
      return multiplier;
    }
    return multiplier + item.bonus * (equipment[item.id] ?? 0);
  }, 1);
}

export function isJoggingSpeed(speedMps: number): boolean {
  return speedMps >= JOGGING_SPEED_MPS;
}

export function workoutPayoutRate(save: Pick<GameSave, 'allies' | 'equipment'>, workout: HealthWorkout): number {
  return allyMultiplier(save.allies) * equipmentMultiplier(save.equipment, exerciseTagsForWorkout(workout));
}

export function allyCost(id: AllyId, currentLevel: number): number {
  const nextLevel = currentLevel + 1;
  const entry = allyDefinition(id).upgradeLevels.find((level) => level.level === nextLevel);
  if (!entry) {
    return Number.POSITIVE_INFINITY;
  }
  return entry.cost;
}

export function allyMaxLevel(id: AllyId): number {
  return allyDefinition(id).upgradeLevels.reduce((max, entry) => Math.max(max, entry.level), 0);
}

/** Increase in this ally's 'Gress/step from buying the next level, including a newly reached threshold. */
export function allyUpgradeGain(id: AllyId, currentLevel: number): number {
  const nextLevel = currentLevel + 1;
  if (nextLevel > allyMaxLevel(id)) {
    return 0;
  }
  return roundGress(allyGressPerStep(id, nextLevel) - allyGressPerStep(id, currentLevel));
}

export function equipmentDefinition(id: EquipmentId) {
  const item = EQUIPMENT.find((entry) => entry.id === id);
  if (!item) {
    throw new Error(`Unknown equipment: ${id}`);
  }
  return item;
}

export function equipmentCost(id: EquipmentId, owned: number): number {
  const item = EQUIPMENT.find((entry) => entry.id === id);
  if (!item) {
    throw new Error(`Unknown equipment: ${id}`);
  }
  return Math.floor(item.baseCost * item.costGrowth ** owned);
}

export function buyAlly(save: GameSave, id: AllyId): GameSave {
  const owned = allyHighestLevel(save.allies, id);
  const cost = allyCost(id, owned);
  if (!Number.isFinite(cost) || save.gress < cost) {
    return save;
  }
  return {
    ...save,
    gress: roundGress(save.gress - cost),
    allies: {
      ...save.allies,
      [id]: owned + 1,
    },
  };
}

export function buyEquipment(save: GameSave, id: EquipmentId): GameSave {
  const owned = save.equipment[id] ?? 0;
  const cost = equipmentCost(id, owned);
  if (save.gress < cost) {
    return save;
  }
  return {
    ...save,
    gress: roundGress(save.gress - cost),
    equipment: {
      ...save.equipment,
      [id]: owned + 1,
    },
  };
}

export function workoutCalories(workout: HealthWorkout): { kcal: number; estimated: boolean } {
  if (workout.energyKcal != null && workout.energyKcal > 0) {
    return { kcal: workout.energyKcal, estimated: false };
  }
  const minutes = Math.max(workout.durationMinutes, 0);
  if (minutes < MIN_WORKOUT_MINUTES) {
    return { kcal: 0, estimated: true };
  }
  return { kcal: estimateWorkoutKcal(workout.activityType, minutes), estimated: true };
}

export function estimateWorkoutKcal(activityType: string, minutes: number): number {
  const met = metForActivity(activityType);
  return (met * 3.5 * FALLBACK_BODY_MASS_KG * minutes) / 200;
}

export function workoutTrueGress(workout: HealthWorkout): number {
  if (workout.kind === 'stepBased') {
    return 0;
  }
  const { kcal } = workoutCalories(workout);
  if (kcal <= 0) {
    return 0;
  }
  return roundGress(kcal / KCAL_PER_STEP);
}

export function workoutGress(workout: HealthWorkout, rate: number): number {
  return roundGress(workoutTrueGress(workout) * rate);
}

function metForActivity(activityType: string): number {
  const value = activityType.toLowerCase();
  if (value.includes('yoga') || value.includes('stretch') || value.includes('pilates')) {
    return 3;
  }
  if (value.includes('strength') || value.includes('weight')) {
    return 5;
  }
  if (value.includes('cycl') || value.includes('bik')) {
    return 7.5;
  }
  if (value.includes('swim')) {
    return 7;
  }
  if (value.includes('row')) {
    return 7;
  }
  if (value.includes('hiit') || value.includes('interval')) {
    return 8;
  }
  if (value.includes('ellip')) {
    return 5;
  }
  if (value.includes('danc')) {
    return 5.5;
  }
  return DEFAULT_WORKOUT_MET;
}

export function applyHealthSync(save: GameSave, snapshot: HealthSnapshot, now: Date = new Date()): SyncResult {
  const rolled = rollCreditsToCurrentDay(save, snapshot, now);
  const stepRate = stepPayoutRate(rolled);
  const events: SyncEvent[] = [];
  let gressEarned = 0;
  let trueGressEarned = 0;
  let next = rolled;

  const yesterdayAward = creditSteps(next.yesterdayCredit.steps, snapshot.yesterdaySteps, stepRate);
  if (yesterdayAward.steps > 0) {
    events.push({ type: 'steps', day: snapshot.yesterday, steps: yesterdayAward.steps, gress: yesterdayAward.gress });
    gressEarned += yesterdayAward.gress;
    trueGressEarned += yesterdayAward.steps * BASE_GRESS_PER_STEP;
  }
  next = {
    ...next,
    yesterdayCredit: { day: snapshot.yesterday, steps: yesterdayAward.watermark },
    lastYesterdaySteps: snapshot.yesterdaySteps,
  };

  const todayAward = creditSteps(next.todayCredit.steps, snapshot.todaySteps, stepRate);
  if (todayAward.steps > 0) {
    events.push({ type: 'steps', day: snapshot.today, steps: todayAward.steps, gress: todayAward.gress });
    gressEarned += todayAward.gress;
    trueGressEarned += todayAward.steps * BASE_GRESS_PER_STEP;
  }
  const joggingTotal = Math.max(0, Math.min(snapshot.todaySteps, Math.floor(snapshot.joggingSteps ?? 0)));
  const joggingCredit = next.todayJoggingCredit.day === snapshot.today ? next.todayJoggingCredit.steps : 0;
  const joggingNew = Math.max(0, Math.min(todayAward.steps, joggingTotal - joggingCredit));
  if (joggingNew > 0) {
    const bootsBonus = roundGress(joggingNew * stepRate * (bootsMultiplier(next.equipment) - 1));
    if (bootsBonus > 0) {
      events.push({ type: 'steps', day: snapshot.today, steps: joggingNew, gress: bootsBonus });
      gressEarned += bootsBonus;
    }
  }
  next = {
    ...next,
    todayCredit: { day: snapshot.today, steps: todayAward.watermark },
    todayJoggingCredit: { day: snapshot.today, steps: Math.max(joggingCredit, joggingTotal) },
    lastTodaySteps: snapshot.todaySteps,
  };

  const credited = new Set(next.creditedWorkoutIds);
  for (const workout of snapshot.workouts) {
    if (credited.has(workout.id)) {
      continue;
    }
    credited.add(workout.id);
    if (workout.kind === 'stepBased') {
      events.push({ type: 'workout', workout, gress: 0, skippedAsSteps: true });
      continue;
    }
    const trueAward = workoutTrueGress(workout);
    const award = workoutGress(workout, workoutPayoutRate(next, workout));
    if (award > 0) {
      events.push({ type: 'workout', workout, gress: award, skippedAsSteps: false });
      gressEarned += award;
      trueGressEarned += trueAward;
    } else {
      events.push({ type: 'workout', workout, gress: 0, skippedAsSteps: false });
    }
  }

  gressEarned = roundGress(gressEarned);
  trueGressEarned = roundGress(trueGressEarned);
  next = {
    ...next,
    gress: roundGress(next.gress + gressEarned),
    lifetimeGress: roundGress(next.lifetimeGress + gressEarned),
    trueGress: roundGress(next.trueGress + trueGressEarned),
    creditedWorkoutIds: Array.from(credited).slice(-400),
    lastSyncAt: now.toISOString(),
  };

  return { save: next, events, gressEarned };
}

export function roundGress(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatGress(value: number): string {
  return `${roundGress(value).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} 'Gress`;
}

export function formatRate(value: number): string {
  return `${roundGress(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 'Gress/step`;
}

export function formatTrueGress(value: number): string {
  return `${roundGress(value).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} True 'Gress`;
}

function creditSteps(credited: number, total: number, rate: number): { steps: number; gress: number; watermark: number } {
  const safeTotal = Math.max(0, Math.floor(total));
  const watermark = Math.max(credited, safeTotal);
  const steps = Math.max(0, safeTotal - credited);
  return {
    steps,
    gress: roundGress(steps * rate),
    watermark,
  };
}

function rollCreditsToCurrentDay(save: GameSave, snapshot: HealthSnapshot, now: Date): GameSave {
  const today = snapshot.today || localDateKey(now);
  const yesterday = snapshot.yesterday || yesterdayKey(now);

  if (save.todayCredit.day === today) {
    return {
      ...save,
      todayJoggingCredit:
        save.todayJoggingCredit?.day === today ? save.todayJoggingCredit : { day: today, steps: 0 },
      yesterdayCredit: save.yesterdayCredit.day === yesterday ? save.yesterdayCredit : { day: yesterday, steps: 0 },
    };
  }

  if (save.todayCredit.day === yesterday) {
    return {
      ...save,
      yesterdayCredit: { day: yesterday, steps: save.todayCredit.steps },
      todayCredit: { day: today, steps: 0 },
      todayJoggingCredit: { day: today, steps: 0 },
    };
  }

  return {
    ...save,
    yesterdayCredit: { day: yesterday, steps: 0 },
    todayCredit: { day: today, steps: 0 },
    todayJoggingCredit: { day: today, steps: 0 },
  };
}

export function migrateAllyCounts(raw: unknown): AllyCounts {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const next = { ...EMPTY_ALLIES };
  for (const ally of ALLIES) {
    const current = Number(source[ally.id]);
    if (Number.isFinite(current) && current > 0) {
      next[ally.id] = current;
    }
  }
  for (const [legacyId, allyId] of Object.entries(LEGACY_ALLY_ID_MAP) as [keyof typeof LEGACY_ALLY_ID_MAP, AllyId][]) {
    const legacyLevel = Number(source[legacyId]);
    if (next[allyId] === 0 && Number.isFinite(legacyLevel) && legacyLevel > 0) {
      next[allyId] = legacyLevel;
    }
  }
  return {
    snake: allyHighestLevel(next, 'snake'),
    duck: allyHighestLevel(next, 'duck'),
    fox: allyHighestLevel(next, 'fox'),
    beetle: allyHighestLevel(next, 'beetle'),
  };
}

export function migrateTrueGress(
  value: Partial<GameSave> & { upgrades?: Record<string, number>; allies?: Record<string, number> },
): number {
  if (typeof value.trueGress === 'number' && Number.isFinite(value.trueGress)) {
    return roundGress(Math.max(0, value.trueGress));
  }
  const lifetime = Number(value.lifetimeGress) || 0;
  const allies = migrateAllyCounts(value.allies ?? value.upgrades ?? {});
  const multiplier = allyMultiplier(allies);
  if (multiplier <= BASE_GRESS_PER_STEP) {
    return roundGress(lifetime);
  }
  return roundGress(lifetime / multiplier);
}

export function normalizeSave(raw: unknown, now: Date = new Date()): GameSave {
  const fallback = createInitialSave(now);
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }
  const value = raw as Partial<GameSave> & { upgrades?: Record<string, number>; allies?: Record<string, number> };
  return {
    ...fallback,
    ...value,
    version: 1,
    gress: Number(value.gress) || 0,
    lifetimeGress: Number(value.lifetimeGress) || 0,
    trueGress: migrateTrueGress(value),
    allies: migrateAllyCounts(value.allies ?? value.upgrades ?? {}),
    equipment: { ...EMPTY_EQUIPMENT, ...(value.equipment ?? {}) },
    todayCredit: value.todayCredit ?? fallback.todayCredit,
    todayJoggingCredit: value.todayJoggingCredit ?? fallback.todayJoggingCredit,
    yesterdayCredit: value.yesterdayCredit ?? fallback.yesterdayCredit,
    creditedWorkoutIds: Array.isArray(value.creditedWorkoutIds) ? value.creditedWorkoutIds : [],
    lastTodaySteps: Number(value.lastTodaySteps) || 0,
    lastYesterdaySteps: Number(value.lastYesterdaySteps) || 0,
    permissionPrompted: Boolean(value.permissionPrompted),
    useSimulator: Boolean(value.useSimulator),
  };
}
