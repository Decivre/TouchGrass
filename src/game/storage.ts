import AsyncStorage from '@react-native-async-storage/async-storage';

import { SAVE_KEY } from './constants';
import { createInitialSave, normalizeSave } from './engine';
import type { GameSave } from './types';

export async function loadSave(): Promise<GameSave> {
  try {
    const raw = await AsyncStorage.getItem(SAVE_KEY);
    if (!raw) {
      return createInitialSave();
    }
    const parsed = JSON.parse(raw);
    const save = normalizeSave(parsed);
    const record = parsed as { trueGress?: unknown; allies?: Record<string, unknown>; equipment?: unknown };
    const alliesNeedMigration =
      !record.allies ||
      typeof record.allies !== 'object' ||
      !('snake' in record.allies) ||
      'walkingStick' in record.allies;
    if (
      parsed &&
      typeof parsed === 'object' &&
      (typeof record.trueGress !== 'number' || alliesNeedMigration || !record.equipment)
    ) {
      await persistSave(save);
    }
    return save;
  } catch {
    return createInitialSave();
  }
}

export async function persistSave(save: GameSave): Promise<void> {
  await AsyncStorage.setItem(SAVE_KEY, JSON.stringify(save));
}

export async function clearSave(): Promise<void> {
  await AsyncStorage.removeItem(SAVE_KEY);
}
