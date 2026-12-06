import { hostnameMatches, normalizeHostname } from '../config/hostname';
import type { ProviderConfig, ProviderDefinition } from '../config/types';

export interface ProviderMatch {
  provider: ProviderDefinition;
  sourceDomain: string;
}

/** Returns the most specific configured domain match, breaking ties by config order. */
export function findProviderForHostname(
  config: ProviderConfig,
  hostname: string,
): ProviderMatch | null {
  const host = normalizeHostname(hostname);
  let best: ProviderMatch | null = null;
  for (const provider of config.providers) {
    for (const sourceDomain of provider.sourceDomains) {
      if (!hostnameMatches(host, sourceDomain)) continue;
      if (!best || sourceDomain.length > best.sourceDomain.length) {
        best = { provider, sourceDomain };
      }
    }
  }
  return best;
}

export function isAlternativeHostname(config: ProviderConfig, hostname: string): boolean {
  const host = normalizeHostname(hostname);
  return config.providers.some((provider) =>
    provider.hosts.some((hostDefinition) => normalizeHostname(hostDefinition.hostname) === host),
  );
}

export function isExcludedHostname(excludedDomains: readonly string[], hostname: string): boolean {
  return excludedDomains.some((domain) => hostnameMatches(hostname, domain));
}
