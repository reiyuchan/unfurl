import { describe, expect, it } from 'vitest';
import {
  defaultPreferences,
  isHostEnabled,
  isProviderEnabled,
  mergePreferences,
  normalizePreferences,
  orderHosts,
} from '../src/settings/preferences';
import {
  loadPreferences,
  PREFERENCES_KEY,
  savePreferences,
  type StorageArea,
} from '../src/settings/storage';
import { bundledConfig, testConfig } from './helpers';

class MemoryStorage implements StorageArea {
  data: Record<string, unknown> = {};
  async get(key: string): Promise<Record<string, unknown>> {
    return { [key]: this.data[key] };
  }
  async set(items: Record<string, unknown>): Promise<void> {
    Object.assign(this.data, structuredClone(items));
  }
}

describe('settings storage', () => {
  it('falls back to bundled defaults', () => {
    const preferences = defaultPreferences(bundledConfig);
    expect(preferences.enabled).toBe(true);
    expect(preferences.contextMenuEnabled).toBe(true);
    expect(preferences.notificationsEnabled).toBe(true);
    expect(preferences.theme).toBe('system');
    expect(preferences.providers).toEqual({});
  });

  it('normalizes partial and hostile stored data', () => {
    const preferences = normalizePreferences(
      {
        enabled: false,
        providers: { bsky: false, unknown: true, pixiv: 'yes' },
        hosts: { bsky: { primary: false, nope: true } },
        excludedDomains: ['BSKY.APP.', 'bsky.app', 'bad host', 42],
        contextMenuEnabled: false,
        notificationsEnabled: false,
        theme: 'dark',
      },
      bundledConfig,
    );
    expect(preferences.enabled).toBe(false);
    expect(preferences.providers).toEqual({ bsky: false });
    expect(preferences.hosts).toEqual({ bsky: { primary: false } });
    expect(preferences.excludedDomains).toEqual(['bsky.app']);
    expect(preferences.theme).toBe('dark');
    expect(normalizePreferences('garbage', bundledConfig)).toEqual(defaultPreferences(bundledConfig));
    expect(normalizePreferences({ theme: 'neon' }, bundledConfig).theme).toBe('system');
  });

  it('applies provider and host overrides over config defaults', () => {
    const bsky = bundledConfig.providers.find((provider) => provider.id === 'bsky')!;
    const primary = bsky.hosts[0]!;
    expect(isProviderEnabled(defaultPreferences(bundledConfig), bsky)).toBe(true);
    expect(
      isProviderEnabled(
        normalizePreferences({ providers: { bsky: false } }, bundledConfig),
        bsky,
      ),
    ).toBe(false);
    expect(isHostEnabled(defaultPreferences(bundledConfig), 'bsky', primary)).toBe(true);
    expect(
      isHostEnabled(
        normalizePreferences({ hosts: { bsky: { primary: false } } }, bundledConfig),
        'bsky',
        primary,
      ),
    ).toBe(false);
  });

  it('normalizes host priority and appends unlisted hosts', () => {
    const config = testConfig();
    const provider = config.providers[0]!;
    const preferences = normalizePreferences(
      { hostOrder: { example: ['tertiary', 'primary', 'tertiary', 'nope'] } },
      config,
    );
    expect(preferences.hostOrder).toEqual({ example: ['tertiary', 'primary'] });
    expect(orderHosts(preferences, provider).map((host) => host.id)).toEqual([
      'tertiary',
      'primary',
      'secondary',
    ]);
    expect(orderHosts(defaultPreferences(config), provider).map((host) => host.id)).toEqual([
      'primary',
      'secondary',
      'tertiary',
    ]);
  });

  it('merges patches without mutating the current preferences', () => {
    const current = defaultPreferences(bundledConfig);
    const merged = mergePreferences(current, { enabled: false, theme: 'light' }, bundledConfig);
    expect(merged.enabled).toBe(false);
    expect(merged.theme).toBe('light');
    expect(current.enabled).toBe(true);
    expect(mergePreferences(current, null, bundledConfig)).toBe(current);
  });

  it('persists and reloads preferences through a storage area', async () => {
    const area = new MemoryStorage();
    const initial = await loadPreferences(area, bundledConfig);
    expect(initial).toEqual(defaultPreferences(bundledConfig));

    const changed = mergePreferences(
      initial,
      { providers: { bsky: false }, excludedDomains: ['reddit.com'], theme: 'dark' },
      bundledConfig,
    );
    await savePreferences(area, changed);
    expect(area.data[PREFERENCES_KEY]).toEqual(changed);
    // Nothing else may be persisted: no copied URLs, no health history.
    expect(Object.keys(area.data)).toEqual([PREFERENCES_KEY]);
    expect(await loadPreferences(area, bundledConfig)).toEqual(changed);
  });
});
