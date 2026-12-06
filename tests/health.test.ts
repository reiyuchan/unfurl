import { describe, expect, it, vi } from 'vitest';
import type { HealthCheckConfig } from '../src/config/types';
import {
  HealthChecker,
  isEligibleHealth,
} from '../src/health/health';
import { hangingFetch, response } from './helpers';

const config: HealthCheckConfig = {
  mode: 'reachability',
  timeoutMs: 20,
  successTtlSeconds: 300,
  failureTtlSeconds: 60,
};

describe('health checks', () => {
  it('treats a reachable host as preview-unknown, not preview-capable', async () => {
    const fetchFn = vi.fn(async () => response(200));
    const checker = new HealthChecker({
      fetchFn,
      now: () => 1000,
      random: () => 0.5,
    });
    const record = await checker.check('bskx.app', config);
    expect(record.status).toBe('previewUnknown');
    expect(isEligibleHealth(record)).toBe(true);
    expect(checker.getCached('BSKX.APP', 'reachability')).toEqual(record);
    expect(fetchFn).toHaveBeenCalledWith(
      'https://bskx.app/',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('marks a confirmed HTTP failure unhealthy', async () => {
    const checker = new HealthChecker({ fetchFn: async () => response(503), now: () => 1000 });
    const record = await checker.check('a.test', config);
    expect(record.status).toBe('unhealthy');
    expect(record.failureReason).toBe('http');
  });

  it('treats redirects and 4xx responses as reachable', async () => {
    const checker = new HealthChecker({
      fetchFn: async (input) => response(String(input).includes('a.test') ? 302 : 404),
      now: () => 1000,
      random: () => 0.5,
    });
    expect((await checker.check('a.test', config)).status).toBe('previewUnknown');
    expect((await checker.check('b.test', config)).status).toBe('previewUnknown');
  });

  it('treats an opaque no-cors response as reachable', async () => {
    const opaque = { type: 'opaque', status: 0, ok: false } as Response;
    const checker = new HealthChecker({
      fetchFn: async () => opaque,
      now: () => 1000,
      random: () => 0.5,
    });
    expect((await checker.check('a.test', config)).status).toBe('previewUnknown');
  });

  it('calls fetch without the checker as its receiver', async () => {
    // Chrome's native fetch throws "Illegal invocation" when called with an
    // arbitrary receiver, so the checker must not invoke it as this.fetchFn().
    const receivers: unknown[] = [];
    const fetchFn = function (this: unknown) {
      receivers.push(this);
      return Promise.resolve(response(200));
    } as unknown as typeof fetch;
    const checker = new HealthChecker({ fetchFn, now: () => 1000, random: () => 0.5 });
    expect((await checker.check('a.test', config)).status).toBe('previewUnknown');
    expect(receivers).toHaveLength(1);
    expect(receivers[0]).not.toBe(checker);
  });

  it('times out within the configured bound', async () => {
    const checker = new HealthChecker({ fetchFn: hangingFetch(), now: () => 1000 });
    const started = Date.now();
    const record = await checker.check('a.test', { ...config, timeoutMs: 15 });
    expect(record.status).toBe('unhealthy');
    expect(record.failureReason).toBe('timeout');
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('classifies ambiguous fetch errors as unknown and does not cache them', async () => {
    const checker = new HealthChecker({
      fetchFn: async () => {
        throw new TypeError('Failed to fetch');
      },
      now: () => 1000,
    });
    const record = await checker.check('a.test', config);
    expect(record.status).toBe('unknown');
    expect(record.failureReason).toBe('browser-policy-ambiguous');
    expect(checker.getCached('a.test', 'reachability')).toBeUndefined();
  });

  it('reuses healthy results until the success TTL expires', async () => {
    let now = 1000;
    const fetchFn = vi.fn(async () => response(200));
    const checker = new HealthChecker({ fetchFn, now: () => now, random: () => 0.5 });
    await checker.check('a.test', config);
    now += 299_000;
    expect(checker.getCached('a.test', 'reachability')?.status).toBe('previewUnknown');
    now += 3_000;
    expect(checker.getCached('a.test', 'reachability')).toBeUndefined();
    await checker.check('a.test', config);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('skips a host while its failure TTL is valid', async () => {
    let now = 1000;
    const fetchFn = vi.fn(async () => response(500));
    const checker = new HealthChecker({ fetchFn, now: () => now });
    await checker.check('a.test', config);
    now += 30_000;
    await checker.check('a.test', config);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    now += 40_000;
    await checker.check('a.test', config);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('shares one in-flight check per host', async () => {
    const fetchFn = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          setTimeout(() => resolve(response(200)), 10);
        }),
    ) as unknown as typeof fetch;
    const checker = new HealthChecker({ fetchFn, now: () => 1000, random: () => 0.5 });
    const [first, second] = await Promise.all([
      checker.check('a.test', config),
      checker.check('a.test', config),
    ]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(first).toEqual(second);
  });

  it('bounds concurrent checks', async () => {
    let active = 0;
    let peak = 0;
    const fetchFn = (async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 15));
      active -= 1;
      return response(200);
    }) as typeof fetch;
    const checker = new HealthChecker({
      fetchFn,
      now: () => 1000,
      random: () => 0.5,
      maxConcurrent: 1,
    });
    await Promise.all([
      checker.check('a.test', { ...config, timeoutMs: 100 }),
      checker.check('b.test', { ...config, timeoutMs: 100 }),
    ]);
    expect(peak).toBe(1);
  });

  it('returns unknown promptly when the overall deadline is reached', async () => {
    const checker = new HealthChecker({ fetchFn: hangingFetch(), now: () => 1000 });
    const started = Date.now();
    const record = await checker.check('a.test', { ...config, timeoutMs: 1000 }, { deadline: 1005 });
    expect(record.status).toBe('unknown');
    expect(record.failureReason).toBe('deadline');
    expect(Date.now() - started).toBeLessThan(500);
  });
});
