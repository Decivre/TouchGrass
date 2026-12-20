import { AppState, Platform } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { createInitialSave, applyHealthSync, buyAlly, buyEquipment, stepPayoutRate } from '../game/engine';
import { loadSave, persistSave } from '../game/storage';
import type { AllyId, EquipmentId, GameSave, SyncEvent } from '../game/types';
import { createHealthClient, createNativeHealthClient } from '../health';
import { requestLiveStepPermissions, startLiveStepWatch } from '../health/liveSteps';
import {
  getMotionPermissionState,
  requestMotionPermission,
  startMotionWatch,
  type MotionPermissionState,
} from '../health/motion';
import { subscribeSimulator } from '../health/simulator';
import type { PermissionState } from '../health/types';

type GameContextValue = {
  ready: boolean;
  save: GameSave;
  todaySteps: number;
  gressPerStep: number;
  permission: PermissionState;
  motionPermission: MotionPermissionState;
  jogging: boolean;
  sourceLabel: string;
  lastEvents: SyncEvent[];
  lastError: string | null;
  simulatorAvailable: boolean;
  syncNow: () => Promise<void>;
  requestHealthAccess: () => Promise<void>;
  requestMotionAccess: () => Promise<void>;
  openHealthSettings: () => Promise<void>;
  purchaseAlly: (id: AllyId) => Promise<void>;
  purchaseEquipment: (id: EquipmentId) => Promise<void>;
  setUseSimulator: (enabled: boolean) => Promise<void>;
};

const GameContext = createContext<GameContextValue | null>(null);

export function simulatorAvailable(): boolean {
  return __DEV__ || Platform.OS === 'web';
}

export function GameProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [save, setSave] = useState<GameSave>(createInitialSave());
  const [permission, setPermission] = useState<PermissionState>('unknown');
  const [motionPermission, setMotionPermission] = useState<MotionPermissionState>('unknown');
  const [jogging, setJogging] = useState(false);
  const [motionEpoch, setMotionEpoch] = useState(0);
  const [lastEvents, setLastEvents] = useState<SyncEvent[]>([]);
  const [lastError, setLastError] = useState<string | null>(null);
  const saveRef = useRef(save);
  const syncing = useRef<Promise<void> | null>(null);
  const liveTodayRef = useRef(0);
  const joggingTodayRef = useRef(0);
  const joggingRef = useRef(false);

  saveRef.current = save;

  const usingSimulator = save.useSimulator || Platform.OS === 'web';
  const client = useMemo(() => createHealthClient(usingSimulator), [usingSimulator]);

  const commit = useCallback(async (next: GameSave) => {
    saveRef.current = next;
    setSave(next);
    await persistSave(next);
  }, []);

  const refreshPermission = useCallback(async () => {
    if (usingSimulator) {
      setPermission('granted');
      return 'granted' as const;
    }
    const state = await createNativeHealthClient().getPermissionState();
    setPermission(state);
    return state;
  }, [usingSimulator]);

  const syncNow = useCallback(async () => {
    if (syncing.current) {
      return syncing.current;
    }
    const run = (async () => {
      try {
        setLastError(null);
        const state = await refreshPermission();
        if (!usingSimulator && state !== 'granted') {
          return;
        }
        const snapshot = await client.readSnapshot();
        snapshot.todaySteps = Math.max(snapshot.todaySteps, liveTodayRef.current);
        snapshot.joggingSteps = Math.max(snapshot.joggingSteps ?? 0, joggingTodayRef.current);
        liveTodayRef.current = snapshot.todaySteps;
        joggingTodayRef.current = snapshot.joggingSteps;
        const result = applyHealthSync(saveRef.current, snapshot);
        setLastEvents(result.events);
        await commit(result.save);
      } catch (error) {
        setLastError(error instanceof Error ? error.message : 'Could not read health data.');
      }
    })();
    syncing.current = run;
    try {
      await run;
    } finally {
      syncing.current = null;
    }
  }, [client, commit, refreshPermission, usingSimulator]);

  const requestHealthAccess = useCallback(async () => {
    try {
      setLastError(null);
      const native = createNativeHealthClient();
      const state = await native.requestPermissions();
      await requestLiveStepPermissions();
      setPermission(state);
      await commit({ ...saveRef.current, permissionPrompted: true });
      if (state === 'granted') {
        await syncNow();
      }
    } catch (error) {
      setLastError(error instanceof Error ? error.message : 'Permission request failed.');
    }
  }, [commit, syncNow]);

  const requestMotionAccess = useCallback(async () => {
    const state = await requestMotionPermission();
    setMotionPermission(state);
    if (state === 'granted') {
      setMotionEpoch((value) => value + 1);
    }
  }, []);

  const openHealthSettings = useCallback(async () => {
    await createNativeHealthClient().openSettings();
  }, []);

  const purchaseAlly = useCallback(
    async (id: AllyId) => {
      const next = buyAlly(saveRef.current, id);
      await commit(next);
    },
    [commit],
  );

  const purchaseEquipment = useCallback(
    async (id: EquipmentId) => {
      const next = buyEquipment(saveRef.current, id);
      await commit(next);
    },
    [commit],
  );

  const setUseSimulator = useCallback(
    async (enabled: boolean) => {
      await commit({ ...saveRef.current, useSimulator: enabled });
    },
    [commit],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await loadSave();
      if (cancelled) {
        return;
      }
      const withSimulator = simulatorAvailable() && Platform.OS === 'web' ? { ...loaded, useSimulator: true } : loaded;
      saveRef.current = withSimulator;
      setSave(withSimulator);
      liveTodayRef.current = withSimulator.lastTodaySteps;
      joggingTodayRef.current = withSimulator.todayJoggingCredit?.steps ?? 0;
      if (withSimulator.useSimulator !== loaded.useSimulator || withSimulator.trueGress !== loaded.trueGress) {
        await persistSave(withSimulator);
      }
      if (withSimulator.useSimulator || Platform.OS === 'web') {
        setMotionPermission('unavailable');
      }
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) {
      return;
    }
    void refreshPermission().then((state) => {
      if (usingSimulator || state === 'granted') {
        void syncNow();
      }
    });
  }, [ready, refreshPermission, syncNow, usingSimulator]);

  useEffect(() => {
    if (!ready) {
      return;
    }

    let stopLive: (() => void) | undefined;
    let stopMotion: (() => void) | undefined;
    let active = AppState.currentState === 'active';

    const startLive = () => {
      if (usingSimulator || stopLive) {
        return;
      }
      void startMotionWatch((reading) => {
        joggingRef.current = reading.jogging;
        setJogging(reading.jogging);
      }).then(async (stop) => {
        setMotionPermission(await getMotionPermissionState());
        if (!active) {
          stop();
          return;
        }
        stopMotion = stop;
      });
      void startLiveStepWatch(
        {
          onLiveTodaySteps: (todaySteps) => {
            const previous = liveTodayRef.current;
            const delta = Math.max(0, todaySteps - previous);
            liveTodayRef.current = Math.max(previous, todaySteps);
            if (joggingRef.current && delta > 0) {
              joggingTodayRef.current += delta;
            }
            void syncNow();
          },
          onHealthStoreChanged: () => {
            void syncNow();
          },
        },
        Math.max(saveRef.current.lastTodaySteps, liveTodayRef.current),
      ).then((stop) => {
        if (!active) {
          stop();
          return;
        }
        stopLive = stop;
      });
    };

    const stopLiveWatch = () => {
      stopLive?.();
      stopLive = undefined;
      stopMotion?.();
      stopMotion = undefined;
      joggingRef.current = false;
      setJogging(false);
    };

    if (active) {
      startLive();
    }

    const sub = AppState.addEventListener('change', (status) => {
      active = status === 'active';
      if (active) {
        void syncNow();
        startLive();
      } else {
        stopLiveWatch();
      }
    });
    const workoutInterval = setInterval(() => {
      void syncNow();
    }, 60000);
    const unsubscribe = subscribeSimulator(() => {
      if (saveRef.current.useSimulator || Platform.OS === 'web') {
        void syncNow();
      }
    });
    return () => {
      sub.remove();
      clearInterval(workoutInterval);
      unsubscribe();
      stopLiveWatch();
    };
  }, [motionEpoch, ready, syncNow, usingSimulator]);

  const value = useMemo<GameContextValue>(
    () => ({
      ready,
      save,
      todaySteps: save.lastTodaySteps,
      gressPerStep: stepPayoutRate(save),
      permission,
      motionPermission,
      jogging,
      sourceLabel: client.platformLabel,
      lastEvents,
      lastError,
      simulatorAvailable: simulatorAvailable(),
      syncNow,
      requestHealthAccess,
      requestMotionAccess,
      openHealthSettings,
      purchaseAlly,
      purchaseEquipment,
      setUseSimulator,
    }),
    [
      client.platformLabel,
      lastError,
      lastEvents,
      jogging,
      motionPermission,
      permission,
      purchaseAlly,
      purchaseEquipment,
      ready,
      requestHealthAccess,
      requestMotionAccess,
      openHealthSettings,
      save,
      setUseSimulator,
      syncNow,
    ],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const value = useContext(GameContext);
  if (!value) {
    throw new Error('useGame must be used inside GameProvider');
  }
  return value;
}
