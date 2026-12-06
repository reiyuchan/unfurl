/** Hostnames are compared case-insensitively and without a trailing dot. */
export function normalizeHostname(hostname: string): string {
  const trimmed = hostname.trim().toLowerCase();
  return trimmed.endsWith('.') ? trimmed.slice(0, -1) : trimmed;
}

const LABEL = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

/**
 * Accepts a bare hostname only. Schemes, paths, ports, credentials, whitespace
 * and invalid labels are all rejected.
 */
export function isValidHostname(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value !== value.trim() || value.length === 0 || value.length > 253) return false;
  if (/\s/.test(value)) return false;
  const normalized = normalizeHostname(value);
  if (!normalized || normalized.length > 253) return false;
  return normalized.split('.').every((label) => label.length <= 63 && LABEL.test(label));
}

/** Exact domain match or a match on a real subdomain boundary. */
export function hostnameMatches(hostname: string, domain: string): boolean {
  const host = normalizeHostname(hostname);
  const base = normalizeHostname(domain);
  return host === base || host.endsWith(`.${base}`);
}
