import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { classifyWorkout } from '../health/classify';
import {
  applyHealthSync,
  buyUpgrade,
  createInitialSave,
  gressPerStep,
  estimateWorkoutKcal,
  upgradeCost,
  workoutCalories,
  workoutGress,
} from './engine';
import { KCAL_PER_STEP } from './constants';
import type { HealthSnapshot, HealthWorkout } from './types';

const today = '2026-12-20';
const yesterday = '2026-12-19';
const now = new Date('2026-12-20T15:00:00');

function snapshot(partial: Partial<HealthSnapshot> = {}): HealthSnapshot {
  return {
    today,
    yesterday,
    todaySteps: 0,
    yesterdaySteps: 0,
    workouts: [],
    ...partial,
  };
}

function workout(partial: Partial<HealthWorkout> & Pick<HealthWorkout, 'id' | 'kind'>): HealthWorkout {
  return {
    activityType: partial.kind === 'stepBased' ? 'walking' : 'cycling',
    startDate: '2026-12-20T08:00:00.000Z',
    endDate: '2026-12-20T08:30:00.000Z',
    durationMinutes: 30,
    energyKcal: 200,
    ...partial,
  };
}

describe('TouchGrass engine', () => {
  it('defines one Gress as one step before upgrades or multipliers', () => {
    const save = createInitialSave(now);
    assert.equal(gressPerStep(save.upgrades), 1);
    const twoStepWorkout = workout({ id: 'eq-1', kind: 'other', energyKcal: KCAL_PER_STEP * 2 });
    assert.equal(workoutGress(twoStepWorkout, gressPerStep(save.upgrades)), 2);
  });

  it('awards Gress for new steps and does not pay twice', () => {
    const first = applyHealthSync(createInitialSave(now), snapshot({ todaySteps: 1200 }), now);
    assert.equal(first.save.gress, 1200);
    assert.equal(first.save.todayCredit.steps, 1200);

    const second = applyHealthSync(first.save, snapshot({ todaySteps: 1200 }), now);
    assert.equal(second.save.gress, 1200);
    assert.equal(second.gressEarned, 0);

    const third = applyHealthSync(second.save, snapshot({ todaySteps: 1500 }), now);
    assert.equal(third.save.gress, 1500);
    assert.equal(third.gressEarned, 300);
  });

  it('does not claw back Gress if the step total later drops', () => {
    const first = applyHealthSync(createInitialSave(now), snapshot({ todaySteps: 2000 }), now);
    const dropped = applyHealthSync(first.save, snapshot({ todaySteps: 1500 }), now);
    assert.equal(dropped.save.gress, 2000);
    const recovered = applyHealthSync(dropped.save, snapshot({ todaySteps: 2000 }), now);
    assert.equal(recovered.save.gress, 2000);
  });

  it('credits leftover yesterday steps after midnight', () => {
    const evening = applyHealthSync(
      createInitialSave(new Date('2026-12-19T21:00:00')),
      snapshot({ today: yesterday, yesterday: '2026-12-18', todaySteps: 4000 }),
      new Date('2026-12-19T21:00:00'),
    );
    const morning = applyHealthSync(
      evening.save,
      snapshot({ todaySteps: 800, yesterdaySteps: 5200 }),
      now,
    );
    assert.equal(morning.save.gress, 6000);
    assert.equal(morning.save.yesterdayCredit.steps, 5200);
    assert.equal(morning.save.todayCredit.steps, 800);
  });

  it('raises the step rate when an upgrade is purchased', () => {
    let save = applyHealthSync(createInitialSave(now), snapshot({ todaySteps: 100 }), now).save;
    save = { ...save, gress: 25 };
    save = buyUpgrade(save, 'walkingStick');
    assert.equal(save.upgrades.walkingStick, 1);
    assert.equal(save.gress, 0);
    assert.equal(gressPerStep(save.upgrades), 1.1);
    assert.equal(upgradeCost('walkingStick', 1), Math.floor(25 * 1.15));

    const after = applyHealthSync(save, snapshot({ todaySteps: 200 }), now);
    assert.equal(after.gressEarned, 110);
    assert.equal(after.save.gress, 110);
  });

  it('refuses an upgrade the player cannot afford', () => {
    const save = createInitialSave(now);
    const next = buyUpgrade(save, 'sunriseClub');
    assert.equal(next.upgrades.sunriseClub, 0);
    assert.equal(next.gress, 0);
  });

  it('skips step-based workouts so a recorded walk is not paid twice', () => {
    const result = applyHealthSync(
      createInitialSave(now),
      snapshot({
        todaySteps: 3000,
        workouts: [workout({ id: 'walk-1', kind: 'stepBased', activityType: 'walking' })],
      }),
      now,
    );
    assert.equal(result.save.gress, 3000);
    assert.equal(result.events.some((event) => event.type === 'workout' && event.skippedAsSteps), true);
  });

  it('pays non-step workouts from calories relative to one step', () => {
    const energyWorkout = workout({ id: 'bike-1', kind: 'other', energyKcal: 0.08, durationMinutes: 40 });
    assert.equal(workoutGress(energyWorkout, 1), 2);

    const recorded = workout({ id: 'bike-2', kind: 'other', energyKcal: 250, durationMinutes: 40 });
    assert.equal(workoutGress(recorded, 1), 250 / KCAL_PER_STEP);

    const durationWorkout = workout({
      id: 'yoga-1',
      kind: 'other',
      activityType: 'yoga',
      energyKcal: null,
      durationMinutes: 20,
    });
    const estimated = workoutCalories(durationWorkout);
    assert.equal(estimated.estimated, true);
    assert.equal(estimated.kcal, estimateWorkoutKcal('yoga', 20));
    assert.equal(workoutGress(durationWorkout, 1), Math.round((estimated.kcal / KCAL_PER_STEP) * 100) / 100);

    const result = applyHealthSync(
      createInitialSave(now),
      snapshot({ todaySteps: 100, workouts: [recorded, durationWorkout] }),
      now,
    );
    assert.equal(result.save.gress, 100 + workoutGress(recorded, 1) + workoutGress(durationWorkout, 1));

    const again = applyHealthSync(result.save, snapshot({ todaySteps: 100, workouts: [recorded, durationWorkout] }), now);
    assert.equal(again.save.gress, result.save.gress);
  });

  it('scales workout rewards with the current Gress-per-step rate', () => {
    let save = createInitialSave(now);
    save = { ...save, gress: 25 };
    save = buyUpgrade(save, 'walkingStick');
    const swim = workout({ id: 'swim-1', kind: 'other', energyKcal: 0.08, durationMinutes: 25 });
    const result = applyHealthSync(save, snapshot({ workouts: [swim] }), now);
    assert.equal(result.gressEarned, 2.2);
  });

  it('classifies walks and runs as step-based and cycling as other', () => {
    assert.equal(classifyWorkout('HKWorkoutActivityTypeWalking'), 'stepBased');
    assert.equal(classifyWorkout('running'), 'stepBased');
    assert.equal(classifyWorkout(79, 'android'), 'stepBased');
    assert.equal(classifyWorkout(8, 'android'), 'other');
    assert.equal(classifyWorkout(52, 'ios'), 'stepBased');
    assert.equal(classifyWorkout(13, 'ios'), 'other');
    assert.equal(classifyWorkout(37, 'ios'), 'stepBased');
    assert.equal(classifyWorkout(37, 'android'), 'stepBased');
    assert.equal(classifyWorkout('cycling'), 'other');
    assert.equal(classifyWorkout('traditionalStrengthTraining'), 'other');
  });
});
