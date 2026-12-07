import type { ProviderConfig } from '../config/types';
import { browser } from '../platform/browser';
import { normalizePreferences, type Preferences } from './preferences';

export const PREFERENCES_KEY = 'preferences';

/** Minimal storage surface, so tests can use an in-memory implementation. */
export interface StorageArea {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export function storageArea(area: 'local' | 'session' = 'local'): StorageArea {
  return {
    async get(key) {
      return (await browser.storage[area].get(key)) as Record<string, unknown>;
    },
    async set(items) {
      await browser.storage[area].set(items);
    },
  };
}

export async function loadPreferences(
  area: StorageArea,
  config: ProviderConfig,
): Promise<Preferences> {
  const stored = await area.get(PREFERENCES_KEY);
  return normalizePreferences(stored[PREFERENCES_KEY], config);
}

export async function savePreferences(area: StorageArea, preferences: Preferences): Promise<void> {
  await area.set({ [PREFERENCES_KEY]: preferences });
}
