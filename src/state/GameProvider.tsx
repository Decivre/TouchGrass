import { AppState, Platform } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { createInitialSave, applyHealthSync, buyUpgrade, gressPerStep } from '../game/engine';
import { loadSave, persistSave } from '../game/storage';
import type { GameSave, SyncEvent, UpgradeId } from '../game/types';
import { createHealthClient, createNativeHealthClient } from '../health';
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
  purchase: (id: UpgradeId) => Promise<void>;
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

  const purchase = useCallback(
    async (id: UpgradeId) => {
      const next = buyUpgrade(saveRef.current, id);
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
      if (withSimulator.useSimulator !== loaded.useSimulator) {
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
    const sub = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        void syncNow();
      }
    });
    const interval = setInterval(() => {
      void syncNow();
    }, 60000);
    const unsubscribe = subscribeSimulator(() => {
      if (saveRef.current.useSimulator || Platform.OS === 'web') {
        void syncNow();
      }
    });
    return () => {
      sub.remove();
      clearInterval(interval);
      unsubscribe();
    };
  }, [ready, syncNow]);

  const value = useMemo<GameContextValue>(
    () => ({
      ready,
      save,
      todaySteps: save.lastTodaySteps,
      gressPerStep: gressPerStep(save.upgrades),
      permission,
      sourceLabel: client.platformLabel,
      lastEvents,
      lastError,
      simulatorAvailable: simulatorAvailable(),
      syncNow,
      requestHealthAccess,
      openHealthSettings,
      purchase,
      setUseSimulator,
    }),
    [
      client.platformLabel,
      lastError,
      lastEvents,
      permission,
      purchase,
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
