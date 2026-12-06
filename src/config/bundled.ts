import rawConfig from '../../config/providers.json';
import { parseProviderConfig } from './parse';
import type { ConfigIssue, ProviderConfig } from './types';

export interface BundledConfig {
  config: ProviderConfig;
  issues: ConfigIssue[];
}

let cached: BundledConfig | null = null;

/**
 * Loads and validates the bundled provider document once per context. A bad
 * provider is dropped; a broken root document disables transformation instead
 * of crashing the extension.
 */
export function loadBundledConfig(): BundledConfig {
  if (cached) return cached;
  const { config, issues } = parseProviderConfig(rawConfig);
  if (issues.length > 0) {
    console.warn('[Unfurl] provider configuration issues', issues);
  }
  cached = { config: config ?? { version: 1, providers: [] }, issues };
  return cached;
}
