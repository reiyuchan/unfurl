import { normalizeHostname } from '../config/hostname';
import type { HealthCheckConfig } from '../config/types';

export type HealthStatus = 'unknown' | 'healthy' | 'unhealthy' | 'previewUnknown';
export type HealthFailureReason = 'timeout' | 'http' | 'browser-policy-ambiguous' | 'deadline';

export interface HealthRecord {
  hostname: string;
  mode: HealthCheckConfig['mode'];
  status: HealthStatus;
  checkedAt: number;
  expiresAt: number;
  failureReason?: HealthFailureReason;
}

export interface HealthCheckOptions {
  /** Absolute timestamp after which the caller no longer wants to wait. */
  deadline?: number;
}

export interface HealthCheckerOptions {
  fetchFn?: typeof fetch;
  now?: () => number;
  random?: () => number;
  maxConcurrent?: number;
}

export function isEligibleHealth(record: HealthRecord | undefined): boolean {
  return record?.status === 'healthy' || record?.status === 'previewUnknown';
}

export class HealthChecker {
  private readonly cache = new Map<string, HealthRecord>();
  private readonly inFlight = new Map<string, Promise<HealthRecord>>();
  private readonly fetchFn: typeof fetch;
  private readonly now: () => number;
  private readonly random: () => number;
  private readonly maxConcurrent: number;
  private active = 0;
  private readonly waiters: Array<() => void> = [];

  constructor(options: HealthCheckerOptions = {}) {
    const baseFetch = options.fetchFn ?? fetch;
    // Call through a wrapper rather than storing `fetch` directly: reading it
    // into a field and calling `this.fetchFn()` gives it the checker instance as
    // its receiver, and Chrome's native fetch then throws "Illegal invocation"
    // before any request is made.
    this.fetchFn = (input, init) => baseFetch(input, init);
    this.now = options.now ?? Date.now;
    this.random = options.random ?? Math.random;
    this.maxConcurrent = Math.max(1, options.maxConcurrent ?? 4);
  }

  private async withSlot<T>(task: () => Promise<T>): Promise<T> {
    if (this.active < this.maxConcurrent) {
      this.active += 1;
    } else {
      // The releasing task hands its slot over without decrementing the count.
      await new Promise<void>((resolve) => this.waiters.push(resolve));
    }
    try {
      return await task();
    } finally {
      const next = this.waiters.shift();
      if (next) next();
      else this.active -= 1;
    }
  }

  private key(hostname: string, mode: HealthCheckConfig['mode']): string {
    return `${mode}:${normalizeHostname(hostname)}`;
  }

  /** Returns a cached record only while it is still valid. */
  getCached(
    hostname: string,
    mode: HealthCheckConfig['mode'],
    now = this.now(),
  ): HealthRecord | undefined {
    const record = this.cache.get(this.key(hostname, mode));
    return record && record.expiresAt > now ? record : undefined;
  }

  /** On-demand, time-bounded check. Concurrent checks for one host are shared. */
  async check(
    hostname: string,
    config: HealthCheckConfig,
    options: HealthCheckOptions = {},
  ): Promise<HealthRecord> {
    const host = normalizeHostname(hostname);
    const key = this.key(host, config.mode);
    const cached = this.getCached(host, config.mode);
    if (cached) return cached;

    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const promise = this.withSlot(() => this.runCheck(host, config, options)).finally(() => {
      this.inFlight.delete(key);
    });
    this.inFlight.set(key, promise);
    return promise;
  }

  private store(record: HealthRecord, ttlSeconds: number): HealthRecord {
    const jitter = 0.9 + this.random() * 0.2;
    const ttlMs = Math.max(1000, Math.round(ttlSeconds * 1000 * jitter));
    const stored: HealthRecord = { ...record, expiresAt: record.checkedAt + ttlMs };
    this.cache.set(this.key(record.hostname, record.mode), stored);
    return stored;
  }

  private async runCheck(
    hostname: string,
    config: HealthCheckConfig,
    options: HealthCheckOptions,
  ): Promise<HealthRecord> {
    const startedAt = this.now();
    const remaining =
      options.deadline === undefined ? Number.POSITIVE_INFINITY : options.deadline - startedAt;
    if (remaining <= 0) {
      return {
        hostname,
        mode: config.mode,
        status: 'unknown',
        checkedAt: startedAt,
        expiresAt: startedAt,
        failureReason: 'deadline',
      };
    }

    const deadlineLimited = remaining < config.timeoutMs;
    const timeoutMs = Math.min(config.timeoutMs, remaining);
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, Math.max(1, timeoutMs));

    try {
      const response = await this.fetchFn(`https://${hostname}/`, {
        method: 'GET',
        // Reachability only: an opaque response still proves the host answered.
        mode: 'no-cors',
        redirect: 'manual',
        cache: 'no-store',
        signal: controller.signal,
      });
      const checkedAt = this.now();
      // Any HTTP response (including a redirect or 4xx) proves the host was
      // reached. Only a server error is treated as a confirmed failure.
      if (response.type === 'opaqueredirect' || response.status < 500) {
        console.debug('[Unfurl] health check reachable', hostname, response.status);
        return this.store(
          {
            hostname,
            mode: config.mode,
            status: 'previewUnknown',
            checkedAt,
            expiresAt: checkedAt,
          },
          config.successTtlSeconds,
        );
      }
      console.warn('[Unfurl] health check HTTP failure', hostname, response.status);
      return this.store(
        {
          hostname,
          mode: config.mode,
          status: 'unhealthy',
          checkedAt,
          expiresAt: checkedAt,
          failureReason: 'http',
        },
        config.failureTtlSeconds,
      );
    } catch (error) {
      const checkedAt = this.now();
      console.warn(
        '[Unfurl] health check failed',
        hostname,
        timedOut ? 'timeout' : 'network or browser policy',
        error instanceof Error ? `${error.name}: ${error.message}` : String(error),
      );
      if (timedOut) {
        if (deadlineLimited) {
          return {
            hostname,
            mode: config.mode,
            status: 'unknown',
            checkedAt,
            expiresAt: checkedAt,
            failureReason: 'deadline',
          };
        }
        return this.store(
          {
            hostname,
            mode: config.mode,
            status: 'unhealthy',
            checkedAt,
            expiresAt: checkedAt,
            failureReason: 'timeout',
          },
          config.failureTtlSeconds,
        );
      }
      // A fetch TypeError can mean DNS/network failure or a CORS/browser-policy
      // block. Classify it as unknown rather than definitively down.
      return {
        hostname,
        mode: config.mode,
        status: 'unknown',
        checkedAt,
        expiresAt: checkedAt,
        failureReason: 'browser-policy-ambiguous',
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
