import type { ProviderConfig } from '../config/types';
import type { HealthChecker, HealthStatus } from '../health/health';
import type { Preferences } from '../settings/preferences';
import {
  isHostEnabled,
  isProviderEnabled,
  orderHosts,
} from '../settings/preferences';
import type { ResolveResult } from '../resolve';
import type { ActivityEntry } from '../activity/activity';

export type ExtensionMessage =
  | { type: 'RESOLVE_URL'; url: string }
  | { type: 'GET_STATE' }
  | { type: 'SET_PREFERENCES'; patch: unknown }
  | { type: 'COPY_TEXT'; text: string }
  | { type: 'WRITE_CLIPBOARD'; text: string }
  | { type: 'OFFSCREEN_COPY'; target: 'offscreen'; text: string };

export interface HostState {
  id: string;
  hostname: string;
  enabled: boolean;
  status: HealthStatus;
  checkedAt?: number;
}

export interface ProviderState {
  id: string;
  name: string;
  enabled: boolean;
  hosts: HostState[];
}

export interface ExtensionState {
  version: number;
  preferences: Preferences;
  providers: ProviderState[];
  activity: ActivityEntry[];
}

export type MessageResponse =
  | { ok: true; result?: ResolveResult; preferences?: Preferences; state?: ExtensionState }
  | { ok: false; error: string };

export interface MessageDeps {
  config: ProviderConfig;
  health?: HealthChecker;
  getPreferences: () => Promise<Preferences>;
  setPreferences: (patch: unknown) => Promise<Preferences>;
  resolve: (url: string, preferences: Preferences) => Promise<ResolveResult>;
  copyText: (text: string) => Promise<void>;
  getActivity?: () => Promise<ActivityEntry[]>;
  now?: () => number;
}

export function buildState(
  config: ProviderConfig,
  preferences: Preferences,
  health?: HealthChecker,
  now?: () => number,
  activity: ActivityEntry[] = [],
): ExtensionState {
  return {
    version: config.version,
    preferences,
    activity,
    providers: config.providers.map((provider) => ({
      id: provider.id,
      name: provider.name,
      enabled: isProviderEnabled(preferences, provider),
      hosts: orderHosts(preferences, provider).map((host) => {
        const record = health?.getCached(host.hostname, provider.healthCheck.mode, now?.());
        return {
          id: host.id,
          hostname: host.hostname,
          enabled: isHostEnabled(preferences, provider.id, host),
          status: record?.status ?? 'unknown',
          ...(record ? { checkedAt: record.checkedAt } : {}),
        };
      }),
    })),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Single message handler used by the background service worker; pure and testable. */
export async function handleMessage(
  message: unknown,
  deps: MessageDeps,
): Promise<MessageResponse> {
  if (!isRecord(message) || typeof message.type !== 'string') {
    return { ok: false, error: 'Invalid message' };
  }

  try {
    switch (message.type) {
      case 'RESOLVE_URL': {
        if (typeof message.url !== 'string') return { ok: false, error: 'url must be a string' };
        const preferences = await deps.getPreferences();
        const result = await deps.resolve(message.url, preferences);
        return { ok: true, result };
      }
      case 'GET_STATE': {
        const preferences = await deps.getPreferences();
        const activity = (await deps.getActivity?.()) ?? [];
        return {
          ok: true,
          state: buildState(deps.config, preferences, deps.health, deps.now, activity),
        };
      }
      case 'SET_PREFERENCES': {
        const preferences = await deps.setPreferences(message.patch);
        const activity = (await deps.getActivity?.()) ?? [];
        return {
          ok: true,
          preferences,
          state: buildState(deps.config, preferences, deps.health, deps.now, activity),
        };
      }
      case 'COPY_TEXT': {
        if (typeof message.text !== 'string') return { ok: false, error: 'text must be a string' };
        await deps.copyText(message.text);
        return { ok: true };
      }
      default:
        return { ok: false, error: 'Unsupported message type' };
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Message failed' };
  }
}
