import type { ActivityEntry } from '../activity/activity';
import type { HealthStatus } from '../health/health';
import type { ExtensionState, MessageResponse } from '../messaging/messages';
import { browser } from '../platform/browser';
import type { Theme } from '../settings/preferences';

export async function sendMessage(message: unknown): Promise<MessageResponse> {
  try {
    return (await browser.runtime.sendMessage(message)) as MessageResponse;
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Extension unavailable' };
  }
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

export function setStatus(element: HTMLElement | null, text: string): void {
  if (element) element.textContent = text;
}

const HOST_STATUS_TEXT: Record<HealthStatus, string> = {
  unknown: 'Not checked.',
  healthy: 'Host reachable; preview rendering not verified.',
  previewUnknown: 'Host reachable; preview rendering not verified.',
  unhealthy: 'Temporarily unavailable.',
};

/** Conservative wording: reachability never implies a working preview. */
export function formatHostStatus(status: HealthStatus): string {
  return HOST_STATUS_TEXT[status];
}

export function formatActivity(entry: ActivityEntry): string {
  if (entry.outcome === 'original') {
    return entry.providerName
      ? `${entry.providerName}: copied the original link`
      : 'Copied the original link';
  }
  const target = entry.hostname ?? 'an alternate host';
  const prefix = entry.providerName ? `${entry.providerName} → ` : '';
  return `${prefix}${target}${entry.usedFallback ? ' (alternate)' : ''}`;
}

export function renderActivity(container: HTMLElement, activity: ActivityEntry[]): void {
  if (activity.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'muted';
    empty.textContent = 'No copies yet.';
    container.replaceChildren(empty);
    return;
  }
  container.replaceChildren(
    ...activity.map((entry) => {
      const item = document.createElement('li');
      const time = document.createElement('time');
      time.dateTime = new Date(entry.at).toISOString();
      time.textContent = new Date(entry.at).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      item.append(time, ` ${formatActivity(entry)}`);
      return item;
    }),
  );
}

export function renderProviderToggles(
  container: HTMLElement,
  state: ExtensionState,
  onChange: (providerId: string, enabled: boolean) => void,
): void {
  container.replaceChildren(
    ...state.providers.map((provider) => {
      const label = document.createElement('label');
      label.className = 'row';
      const name = document.createElement('span');
      name.textContent = provider.name;
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = provider.enabled;
      input.addEventListener('change', () => onChange(provider.id, input.checked));
      label.append(name, input);
      return label;
    }),
  );
}
