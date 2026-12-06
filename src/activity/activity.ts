import type { ResolveResult } from '../resolve';
import type { StorageArea } from '../settings/storage';

export type ActivityOutcome = 'transformed' | 'original';

/** Metadata only: the copied URL is deliberately never recorded. */
export interface ActivityEntry {
  at: number;
  outcome: ActivityOutcome;
  providerName?: string;
  hostname?: string;
  usedFallback?: boolean;
}

export const ACTIVITY_KEY = 'recentActivity';
export const MAX_ACTIVITY_ENTRIES = 20;

export function toActivityEntry(result: ResolveResult, at: number): ActivityEntry {
  if (!result.changed) {
    return {
      at,
      outcome: 'original',
      ...(result.providerName ? { providerName: result.providerName } : {}),
    };
  }
  return {
    at,
    outcome: 'transformed',
    ...(result.providerName ? { providerName: result.providerName } : {}),
    ...(result.hostname ? { hostname: result.hostname } : {}),
    ...(result.usedFallback ? { usedFallback: true } : {}),
  };
}

function asEntry(value: unknown): ActivityEntry | null {
  if (typeof value !== 'object' || value === null) return null;
  const entry = value as Record<string, unknown>;
  if (typeof entry.at !== 'number') return null;
  if (entry.outcome !== 'transformed' && entry.outcome !== 'original') return null;
  if (entry.providerName !== undefined && typeof entry.providerName !== 'string') return null;
  if (entry.hostname !== undefined && typeof entry.hostname !== 'string') return null;
  if (entry.usedFallback !== undefined && typeof entry.usedFallback !== 'boolean') return null;
  return {
    at: entry.at,
    outcome: entry.outcome,
    ...(entry.providerName !== undefined ? { providerName: entry.providerName } : {}),
    ...(entry.hostname !== undefined ? { hostname: entry.hostname } : {}),
    ...(entry.usedFallback !== undefined ? { usedFallback: entry.usedFallback } : {}),
  };
}

/**
 * Bounded in-memory activity list, mirrored to session storage so it survives
 * a service-worker restart. Session storage is memory-backed and is not
 * written to disk; entries never contain URLs.
 */
export class RecentActivity {
  private entries: ActivityEntry[] = [];
  private loading: Promise<void> | null = null;

  constructor(
    private readonly area?: StorageArea,
    private readonly now: () => number = Date.now,
    private readonly limit = MAX_ACTIVITY_ENTRIES,
  ) {}

  load(): Promise<void> {
    this.loading ??= this.read();
    return this.loading;
  }

  private async read(): Promise<void> {
    if (!this.area) return;
    try {
      const stored = await this.area.get(ACTIVITY_KEY);
      const raw = stored[ACTIVITY_KEY];
      if (!Array.isArray(raw)) return;
      this.entries = raw
        .map(asEntry)
        .filter((entry): entry is ActivityEntry => entry !== null)
        .slice(0, this.limit);
    } catch (error) {
      console.warn('[Unfurl] could not load recent activity', error);
    }
  }

  async record(result: ResolveResult): Promise<void> {
    await this.load();
    this.entries = [toActivityEntry(result, this.now()), ...this.entries].slice(0, this.limit);
    if (!this.area) return;
    try {
      await this.area.set({ [ACTIVITY_KEY]: this.entries });
    } catch (error) {
      console.warn('[Unfurl] could not store recent activity', error);
    }
  }

  async list(): Promise<ActivityEntry[]> {
    await this.load();
    return this.entries.map((entry) => ({ ...entry }));
  }
}
