import type { ExtensionState } from '../messaging/messages';
import {
  applyTheme,
  formatHostStatus,
  renderProviderToggles,
  sendMessage,
  setStatus,
} from './common';

const providerList = document.querySelector<HTMLElement>('#providers');
const hostList = document.querySelector<HTMLElement>('#hosts');
const excluded = document.querySelector<HTMLTextAreaElement>('#excluded');
const contextMenu = document.querySelector<HTMLInputElement>('#context-menu');
const notifications = document.querySelector<HTMLInputElement>('#notifications');
const theme = document.querySelector<HTMLSelectElement>('#theme');
const status = document.querySelector<HTMLElement>('#status');

let state: ExtensionState | null = null;

function moveButton(label: string, disabled: boolean, ariaLabel: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'move';
  button.textContent = label;
  button.disabled = disabled;
  button.setAttribute('aria-label', ariaLabel);
  return button;
}

function renderHosts(): void {
  if (!hostList || !state) return;
  hostList.replaceChildren(
    ...state.providers.map((provider) => {
      const group = document.createElement('div');
      group.className = 'host-group';
      const heading = document.createElement('h3');
      heading.textContent = provider.name;
      group.append(heading);

      provider.hosts.forEach((host, index) => {
        const row = document.createElement('div');
        row.className = 'host';

        const name = document.createElement('span');
        name.className = 'host-name';
        name.textContent = `${index + 1}. ${host.hostname}`;

        const statusText = document.createElement('span');
        statusText.className = 'host-status';
        statusText.textContent = host.enabled ? formatHostStatus(host.status) : 'Disabled.';

        const up = moveButton('Up', index === 0, `Move ${host.hostname} up`);
        const down = moveButton(
          'Down',
          index === provider.hosts.length - 1,
          `Move ${host.hostname} down`,
        );
        up.addEventListener('click', () => void move(provider.id, index, -1));
        down.addEventListener('click', () => void move(provider.id, index, 1));

        const toggle = document.createElement('input');
        toggle.type = 'checkbox';
        toggle.checked = host.enabled;
        toggle.setAttribute('aria-label', `Enable ${host.hostname}`);
        toggle.addEventListener('change', () => {
          void toggleHost(provider.id, host.id, toggle.checked);
        });

        row.append(name, statusText, up, down, toggle);
        group.append(row);
      });
      return group;
    }),
  );
}

async function move(providerId: string, index: number, delta: number): Promise<void> {
  if (!state) return;
  const provider = state.providers.find((candidate) => candidate.id === providerId);
  if (!provider) return;
  const target = index + delta;
  const ids = provider.hosts.map((host) => host.id);
  const current = ids[index];
  const swapped = ids[target];
  if (!current || !swapped) return;
  ids[index] = swapped;
  ids[target] = current;
  await save({ hostOrder: { ...state.preferences.hostOrder, [providerId]: ids } });
}

async function toggleHost(providerId: string, hostId: string, enabled: boolean): Promise<void> {
  if (!state) return;
  const existing = state.preferences.hosts[providerId] ?? {};
  await save({
    hosts: { ...state.preferences.hosts, [providerId]: { ...existing, [hostId]: enabled } },
  });
}

function render(): void {
  if (!state) return;
  applyTheme(state.preferences.theme);
  if (contextMenu) contextMenu.checked = state.preferences.contextMenuEnabled;
  if (notifications) notifications.checked = state.preferences.notificationsEnabled;
  if (theme) theme.value = state.preferences.theme;
  if (excluded && document.activeElement !== excluded) {
    excluded.value = state.preferences.excludedDomains.join('\n');
  }
  if (providerList) {
    renderProviderToggles(providerList, state, (providerId, enabled) => {
      if (!state) return;
      void save({
        providers: { ...state.preferences.providers, [providerId]: enabled },
      });
    });
  }
  renderHosts();
}

async function save(patch: unknown): Promise<void> {
  setStatus(status, 'Saving…');
  const response = await sendMessage({ type: 'SET_PREFERENCES', patch });
  if (!response.ok || !response.state) {
    const message = response.ok ? 'Could not save.' : response.error;
    console.error('[Unfurl] options save failed', message);
    setStatus(status, message);
    return;
  }
  state = response.state;
  render();
  setStatus(status, 'Saved.');
}

async function init(): Promise<void> {
  const response = await sendMessage({ type: 'GET_STATE' });
  if (!response.ok || !response.state) {
    const message = response.ok ? 'Could not load settings.' : response.error;
    console.error('[Unfurl] options failed to load state', message);
    setStatus(status, message);
    return;
  }
  state = response.state;
  render();
}

contextMenu?.addEventListener('change', () => {
  void save({ contextMenuEnabled: contextMenu.checked });
});

notifications?.addEventListener('change', () => {
  void save({ notificationsEnabled: notifications.checked });
});

theme?.addEventListener('change', () => {
  const value = theme.value;
  if (value === 'light' || value === 'dark' || value === 'system') {
    applyTheme(value);
    void save({ theme: value });
  }
});

excluded?.addEventListener('change', () => {
  const domains = excluded.value
    .split(/[\s,]+/)
    .map((value) => value.trim())
    .filter(Boolean);
  void save({ excludedDomains: domains });
});

void init();
