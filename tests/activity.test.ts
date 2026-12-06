import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_KEY,
  RecentActivity,
  toActivityEntry,
} from '../src/activity/activity';
import type { ResolveResult } from '../src/resolve';
import type { StorageArea } from '../src/settings/storage';

function result(overrides: Partial<ResolveResult> = {}): ResolveResult {
  return {
    originalUrl: 'https://x.com/user/status/1?secret=abc',
    url: 'https://fixupx.com/user/status/1?secret=abc',
    changed: true,
    reason: 'transformed',
    providerId: 'x',
    providerName: 'Twitter / X',
    hostname: 'fixupx.com',
    hostIndex: 0,
    ...overrides,
  };
}

class MemoryStorage implements StorageArea {
  data: Record<string, unknown> = {};
  async get(key: string): Promise<Record<string, unknown>> {
    return { [key]: this.data[key] };
  }
  async set(items: Record<string, unknown>): Promise<void> {
    Object.assign(this.data, structuredClone(items));
  }
}

describe('recent activity', () => {
  it('records provider and host metadata without the copied URL', () => {
    const entry = toActivityEntry(result(), 1234);
    expect(entry).toEqual({
      at: 1234,
      outcome: 'transformed',
      providerName: 'Twitter / X',
      hostname: 'fixupx.com',
    });
    expect(JSON.stringify(entry)).not.toContain('status/1');
    expect(JSON.stringify(entry)).not.toContain('secret');

    expect(toActivityEntry(result({ changed: false, reason: 'no-eligible-host' }), 2)).toEqual({
      at: 2,
      outcome: 'original',
      providerName: 'Twitter / X',
    });
  });

  it('keeps the newest entries first and respects the limit', async () => {
    const area = new MemoryStorage();
    const activity = new RecentActivity(area, () => 1, 2);
    await activity.record(result({ hostname: 'a.test' }));
    await activity.record(result({ hostname: 'b.test' }));
    await activity.record(result({ hostname: 'c.test' }));
    expect((await activity.list()).map((entry) => entry.hostname)).toEqual(['c.test', 'b.test']);
    expect(area.data[ACTIVITY_KEY]).toEqual(await activity.list());
  });

  it('reloads session entries and drops unknown fields, including URLs', async () => {
    const area = new MemoryStorage();
    area.data[ACTIVITY_KEY] = [
      { at: 5, outcome: 'transformed', hostname: 'a.test', url: 'https://secret.test/x' },
      { at: 6, outcome: 'original', providerName: 'Example' },
      { at: 7, outcome: 'broken' },
      'garbage',
    ];
    const activity = new RecentActivity(area, () => 8);
    expect(await activity.list()).toEqual([
      { at: 5, outcome: 'transformed', hostname: 'a.test' },
      { at: 6, outcome: 'original', providerName: 'Example' },
    ]);
  });
});
