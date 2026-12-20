import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { classifyWorkout } from '../health/classify';
import {
  allyCost,
  allyGressPerStep,
  allyMultiplier,
  allyUpgradeGain,
  applyHealthSync,
  buyAlly,
  bootsMultiplier,
  buyEquipment,
  createInitialSave,
  equipmentMultiplier,
  isJoggingSpeed,
  estimateWorkoutKcal,
  migrateTrueGress,
  normalizeSave,
  stepPayoutRate,
  workoutCalories,
  workoutGress,
  workoutPayoutRate,
  workoutTrueGress,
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
    joggingSteps: 0,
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
  it('defines one Gress as one step before allies or equipment', () => {
    const save = createInitialSave(now);
    assert.equal(allyMultiplier(save.allies), 1);
    assert.equal(stepPayoutRate(save), 1);
    const twoStepWorkout = workout({ id: 'eq-1', kind: 'other', energyKcal: KCAL_PER_STEP * 2 });
    assert.equal(workoutGress(twoStepWorkout, workoutPayoutRate(save, twoStepWorkout)), 2);
  });

  it('awards Gress for new steps and does not pay twice', () => {
    const first = applyHealthSync(createInitialSave(now), snapshot({ todaySteps: 1200 }), now);
    assert.equal(first.save.gress, 1200);
    assert.equal(first.save.trueGress, 1200);
    assert.equal(first.save.todayCredit.steps, 1200);

    const second = applyHealthSync(first.save, snapshot({ todaySteps: 1200 }), now);
    assert.equal(second.save.gress, 1200);
    assert.equal(second.save.trueGress, 1200);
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

  it('uses legs times highest level times threshold multipliers for each ally', () => {
    assert.equal(allyGressPerStep('snake', 0), 0);
    assert.equal(allyGressPerStep('snake', 1), 1);
    assert.equal(allyGressPerStep('duck', 1), 2);
    assert.equal(allyGressPerStep('fox', 1), 4);
    assert.equal(allyGressPerStep('beetle', 1), 6);
    assert.equal(allyGressPerStep('snake', 5), 1 * 5 * 1.25);
    assert.equal(allyUpgradeGain('snake', 0), 1);
    assert.equal(allyUpgradeGain('duck', 0), 2);
    assert.equal(allyUpgradeGain('fox', 1), 4);
    assert.equal(allyUpgradeGain('snake', 4), 2.25);
    assert.equal(allyUpgradeGain('snake', 5), 0);

    let save = applyHealthSync(createInitialSave(now), snapshot({ todaySteps: 100 }), now).save;
    save = { ...save, gress: 25 };
    save = buyAlly(save, 'snake');
    assert.equal(save.allies.snake, 1);
    assert.equal(save.gress, 0);
    assert.equal(allyMultiplier(save.allies), 2);
    assert.equal(allyCost('snake', 1), 40);

    const after = applyHealthSync(save, snapshot({ todaySteps: 200 }), now);
    assert.equal(after.gressEarned, 200);
    assert.equal(after.save.gress, 200);
    assert.equal(after.save.trueGress, 200);
  });

  it('lets equipment multiply only matching exercise types', () => {
    let save = createInitialSave(now);
    save = { ...save, gress: 200 };
    save = buyEquipment(save, 'trailPoles');
    save = buyEquipment(save, 'cyclingGloves');
    assert.equal(equipmentMultiplier(save.equipment, ['steps']), 1.1);
    assert.equal(equipmentMultiplier(save.equipment, ['cycling']), 1.2);
    assert.equal(stepPayoutRate(save), 1.1);

    const ride = workout({ id: 'ride-1', kind: 'other', activityType: 'cycling', energyKcal: 0.08 });
    const yoga = workout({ id: 'yoga-2', kind: 'other', activityType: 'yoga', energyKcal: 0.08 });
    assert.equal(workoutPayoutRate(save, ride), 1.2);
    assert.equal(workoutPayoutRate(save, yoga), 1);

    const afterSteps = applyHealthSync(save, snapshot({ todaySteps: 100 }), now);
    assert.equal(afterSteps.gressEarned, 110);
    assert.equal(afterSteps.save.trueGress, 100);

    const afterRide = applyHealthSync(afterSteps.save, snapshot({ todaySteps: 100, workouts: [ride, yoga] }), now);
    assert.equal(afterRide.gressEarned, 2.4 + 2);
    assert.equal(afterRide.save.trueGress, 104);
  });

  it('applies Boots of Speed only to steps credited while jogging or faster', () => {
    assert.equal(isJoggingSpeed(2.19), false);
    assert.equal(isJoggingSpeed(2.2), true);

    let save = createInitialSave(now);
    save = { ...save, gress: 50 };
    save = buyEquipment(save, 'bootsOfSpeed');
    assert.equal(bootsMultiplier(save.equipment), 1.25);
    assert.equal(stepPayoutRate(save), 1);

    const walking = applyHealthSync(save, snapshot({ todaySteps: 100, joggingSteps: 0 }), now);
    assert.equal(walking.gressEarned, 100);

    const jogging = applyHealthSync(walking.save, snapshot({ todaySteps: 180, joggingSteps: 80 }), now);
    assert.equal(jogging.gressEarned, 80 * 1.25);
    assert.equal(jogging.save.trueGress, 180);

    const again = applyHealthSync(jogging.save, snapshot({ todaySteps: 180, joggingSteps: 80 }), now);
    assert.equal(again.gressEarned, 0);
  });

  it('stacks ally and equipment multipliers', () => {
    let save = createInitialSave(now);
    save = { ...save, gress: 100 };
    save = buyAlly(save, 'snake');
    save = buyEquipment(save, 'cyclingGloves');
    const ride = workout({ id: 'ride-2', kind: 'other', activityType: 'cycling', energyKcal: 0.08 });
    assert.equal(workoutPayoutRate(save, ride), 2 * 1.2);
    const result = applyHealthSync(save, snapshot({ workouts: [ride] }), now);
    assert.equal(result.gressEarned, 4.8);
    assert.equal(result.save.trueGress, 2);
  });

  it('refuses an ally the player cannot afford', () => {
    const save = createInitialSave(now);
    const next = buyAlly(save, 'beetle');
    assert.equal(next.allies.beetle, 0);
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

  it('scales workout rewards with the current ally multiplier', () => {
    let save = createInitialSave(now);
    save = { ...save, gress: 25 };
    save = buyAlly(save, 'snake');
    const swim = workout({ id: 'swim-1', kind: 'other', activityType: 'swimming', energyKcal: 0.08, durationMinutes: 25 });
    assert.equal(workoutTrueGress(swim), 2);
    const result = applyHealthSync(save, snapshot({ workouts: [swim] }), now);
    assert.equal(result.gressEarned, 4);
    assert.equal(result.save.trueGress, 2);
  });

  it('does not reduce True Gress when allies are purchased', () => {
    let save = applyHealthSync(createInitialSave(now), snapshot({ todaySteps: 100 }), now).save;
    save = buyAlly(save, 'snake');
    assert.equal(save.trueGress, 100);
    assert.equal(save.gress, 75);
  });

  it('migrates True Gress and old ally ids onto the animal roster', () => {
    assert.equal(migrateTrueGress({ lifetimeGress: 500, allies: createInitialSave(now).allies }), 500);
    assert.equal(
      migrateTrueGress({
        lifetimeGress: 200,
        upgrades: { walkingStick: 1 },
      }),
      100,
    );
    const migrated = normalizeSave({
      lifetimeGress: 800,
      gress: 200,
      upgrades: { walkingStick: 2, trailShoes: 1, parkPass: 0, sunriseClub: 0 },
    });
    assert.equal(migrated.allies.snake, 2);
    assert.equal(migrated.allies.duck, 1);
    assert.equal(migrated.allies.fox, 0);
    assert.equal(migrated.equipment.trailPoles, 0);
    // snake level 2 adds 2, duck level 1 adds 2, placeholder rate = 1 + 2 + 2 = 5
    assert.equal(migrated.trueGress, 160);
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
