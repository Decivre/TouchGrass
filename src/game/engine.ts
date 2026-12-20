import {
  BASE_GRESS_PER_STEP,
  DEFAULT_WORKOUT_MET,
  EMPTY_UPGRADES,
  FALLBACK_BODY_MASS_KG,
  KCAL_PER_STEP,
  MIN_WORKOUT_MINUTES,
  UPGRADES,
} from './constants';
import { localDateKey, yesterdayKey } from './dates';
import type {
  GameSave,
  HealthSnapshot,
  HealthWorkout,
  SyncEvent,
  SyncResult,
  UpgradeCounts,
  UpgradeId,
} from './types';

export function createInitialSave(now: Date = new Date()): GameSave {
  const today = localDateKey(now);
  const yesterday = yesterdayKey(now);
  return {
    version: 1,
    gress: 0,
    lifetimeGress: 0,
    upgrades: { ...EMPTY_UPGRADES },
    todayCredit: { day: today, steps: 0 },
    yesterdayCredit: { day: yesterday, steps: 0 },
    creditedWorkoutIds: [],
    lastSyncAt: null,
    lastTodaySteps: 0,
    lastYesterdaySteps: 0,
    permissionPrompted: false,
    useSimulator: false,
  };
}

export function gressPerStep(upgrades: UpgradeCounts): number {
  return UPGRADES.reduce((rate, upgrade) => rate + upgrade.gressPerStep * (upgrades[upgrade.id] ?? 0), BASE_GRESS_PER_STEP);
}

export function upgradeMultiplier(upgrades: UpgradeCounts): number {
  return gressPerStep(upgrades) / BASE_GRESS_PER_STEP;
}

export function upgradeCost(id: UpgradeId, owned: number): number {
  const upgrade = UPGRADES.find((item) => item.id === id);
  if (!upgrade) {
    throw new Error(`Unknown upgrade: ${id}`);
  }
  return Math.floor(upgrade.baseCost * upgrade.costGrowth ** owned);
}

export function canBuyUpgrade(save: GameSave, id: UpgradeId): boolean {
  return save.gress >= upgradeCost(id, save.upgrades[id] ?? 0);
}

export function buyUpgrade(save: GameSave, id: UpgradeId): GameSave {
  const owned = save.upgrades[id] ?? 0;
  const cost = upgradeCost(id, owned);
  if (save.gress < cost) {
    return save;
  }
  return {
    ...save,
    gress: roundGress(save.gress - cost),
    upgrades: {
      ...save.upgrades,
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

export function workoutGress(workout: HealthWorkout, rate: number): number {
  if (workout.kind === 'stepBased') {
    return 0;
  }
  const { kcal } = workoutCalories(workout);
  if (kcal <= 0) {
    return 0;
  }
  // Step-equivalents × current 'Gress-per-step (base 1, then upgrades).
  return roundGress((kcal / KCAL_PER_STEP) * rate);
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
  const rate = gressPerStep(rolled.upgrades);
  const events: SyncEvent[] = [];
  let gressEarned = 0;
  let next = rolled;

  const yesterdayAward = creditSteps(next.yesterdayCredit.steps, snapshot.yesterdaySteps, rate);
  if (yesterdayAward.steps > 0) {
    events.push({ type: 'steps', day: snapshot.yesterday, steps: yesterdayAward.steps, gress: yesterdayAward.gress });
    gressEarned += yesterdayAward.gress;
  }
  next = {
    ...next,
    yesterdayCredit: { day: snapshot.yesterday, steps: yesterdayAward.watermark },
    lastYesterdaySteps: snapshot.yesterdaySteps,
  };

  const todayAward = creditSteps(next.todayCredit.steps, snapshot.todaySteps, rate);
  if (todayAward.steps > 0) {
    events.push({ type: 'steps', day: snapshot.today, steps: todayAward.steps, gress: todayAward.gress });
    gressEarned += todayAward.gress;
  }
  next = {
    ...next,
    todayCredit: { day: snapshot.today, steps: todayAward.watermark },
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
    const award = workoutGress(workout, rate);
    if (award > 0) {
      events.push({ type: 'workout', workout, gress: award, skippedAsSteps: false });
      gressEarned += award;
    } else {
      events.push({ type: 'workout', workout, gress: 0, skippedAsSteps: false });
    }
  }

  gressEarned = roundGress(gressEarned);
  next = {
    ...next,
    gress: roundGress(next.gress + gressEarned),
    lifetimeGress: roundGress(next.lifetimeGress + gressEarned),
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
      yesterdayCredit: save.yesterdayCredit.day === yesterday ? save.yesterdayCredit : { day: yesterday, steps: 0 },
    };
  }

  if (save.todayCredit.day === yesterday) {
    return {
      ...save,
      yesterdayCredit: { day: yesterday, steps: save.todayCredit.steps },
      todayCredit: { day: today, steps: 0 },
    };
  }

  return {
    ...save,
    yesterdayCredit: { day: yesterday, steps: 0 },
    todayCredit: { day: today, steps: 0 },
  };
}

export function normalizeSave(raw: unknown, now: Date = new Date()): GameSave {
  const fallback = createInitialSave(now);
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }
  const value = raw as Partial<GameSave>;
  return {
    ...fallback,
    ...value,
    version: 1,
    gress: Number(value.gress) || 0,
    lifetimeGress: Number(value.lifetimeGress) || 0,
    upgrades: { ...EMPTY_UPGRADES, ...(value.upgrades ?? {}) },
    todayCredit: value.todayCredit ?? fallback.todayCredit,
    yesterdayCredit: value.yesterdayCredit ?? fallback.yesterdayCredit,
    creditedWorkoutIds: Array.isArray(value.creditedWorkoutIds) ? value.creditedWorkoutIds : [],
    lastTodaySteps: Number(value.lastTodaySteps) || 0,
    lastYesterdaySteps: Number(value.lastYesterdaySteps) || 0,
    permissionPrompted: Boolean(value.permissionPrompted),
    useSimulator: Boolean(value.useSimulator),
  };
}
