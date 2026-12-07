import { describe, expect, it } from 'vitest';
import type { ProviderConfig } from '../src/config/types';
import { HealthChecker } from '../src/health/health';
import { resolveReplacementUrl } from '../src/resolve';
import type { Preferences } from '../src/settings/preferences';
import {
  preferences as bundledPreferences,
  bundledConfig,
  response,
  testConfig,
  testPreferences,
} from './helpers';

type Status = number | 'hang';

function fetchFor(statuses: Record<string, Status>, calls: string[]): typeof fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) => {
    const host = new URL(String(input)).hostname;
    calls.push(host);
    const status = statuses[host] ?? 200;
    if (status !== 'hang') return Promise.resolve(response(status));
    return new Promise<Response>((_resolve, reject) => {
      const abort = () => reject(new DOMException('Aborted', 'AbortError'));
      const signal = init?.signal;
      if (!signal) return;
      if (signal.aborted) abort();
      else signal.addEventListener('abort', abort, { once: true });
    });
  }) as typeof fetch;
}

async function resolve(
  url: string,
  options: {
    config?: ProviderConfig;
    preferences?: Preferences;
    statuses?: Record<string, Status>;
    overallDeadlineMs?: number;
    now?: () => number;
  } = {},
) {
  const config = options.config ?? testConfig();
  const calls: string[] = [];
  const now = options.now ?? (() => 1000);
  const health = new HealthChecker({
    fetchFn: fetchFor(options.statuses ?? {}, calls),
    now,
    random: () => 0.5,
  });
  const result = await resolveReplacementUrl(url, {
    config,
    preferences: options.preferences ?? testPreferences(config),
    health,
    now,
    overallDeadlineMs: options.overallDeadlineMs,
  });
  return { result, calls, health };
}

describe('resolver failover', () => {
  it('selects the first healthy host in configured order', async () => {
    const { result, calls } = await resolve('https://source.test/path?q=1#frag');
    expect(result.changed).toBe(true);
    expect(result.url).toBe('https://a.test/path?q=1#frag');
    expect(result.hostname).toBe('a.test');
    expect(result.usedFallback).toBe(false);
    expect(calls).toEqual(['a.test']);
  });

  it('honours a user host-priority override', async () => {
    const config = testConfig();
    const { result, calls } = await resolve('https://source.test/path', {
      preferences: {
        ...testPreferences(config),
        hostOrder: { example: ['secondary', 'primary'] },
      },
    });
    expect(result.url).toBe('https://b.test/path');
    expect(result.hostIndex).toBe(0);
    expect(calls).toEqual(['b.test']);
  });

  it('skips a disabled host when the priority override lists it first', async () => {
    const config = testConfig();
    const preferences = {
      ...testPreferences(config),
      hostOrder: { example: ['secondary', 'tertiary', 'primary'] },
      hosts: { example: { secondary: false } },
    };
    const { result } = await resolve('https://source.test/path', { preferences });
    expect(result.url).toBe('https://c.test/path');
    expect(result.hostname).toBe('c.test');
  });

  it('tries the next host after a confirmed failure', async () => {
    const { result, calls } = await resolve('https://source.test/path', {
      statuses: { 'a.test': 503 },
    });
    expect(result.url).toBe('https://b.test/path');
    expect(result.hostIndex).toBe(1);
    expect(result.usedFallback).toBe(true);
    expect(calls).toEqual(['a.test', 'b.test']);
  });

  it('tries the next host after a timeout', async () => {
    const { result } = await resolve('https://source.test/path', {
      config: testConfig({ timeoutMs: 10 }),
      statuses: { 'a.test': 'hang' },
    });
    expect(result.url).toBe('https://b.test/path');
  });

  it('skips a cached unhealthy host until its failure TTL expires', async () => {
    const config = testConfig();
    const preferences = testPreferences(config);
    const calls: string[] = [];
    const health = new HealthChecker({
      fetchFn: fetchFor({ 'a.test': 503 }, calls),
      now: () => 1000,
      random: () => 0.5,
    });
    const run = () =>
      resolveReplacementUrl('https://source.test/path', {
        config,
        preferences,
        health,
        now: () => 1000,
      });
    expect((await run()).url).toBe('https://b.test/path');
    expect((await run()).url).toBe('https://b.test/path');
    expect(calls).toEqual(['a.test', 'b.test']);
  });

  it('reuses cached healthy hosts', async () => {
    const config = testConfig();
    const preferences = testPreferences(config);
    const calls: string[] = [];
    const health = new HealthChecker({
      fetchFn: fetchFor({}, calls),
      now: () => 1000,
      random: () => 0.5,
    });
    const run = () =>
      resolveReplacementUrl('https://source.test/path', {
        config,
        preferences,
        health,
        now: () => 1000,
      });
    await run();
    await run();
    expect(calls).toEqual(['a.test']);
  });

  it('returns the original URL when every host fails', async () => {
    const { result, calls } = await resolve('https://source.test/path', {
      statuses: { 'a.test': 503, 'b.test': 500, 'c.test': 500 },
    });
    expect(result.url).toBe('https://source.test/path');
    expect(result.changed).toBe(false);
    expect(result.reason).toBe('no-eligible-host');
    expect(calls).toEqual(['a.test', 'b.test', 'c.test']);
  });

  it('stops at the overall deadline and returns the original URL', async () => {
    const started = Date.now();
    const { result, calls } = await resolve('https://source.test/path', {
      config: testConfig({ timeoutMs: 1000 }),
      statuses: { 'a.test': 'hang', 'b.test': 'hang', 'c.test': 'hang' },
      overallDeadlineMs: 20,
      now: Date.now,
    });
    expect(result.url).toBe('https://source.test/path');
    expect(result.reason).toBe('no-eligible-host');
    // A host may start in the final millisecond, but the third host must not.
    expect(calls.length).toBeGreaterThanOrEqual(1);
    expect(calls.length).toBeLessThan(3);
    expect(Date.now() - started).toBeLessThan(500);
  });

  it('skips disabled hosts and providers', async () => {
    const config = testConfig();
    const hostDisabled = await resolve('https://source.test/path', {
      config,
      preferences: { ...testPreferences(config), hosts: { example: { primary: false } } },
    });
    expect(hostDisabled.result.url).toBe('https://b.test/path');

    const providerDisabled = await resolve('https://source.test/path', {
      config,
      preferences: { ...testPreferences(config), providers: { example: false } },
    });
    expect(providerDisabled.result.url).toBe('https://source.test/path');
    expect(providerDisabled.result.reason).toBe('provider-disabled');
    expect(providerDisabled.calls).toEqual([]);
  });

  it('leaves unsupported, excluded, already transformed and invalid URLs alone', async () => {
    expect((await resolve('https://other.test/a')).result.reason).toBe('unsupported-provider');
    expect(
      (await resolve('https://source.test/a', {
        preferences: { ...testPreferences(testConfig()), excludedDomains: ['source.test'] },
      })).result.reason,
    ).toBe('excluded');
    expect((await resolve('https://a.test/a')).result.reason).toBe('already-transformed');
    expect((await resolve('not a url')).result.reason).toBe('invalid-url');
    expect((await resolve('ftp://source.test/a')).result.reason).toBe('invalid-url');
  });

  it('honors the global disable switch', async () => {
    const config = testConfig();
    const { result, calls } = await resolve('https://source.test/path', {
      config,
      preferences: { ...testPreferences(config), enabled: false },
    });
    expect(result.changed).toBe(false);
    expect(result.reason).toBe('disabled');
    expect(calls).toEqual([]);
  });

  it('uses the bundled configuration against real source domains', async () => {
    const { result } = await resolve('https://www.bsky.app/profile/alice/post/1?x=1', {
      config: bundledConfig,
      preferences: bundledPreferences(),
      statuses: { 'bskx.app': 200 },
    });
    expect(result.url).toBe('https://bskx.app/profile/alice/post/1?x=1');
    expect(result.providerId).toBe('bsky');
  });
});
