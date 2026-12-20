import AsyncStorage from '@react-native-async-storage/async-storage';

import { SIMULATOR_KEY } from '../game/constants';
import { localDateKey, yesterdayKey } from '../game/dates';
import type { HealthSnapshot, HealthWorkout } from '../game/types';
import { classifyWorkout } from './classify';
import type { HealthClient, PermissionState } from './types';

export type SimulatorState = {
  today: string;
  todaySteps: number;
  yesterdaySteps: number;
  joggingSteps: number;
  simulateJogging: boolean;
  workouts: HealthWorkout[];
};

const listeners = new Set<() => void>();

export function subscribeSimulator(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit() {
  listeners.forEach((listener) => listener());
}

function emptyState(now: Date = new Date()): SimulatorState {
  return {
    today: localDateKey(now),
    todaySteps: 0,
    yesterdaySteps: 0,
    joggingSteps: 0,
    simulateJogging: false,
    workouts: [],
  };
}

export async function loadSimulatorState(now: Date = new Date()): Promise<SimulatorState> {
  const today = localDateKey(now);
  try {
    const raw = await AsyncStorage.getItem(SIMULATOR_KEY);
    if (!raw) {
      return emptyState(now);
    }
    const parsed = JSON.parse(raw) as SimulatorState;
    if (parsed.today === today) {
      return {
        today,
        todaySteps: parsed.todaySteps ?? 0,
        yesterdaySteps: parsed.yesterdaySteps ?? 0,
        joggingSteps: parsed.joggingSteps ?? 0,
        simulateJogging: Boolean(parsed.simulateJogging),
        workouts: parsed.workouts ?? [],
      };
    }
    if (parsed.today === yesterdayKey(now)) {
      return {
        today,
        todaySteps: 0,
        yesterdaySteps: parsed.todaySteps ?? 0,
        joggingSteps: 0,
        simulateJogging: Boolean(parsed.simulateJogging),
        workouts: (parsed.workouts ?? []).filter((workout) => workout.endDate.slice(0, 10) >= yesterdayKey(now)),
      };
    }
    return emptyState(now);
  } catch {
    return emptyState(now);
  }
}

async function saveSimulatorState(state: SimulatorState): Promise<void> {
  await AsyncStorage.setItem(SIMULATOR_KEY, JSON.stringify(state));
  emit();
}

export async function addSimulatedSteps(steps: number): Promise<SimulatorState> {
  const state = await loadSimulatorState();
  const added = Math.max(0, Math.floor(steps));
  const next = {
    ...state,
    todaySteps: state.todaySteps + added,
    joggingSteps: state.joggingSteps + (state.simulateJogging ? added : 0),
  };
  await saveSimulatorState(next);
  return next;
}

export async function addSimulatedWorkout(activityType: string, minutes: number, energyKcal: number | null): Promise<SimulatorState> {
  const state = await loadSimulatorState();
  const end = new Date();
  const start = new Date(end.getTime() - minutes * 60000);
  const workout: HealthWorkout = {
    id: `sim-${activityType}-${end.getTime()}`,
    activityType,
    startDate: start.toISOString(),
    endDate: end.toISOString(),
    durationMinutes: minutes,
    energyKcal,
    kind: classifyWorkout(activityType),
  };
  const extraSteps = workout.kind === 'stepBased' ? Math.round(minutes * 110) : 0;
  const next = {
    ...state,
    todaySteps: state.todaySteps + extraSteps,
    joggingSteps: state.joggingSteps + (state.simulateJogging ? extraSteps : 0),
    workouts: [...state.workouts, workout],
  };
  await saveSimulatorState(next);
  return next;
}

let liveWalkTimer: ReturnType<typeof setInterval> | null = null;

export function isLiveWalkRunning(): boolean {
  return liveWalkTimer != null;
}

export async function setSimulatedJogging(enabled: boolean): Promise<SimulatorState> {
  const state = await loadSimulatorState();
  const next = { ...state, simulateJogging: enabled };
  await saveSimulatorState(next);
  return next;
}

export function startSimulatedLiveWalk(stepsPerSecond = 2): void {
  if (liveWalkTimer) {
    return;
  }
  liveWalkTimer = setInterval(() => {
    void addSimulatedSteps(stepsPerSecond);
  }, 1000);
  emit();
}

export function stopSimulatedLiveWalk(): void {
  if (!liveWalkTimer) {
    return;
  }
  clearInterval(liveWalkTimer);
  liveWalkTimer = null;
  emit();
}

export async function resetSimulator(): Promise<SimulatorState> {
  stopSimulatedLiveWalk();
  const next = emptyState();
  await saveSimulatorState(next);
  return next;
}

export function createSimulatorClient(): HealthClient {
  return {
    platformLabel: 'Development simulator',
    async getPermissionState() {
      return 'granted';
    },
    async requestPermissions() {
      return 'granted';
    },
    async readSnapshot() {
      const state = await loadSimulatorState();
      const snapshot: HealthSnapshot = {
        today: state.today,
        yesterday: yesterdayKey(),
        todaySteps: state.todaySteps,
        yesterdaySteps: state.yesterdaySteps,
        joggingSteps: state.joggingSteps,
        workouts: state.workouts,
      };
      return snapshot;
    },
    async openSettings() {
      return;
    },
  };
}

export function simulatorPermissionState(): PermissionState {
  return 'granted';
}
