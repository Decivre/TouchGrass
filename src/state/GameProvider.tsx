import { AppState, Platform } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { createInitialSave, applyHealthSync, buyAlly, buyEquipment, stepPayoutRate } from '../game/engine';
import { loadSave, persistSave } from '../game/storage';
import type { AllyId, EquipmentId, GameSave, SyncEvent } from '../game/types';
import { createHealthClient, createNativeHealthClient } from '../health';
import { requestLiveStepPermissions, startLiveStepWatch } from '../health/liveSteps';
import { subscribeSimulator } from '../health/simulator';
import type { PermissionState } from '../health/types';

type GameContextValue = {
  ready: boolean;
  save: GameSave;
  todaySteps: number;
  gressPerStep: number;
  permission: PermissionState;
  sourceLabel: string;
  lastEvents: SyncEvent[];
  lastError: string | null;
  simulatorAvailable: boolean;
  syncNow: () => Promise<void>;
  requestHealthAccess: () => Promise<void>;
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
  const [lastEvents, setLastEvents] = useState<SyncEvent[]>([]);
  const [lastError, setLastError] = useState<string | null>(null);
  const saveRef = useRef(save);
  const syncing = useRef<Promise<void> | null>(null);
  const liveTodayRef = useRef(0);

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
        liveTodayRef.current = snapshot.todaySteps;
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
      if (withSimulator.useSimulator !== loaded.useSimulator || withSimulator.trueGress !== loaded.trueGress) {
        await persistSave(withSimulator);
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
    let active = AppState.currentState === 'active';

    const startLive = () => {
      if (usingSimulator || stopLive) {
        return;
      }
      void startLiveStepWatch(
        {
          onLiveTodaySteps: (todaySteps) => {
            liveTodayRef.current = Math.max(liveTodayRef.current, todaySteps);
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
  }, [ready, syncNow, usingSimulator]);

  const value = useMemo<GameContextValue>(
    () => ({
      ready,
      save,
      todaySteps: save.lastTodaySteps,
      gressPerStep: stepPayoutRate(save),
      permission,
      sourceLabel: client.platformLabel,
      lastEvents,
      lastError,
      simulatorAvailable: simulatorAvailable(),
      syncNow,
      requestHealthAccess,
      openHealthSettings,
      purchaseAlly,
      purchaseEquipment,
      setUseSimulator,
    }),
    [
      client.platformLabel,
      lastError,
      lastEvents,
      permission,
      purchaseAlly,
      purchaseEquipment,
      ready,
      requestHealthAccess,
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
