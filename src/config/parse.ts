import { isValidHostname, normalizeHostname } from './hostname';
import type {
  ConfigIssue,
  ConfigParseResult,
  HealthCheckConfig,
  HostDefinition,
  ProviderConfig,
  ProviderDefinition,
} from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parseHealthCheck(raw: unknown, path: string, issues: ConfigIssue[]): HealthCheckConfig | null {
  if (!isRecord(raw)) {
    issues.push({ path, message: 'healthCheck must be an object' });
    return null;
  }
  if (raw.mode !== 'reachability') {
    issues.push({ path: `${path}.mode`, message: 'only "reachability" is supported' });
    return null;
  }
  const fields = ['timeoutMs', 'successTtlSeconds', 'failureTtlSeconds'] as const;
  for (const field of fields) {
    if (!isPositiveInteger(raw[field])) {
      issues.push({ path: `${path}.${field}`, message: 'must be a positive integer' });
      return null;
    }
  }
  return {
    mode: 'reachability',
    timeoutMs: raw.timeoutMs as number,
    successTtlSeconds: raw.successTtlSeconds as number,
    failureTtlSeconds: raw.failureTtlSeconds as number,
  };
}

function parseHost(
  raw: unknown,
  path: string,
  seenIds: Set<string>,
  issues: ConfigIssue[],
): HostDefinition | null {
  if (!isRecord(raw)) {
    issues.push({ path, message: 'host must be an object' });
    return null;
  }
  if (!isNonEmptyString(raw.id)) {
    issues.push({ path: `${path}.id`, message: 'must be a non-empty string' });
    return null;
  }
  if (seenIds.has(raw.id)) {
    issues.push({ path: `${path}.id`, message: `duplicate host id "${raw.id}"` });
    return null;
  }
  if (!isValidHostname(raw.hostname)) {
    issues.push({ path: `${path}.hostname`, message: 'must be a bare valid hostname' });
    return null;
  }
  if (typeof raw.enabledByDefault !== 'boolean') {
    issues.push({ path: `${path}.enabledByDefault`, message: 'must be a boolean' });
    return null;
  }
  seenIds.add(raw.id);
  return {
    id: raw.id,
    hostname: normalizeHostname(raw.hostname),
    enabledByDefault: raw.enabledByDefault,
  };
}

function parseProvider(
  raw: unknown,
  index: number,
  providerIds: Set<string>,
  sourceDomains: Set<string>,
  issues: ConfigIssue[],
): ProviderDefinition | null {
  const path = `providers[${index}]`;
  if (!isRecord(raw)) {
    issues.push({ path, message: 'provider must be an object' });
    return null;
  }
  if (!isNonEmptyString(raw.id)) {
    issues.push({ path: `${path}.id`, message: 'must be a non-empty string' });
    return null;
  }
  if (providerIds.has(raw.id)) {
    issues.push({ path: `${path}.id`, message: `duplicate provider id "${raw.id}"` });
    return null;
  }
  if (!isNonEmptyString(raw.name)) {
    issues.push({ path: `${path}.name`, message: 'must be a non-empty string' });
    return null;
  }
  if (typeof raw.enabledByDefault !== 'boolean') {
    issues.push({ path: `${path}.enabledByDefault`, message: 'must be a boolean' });
    return null;
  }
  if (!Array.isArray(raw.sourceDomains) || raw.sourceDomains.length === 0) {
    issues.push({ path: `${path}.sourceDomains`, message: 'must be a non-empty array' });
    return null;
  }

  const domains: string[] = [];
  for (let i = 0; i < raw.sourceDomains.length; i += 1) {
    const domain = raw.sourceDomains[i];
    if (!isValidHostname(domain)) {
      issues.push({ path: `${path}.sourceDomains[${i}]`, message: 'must be a bare valid hostname' });
      return null;
    }
    const normalized = normalizeHostname(domain);
    if (domains.includes(normalized)) {
      issues.push({ path: `${path}.sourceDomains[${i}]`, message: `duplicate source domain "${normalized}"` });
      return null;
    }
    if (sourceDomains.has(normalized)) {
      issues.push({ path: `${path}.sourceDomains[${i}]`, message: `source domain "${normalized}" is already used` });
      return null;
    }
    domains.push(normalized);
  }

  if (!Array.isArray(raw.hosts) || raw.hosts.length === 0) {
    issues.push({ path: `${path}.hosts`, message: 'must be a non-empty array' });
    return null;
  }
  const hostIds = new Set<string>();
  const hosts: HostDefinition[] = [];
  for (let i = 0; i < raw.hosts.length; i += 1) {
    const host = parseHost(raw.hosts[i], `${path}.hosts[${i}]`, hostIds, issues);
    if (!host) return null;
    hosts.push(host);
  }

  const healthCheck = parseHealthCheck(raw.healthCheck, `${path}.healthCheck`, issues);
  if (!healthCheck) return null;

  providerIds.add(raw.id);
  for (const domain of domains) sourceDomains.add(domain);
  return {
    id: raw.id,
    name: raw.name.trim(),
    enabledByDefault: raw.enabledByDefault,
    sourceDomains: domains,
    hosts,
    healthCheck,
  };
}

/**
 * Validates a provider configuration document. Invalid providers are rejected
 * individually; a malformed root document yields a null configuration.
 */
export function parseProviderConfig(raw: unknown): ConfigParseResult {
  const issues: ConfigIssue[] = [];
  if (!isRecord(raw)) {
    return { config: null, issues: [{ path: '', message: 'configuration must be an object' }] };
  }
  if (!isPositiveInteger(raw.version)) {
    return { config: null, issues: [{ path: 'version', message: 'must be a positive integer' }] };
  }
  if (!Array.isArray(raw.providers)) {
    return { config: null, issues: [{ path: 'providers', message: 'must be an array' }] };
  }

  const providerIds = new Set<string>();
  const sourceDomains = new Set<string>();
  const providers: ProviderDefinition[] = [];
  for (let i = 0; i < raw.providers.length; i += 1) {
    const provider = parseProvider(raw.providers[i], i, providerIds, sourceDomains, issues);
    if (provider) providers.push(provider);
  }
  return { config: { version: raw.version, providers }, issues };
}

export const EMPTY_CONFIG: ProviderConfig = { version: 1, providers: [] };
