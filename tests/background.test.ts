import { describe, expect, it, vi } from 'vitest';
import {
  buildContextMenuPatterns,
  CONTEXT_MENU_ID,
  CONTEXT_MENU_PAGE_ID,
  contextMenuUrl,
  feedbackFor,
  handleContextMenuClick,
} from '../src/background/context-menu';
import { HealthChecker } from '../src/health/health';
import type { ResolveResult } from '../src/resolve';
import { resolveReplacementUrl } from '../src/resolve';
import { bundledConfig, response, testConfig, testPreferences } from './helpers';

function result(overrides: Partial<ResolveResult> = {}): ResolveResult {
  return {
    originalUrl: 'https://x.com/a',
    url: 'https://fixvx.com/a',
    changed: true,
    reason: 'transformed',
    providerId: 'twitter-x',
    providerName: 'Twitter / X',
    hostname: 'fixvx.com',
    hostIndex: 0,
    usedFallback: false,
    ...overrides,
  };
}

describe('context-menu behavior', () => {
  it('builds link patterns only for configured source domains', () => {
    const patterns = buildContextMenuPatterns(bundledConfig);
    expect(patterns).toContain('*://x.com/*');
    expect(patterns).toContain('*://*.x.com/*');
    expect(patterns).toContain('*://*.bsky.app/*');
    expect(patterns).not.toContain('*://*.fixvx.com/*');
    expect(new Set(patterns).size).toBe(patterns.length);
  });

  it('separates link and page context-menu sources', () => {
    expect(
      contextMenuUrl(CONTEXT_MENU_ID, {
        linkUrl: 'https://x.com/a',
        pageUrl: 'https://x.com/home',
      }),
    ).toBe('https://x.com/a');
    expect(
      contextMenuUrl(CONTEXT_MENU_PAGE_ID, {
        linkUrl: 'https://x.com/a',
        pageUrl: 'https://x.com/home',
      }),
    ).toBe('https://x.com/home');
    expect(contextMenuUrl('other', { pageUrl: 'https://x.com/home' })).toBeUndefined();
  });

  it('describes primary, fallback and original copies without promising previews', () => {
    expect(feedbackFor(result())).toContain('Twitter / X');
    expect(feedbackFor(result({ usedFallback: true, hostname: 'fixupx.com' }))).toBe(
      'Alternate preview host used: fixupx.com. Preview rendering is not verified.',
    );
    expect(feedbackFor(result({ changed: false, reason: 'no-eligible-host' }))).toContain(
      'No preview host available',
    );
    expect(feedbackFor(result({ changed: false, reason: 'unsupported-provider' }))).toBe(
      'Copied the original link.',
    );
  });

  it('copies the resolved URL and notifies', async () => {
    const copy = vi.fn(async () => undefined);
    const notify = vi.fn();
    const resolve = vi.fn(async () => result());
    const outcome = await handleContextMenuClick('https://x.com/a', {
      resolve,
      copy,
      notify,
      notificationsEnabled: true,
    });
    expect(outcome).toEqual({ handled: true, copied: true, result: result() });
    expect(copy).toHaveBeenCalledWith('https://fixvx.com/a');
    expect(notify).toHaveBeenCalledWith('Copied link with Unfurl (Twitter / X).');
  });

  it('uses the shared resolver and falls back to the original link', async () => {
    const config = testConfig();
    const health = new HealthChecker({
      fetchFn: async () => response(503),
      now: () => 1000,
      random: () => 0.5,
    });
    const copy = vi.fn(async () => undefined);
    const notify = vi.fn();
    const outcome = await handleContextMenuClick('https://source.test/a', {
      resolve: (url) =>
        resolveReplacementUrl(url, {
          config,
          preferences: testPreferences(config),
          health,
          now: () => 1000,
        }),
      copy,
      notify,
      notificationsEnabled: true,
    });
    expect(outcome.result?.url).toBe('https://source.test/a');
    expect(copy).toHaveBeenCalledWith('https://source.test/a');
    expect(notify).toHaveBeenCalledWith('No preview host available; copied the original link.');
  });

  it('copies the original link when resolution throws', async () => {
    const copy = vi.fn(async () => undefined);
    const notify = vi.fn();
    const outcome = await handleContextMenuClick('https://x.com/a', {
      resolve: async () => {
        throw new Error('boom');
      },
      copy,
      notify,
      notificationsEnabled: true,
    });
    expect(outcome.copied).toBe(true);
    expect(copy).toHaveBeenCalledWith('https://x.com/a');
    expect(notify).toHaveBeenCalledWith('Copied the original link.');
  });

  it('reports copy failures and ignores clicks without a link', async () => {
    const notify = vi.fn();
    const onError = vi.fn();
    const failed = await handleContextMenuClick('https://x.com/a', {
      resolve: async () => result(),
      copy: async () => {
        throw new Error('denied');
      },
      notify,
      notificationsEnabled: true,
      onError,
    });
    expect(failed.copied).toBe(false);
    expect(notify).toHaveBeenCalledWith('Unfurl could not copy the link.');
    expect(onError).toHaveBeenCalledWith(new Error('denied'));

    const ignored = await handleContextMenuClick(undefined, {
      resolve: async () => result(),
      copy: async () => undefined,
      notify,
      notificationsEnabled: false,
    });
    expect(ignored).toEqual({ handled: false, copied: false });
  });
});
