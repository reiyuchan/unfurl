import { parseHttpUrl } from '../transform/url';
import type { ProviderConfig } from '../config/types';
import { findProviderForHostname, isAlternativeHostname } from '../providers/match';

/**
 * Returns the URL only when the copied text is exactly one supported HTTP(S)
 * URL. Prose, multiple URLs, files and other schemes yield null.
 */
export function extractSingleHttpUrl(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  // Reject a list of URLs even when it has no separating whitespace.
  if (trimmed.split('://').length !== 2) return null;
  const parsed = parseHttpUrl(trimmed);
  return parsed ? trimmed : null;
}

export function isTransformableText(text: string, config: ProviderConfig): boolean {
  const candidate = extractSingleHttpUrl(text);
  if (!candidate) return false;
  const parsed = parseHttpUrl(candidate);
  if (!parsed) return false;
  if (isAlternativeHostname(config, parsed.hostname)) return false;
  return findProviderForHostname(config, parsed.hostname) !== null;
}
