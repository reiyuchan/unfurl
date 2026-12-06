import { isValidHostname, normalizeHostname } from '../config/hostname';
import type { HostDefinition, ProviderConfig, ProviderDefinition } from '../config/types';

export type Theme = 'light' | 'dark' | 'system';

export interface Preferences {
  enabled: boolean;
  /** Explicit provider overrides; missing entries fall back to the bundled default. */
  providers: Record<string, boolean>;
  /** Explicit host overrides keyed by provider id, then host id. */
  hosts: Record<string, Record<string, boolean>>;
  /** Host priority override per provider id; unlisted hosts keep bundled order. */
  hostOrder: Record<string, string[]>;
  excludedDomains: string[];
  contextMenuEnabled: boolean;
  notificationsEnabled: boolean;
  theme: Theme;
}

export function defaultPreferences(_config: ProviderConfig): Preferences {
  return {
    enabled: true,
    providers: {},
    hosts: {},
    hostOrder: {},
    excludedDomains: [],
    contextMenuEnabled: true,
    notificationsEnabled: true,
    theme: 'system',
  };
}

function booleanOverrides(
  raw: unknown,
  allowedIds: readonly string[],
): Record<string, boolean> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const result: Record<string, boolean> = {};
  for (const id of allowedIds) {
    const value = (raw as Record<string, unknown>)[id];
    if (typeof value === 'boolean') result[id] = value;
  }
  return result;
}

/** Normalizes stored or partial preferences, dropping unknown and invalid data. */
export function normalizePreferences(raw: unknown, config: ProviderConfig): Preferences {
  const base = defaultPreferences(config);
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return base;
  const input = raw as Record<string, unknown>;

  const providers = booleanOverrides(
    input.providers,
    config.providers.map((provider) => provider.id),
  );

  const hosts: Record<string, Record<string, boolean>> = {};
  const rawHosts = input.hosts;
  if (typeof rawHosts === 'object' && rawHosts !== null && !Array.isArray(rawHosts)) {
    for (const provider of config.providers) {
      const providerHosts = booleanOverrides(
        (rawHosts as Record<string, unknown>)[provider.id],
        provider.hosts.map((host) => host.id),
      );
      if (Object.keys(providerHosts).length > 0) hosts[provider.id] = providerHosts;
    }
  }

  const excludedDomains: string[] = [];
  if (Array.isArray(input.excludedDomains)) {
    for (const value of input.excludedDomains) {
      if (!isValidHostname(value)) continue;
      const normalized = normalizeHostname(value);
      if (!excludedDomains.includes(normalized)) excludedDomains.push(normalized);
    }
  }

  const hostOrder: Record<string, string[]> = {};
  if (typeof input.hostOrder === 'object' && input.hostOrder !== null && !Array.isArray(input.hostOrder)) {
    for (const provider of config.providers) {
      const raw = (input.hostOrder as Record<string, unknown>)[provider.id];
      if (!Array.isArray(raw)) continue;
      const ids: string[] = [];
      for (const value of raw) {
        if (typeof value !== 'string') continue;
        if (!provider.hosts.some((host) => host.id === value)) continue;
        if (!ids.includes(value)) ids.push(value);
      }
      if (ids.length > 0) hostOrder[provider.id] = ids;
    }
  }

  const theme: Theme =
    input.theme === 'light' || input.theme === 'dark' || input.theme === 'system'
      ? input.theme
      : base.theme;

  return {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : base.enabled,
    providers,
    hosts,
    hostOrder,
    excludedDomains,
    contextMenuEnabled:
      typeof input.contextMenuEnabled === 'boolean'
        ? input.contextMenuEnabled
        : base.contextMenuEnabled,
    notificationsEnabled:
      typeof input.notificationsEnabled === 'boolean'
        ? input.notificationsEnabled
        : base.notificationsEnabled,
    theme,
  };
}

export function mergePreferences(
  current: Preferences,
  patch: unknown,
  config: ProviderConfig,
): Preferences {
  if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) return current;
  return normalizePreferences({ ...current, ...(patch as Record<string, unknown>) }, config);
}

export function isProviderEnabled(preferences: Preferences, provider: ProviderDefinition): boolean {
  return preferences.providers[provider.id] ?? provider.enabledByDefault;
}

export function isHostEnabled(
  preferences: Preferences,
  providerId: string,
  host: HostDefinition,
): boolean {
  return preferences.hosts[providerId]?.[host.id] ?? host.enabledByDefault;
}

/** Applies the user's priority override, then appends hosts it did not mention. */
export function orderHosts(
  preferences: Preferences,
  provider: ProviderDefinition,
): HostDefinition[] {
  const remaining = new Map(provider.hosts.map((host) => [host.id, host]));
  const ordered: HostDefinition[] = [];
  for (const id of preferences.hostOrder[provider.id] ?? []) {
    const host = remaining.get(id);
    if (!host) continue;
    ordered.push(host);
    remaining.delete(id);
  }
  for (const host of provider.hosts) {
    if (remaining.has(host.id)) ordered.push(host);
  }
  return ordered;
}
