import { normalizeHostname } from '../config/hostname';

export function parseHttpUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/**
 * Replaces just the hostname of an already parsed URL, preserving userinfo,
 * any explicit port, path, query and fragment exactly as the URL parser
 * serialized them. Returns null when the result is not a valid HTTP(S) URL.
 */
export function replaceUrlHostname(url: URL, hostname: string): string | null {
  const href = url.href;
  const authorityStart = href.indexOf('//');
  if (authorityStart < 0) return null;
  const start = authorityStart + 2;

  let end = href.length;
  for (const delimiter of ['/', '?', '#']) {
    const index = href.indexOf(delimiter, start);
    if (index >= 0) end = Math.min(end, index);
  }

  const authority = href.slice(start, end);
  const at = authority.lastIndexOf('@');
  const userinfo = at >= 0 ? authority.slice(0, at + 1) : '';
  const hostAndPort = authority.slice(at + 1);
  const authorityMatch = /^(\[[^\]]+\]|[^:]+)(:\d*)?$/.exec(hostAndPort);
  if (!authorityMatch) return null;

  const port = authorityMatch[2] ?? '';
  const candidateHref = href.slice(0, start) + userinfo + hostname + port + href.slice(end);
  const candidate = parseHttpUrl(candidateHref);
  if (!candidate) return null;
  if (normalizeHostname(candidate.hostname) !== normalizeHostname(hostname)) return null;
  return candidate.href;
}
