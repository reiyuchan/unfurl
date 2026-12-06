import rawConfig from '../config/providers.json';
import { parseProviderConfig } from '../src/config/parse';
import type { ProviderConfig } from '../src/config/types';
import { defaultPreferences, type Preferences } from '../src/settings/preferences';

const parsed = parseProviderConfig(rawConfig);
if (!parsed.config) throw new Error('bundled config is invalid in test setup');

export const bundledConfig: ProviderConfig = parsed.config;

export function preferences(overrides: Partial<Preferences> = {}): Preferences {
  return { ...defaultPreferences(bundledConfig), ...overrides };
}

export function response(status = 200): Response {
  return new Response(null, { status });
}

export function hangingFetch(): typeof fetch {
  return ((_input: RequestInfo | URL, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      const abort = () => reject(new DOMException('Aborted', 'AbortError'));
      if (!signal) return;
      if (signal.aborted) abort();
      else signal.addEventListener('abort', abort, { once: true });
    })) as typeof fetch;
}

/** One provider with three alt hosts, short timeouts and a predictable health config. */
export function testConfig(options: { timeoutMs?: number } = {}): ProviderConfig {
  return {
    version: 1,
    providers: [
      {
        id: 'example',
        name: 'Example',
        enabledByDefault: true,
        sourceDomains: ['source.test'],
        hosts: [
          { id: 'primary', hostname: 'a.test', enabledByDefault: true },
          { id: 'secondary', hostname: 'b.test', enabledByDefault: true },
          { id: 'tertiary', hostname: 'c.test', enabledByDefault: true },
        ],
        healthCheck: {
          mode: 'reachability',
          timeoutMs: options.timeoutMs ?? 20,
          successTtlSeconds: 300,
          failureTtlSeconds: 60,
        },
      },
    ],
  };
}

export function testPreferences(config: ProviderConfig = testConfig()): Preferences {
  return defaultPreferences(config);
}
