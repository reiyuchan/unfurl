import { describe, expect, it, vi } from 'vitest';
import type { ProviderConfig } from '../src/config/types';
import type { MessageDeps } from '../src/messaging/messages';
import { handleMessage } from '../src/messaging/messages';
import { HealthChecker } from '../src/health/health';
import { resolveReplacementUrl } from '../src/resolve';
import {
  defaultPreferences,
  mergePreferences,
  type Preferences,
} from '../src/settings/preferences';
import type { StorageArea } from '../src/settings/storage';
import { loadPreferences, savePreferences } from '../src/settings/storage';
import { response, testConfig } from './helpers';

function makeDeps() {
  const config: ProviderConfig = testConfig();
  const area: StorageArea & { data: Record<string, unknown> } = {
    data: {},
    async get(key) {
      return { [key]: this.data[key] };
    },
    async set(items) {
      Object.assign(this.data, items);
    },
  };
  const health = new HealthChecker({
    fetchFn: async () => response(200),
    now: () => 1000,
    random: () => 0.5,
  });
  const copyText = vi.fn(async () => undefined);

  const deps: MessageDeps = {
    config,
    health,
    now: () => 1000,
    getPreferences: () => loadPreferences(area, config),
    setPreferences: async (patch: unknown): Promise<Preferences> => {
      const current = await loadPreferences(area, config);
      const next = mergePreferences(current, patch, config);
      await savePreferences(area, next);
      return next;
    },
    resolve: (url, preferences) =>
      resolveReplacementUrl(url, { config, preferences, health, now: () => 1000 }),
    copyText,
    getActivity: async () => [
      { at: 1000, outcome: 'transformed', providerName: 'Example', hostname: 'a.test' },
    ],
  };
  return { deps, area, copyText, config };
}

describe('message handling', () => {
  it('returns state with providers and default preferences', async () => {
    const { deps } = makeDeps();
    const responseMessage = await handleMessage({ type: 'GET_STATE' }, deps);
    expect(responseMessage.ok).toBe(true);
    if (!responseMessage.ok || !responseMessage.state) throw new Error('missing state');
    expect(responseMessage.state.version).toBe(1);
    expect(responseMessage.state.preferences).toEqual(defaultPreferences(deps.config));
    expect(responseMessage.state.providers[0]?.name).toBe('Example');
    expect(responseMessage.state.providers[0]?.hosts[0]?.status).toBe('unknown');
    expect(responseMessage.state.activity[0]?.hostname).toBe('a.test');
  });

  it('reports hosts in the user priority order', async () => {
    const { deps } = makeDeps();
    const saved = await handleMessage(
      { type: 'SET_PREFERENCES', patch: { hostOrder: { example: ['tertiary', 'primary'] } } },
      deps,
    );
    expect(saved.ok).toBe(true);
    if (!saved.ok || !saved.state) throw new Error('missing state');
    expect(saved.state.providers[0]?.hosts.map((host) => host.id)).toEqual([
      'tertiary',
      'primary',
      'secondary',
    ]);
  });

  it('resolves through the shared resolver', async () => {
    const { deps } = makeDeps();
    const responseMessage = await handleMessage(
      { type: 'RESOLVE_URL', url: 'https://source.test/a?b=1' },
      deps,
    );
    expect(responseMessage.ok).toBe(true);
    if (!responseMessage.ok) throw new Error('expected success');
    expect(responseMessage.result?.url).toBe('https://a.test/a?b=1');
    expect(responseMessage.result?.changed).toBe(true);
  });

  it('persists preference patches and reflects them in state', async () => {
    const { deps, area } = makeDeps();
    const saved = await handleMessage(
      { type: 'SET_PREFERENCES', patch: { enabled: false, providers: { example: false } } },
      deps,
    );
    expect(saved.ok).toBe(true);
    if (!saved.ok || !saved.state) throw new Error('missing state');
    expect(saved.state.preferences.enabled).toBe(false);
    expect(saved.state.providers[0]?.enabled).toBe(false);
    expect(area.data.preferences).toBeDefined();
  });

  it('copies text through the background copy dependency', async () => {
    const { deps, copyText } = makeDeps();
    const responseMessage = await handleMessage(
      { type: 'COPY_TEXT', text: 'https://a.test/x' },
      deps,
    );
    expect(responseMessage).toEqual({ ok: true });
    expect(copyText).toHaveBeenCalledWith('https://a.test/x');
  });

  it('rejects invalid messages and reports copy failures', async () => {
    const { deps } = makeDeps();
    expect((await handleMessage(null, deps)).ok).toBe(false);
    expect((await handleMessage({ type: 'UNKNOWN' }, deps)).ok).toBe(false);
    expect((await handleMessage({ type: 'RESOLVE_URL' }, deps)).ok).toBe(false);
    expect((await handleMessage({ type: 'COPY_TEXT', text: 1 }, deps)).ok).toBe(false);
    expect((await handleMessage({ type: 'OFFSCREEN_COPY', target: 'offscreen' }, deps)).ok).toBe(
      false,
    );

    deps.copyText = async () => {
      throw new Error('clipboard denied');
    };
    const failed = await handleMessage({ type: 'COPY_TEXT', text: 'x' }, deps);
    expect(failed).toEqual({ ok: false, error: 'clipboard denied' });
  });
});
