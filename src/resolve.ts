import { normalizeHostname } from './config/hostname';
import type { ProviderConfig } from './config/types';
import { isEligibleHealth, type HealthChecker } from './health/health';
import { findProviderForHostname, isAlternativeHostname, isExcludedHostname } from './providers/match';
import {
  isHostEnabled,
  isProviderEnabled,
  orderHosts,
  type Preferences,
} from './settings/preferences';
import { parseHttpUrl, replaceUrlHostname } from './transform/url';

export const DEFAULT_OVERALL_DEADLINE_MS = 8000;

export type ResolveReason =
  | 'transformed'
  | 'invalid-url'
  | 'already-transformed'
  | 'excluded'
  | 'disabled'
  | 'unsupported-provider'
  | 'provider-disabled'
  | 'no-eligible-host';

export interface ResolveResult {
  originalUrl: string;
  url: string;
  changed: boolean;
  reason: ResolveReason;
  providerId?: string;
  providerName?: string;
  hostname?: string;
  hostIndex?: number;
  usedFallback?: boolean;
}

export interface ResolveOptions {
  config: ProviderConfig;
  preferences: Preferences;
  health: HealthChecker;
  now?: () => number;
  overallDeadlineMs?: number;
}

function unchanged(originalUrl: string, reason: ResolveReason): ResolveResult {
  return { originalUrl, url: originalUrl, changed: false, reason };
}

/**
 * Shared entry point for every copy flow. Never throws: unparseable input,
 * disabled configuration, exhausted hosts and failed checks all return the
 * original URL unchanged.
 */
export async function resolveReplacementUrl(
  originalUrl: string,
  options: ResolveOptions,
): Promise<ResolveResult> {
  const { config, preferences, health } = options;
  const now = options.now ?? Date.now;

  if (!preferences.enabled) return unchanged(originalUrl, 'disabled');

  const parsed = parseHttpUrl(originalUrl);
  if (!parsed) return unchanged(originalUrl, 'invalid-url');

  const hostname = normalizeHostname(parsed.hostname);
  if (isAlternativeHostname(config, hostname)) {
    return unchanged(originalUrl, 'already-transformed');
  }
  if (isExcludedHostname(preferences.excludedDomains, hostname)) {
    return unchanged(originalUrl, 'excluded');
  }

  const match = findProviderForHostname(config, hostname);
  if (!match) return unchanged(originalUrl, 'unsupported-provider');
  if (!isProviderEnabled(preferences, match.provider)) {
    return unchanged(originalUrl, 'provider-disabled');
  }

  const deadline = now() + (options.overallDeadlineMs ?? DEFAULT_OVERALL_DEADLINE_MS);
  const hosts = orderHosts(preferences, match.provider);
  for (let index = 0; index < hosts.length; index += 1) {
    const host = hosts[index];
    if (!host) continue;
    if (!isHostEnabled(preferences, match.provider.id, host)) continue;

    let record = health.getCached(host.hostname, match.provider.healthCheck.mode);
    if (!record) {
      if (now() >= deadline) break;
      try {
        record = await health.check(host.hostname, match.provider.healthCheck, { deadline });
      } catch {
        continue;
      }
    }
    if (!isEligibleHealth(record)) continue;

    const replacement = replaceUrlHostname(parsed, host.hostname);
    if (!replacement) continue;

    return {
      originalUrl,
      url: replacement,
      changed: replacement !== originalUrl,
      reason: 'transformed',
      providerId: match.provider.id,
      providerName: match.provider.name,
      hostname: host.hostname,
      hostIndex: index,
      usedFallback: index > 0,
    };
  }

  return unchanged(originalUrl, 'no-eligible-host');
}
