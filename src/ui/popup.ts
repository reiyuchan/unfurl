import { writeClipboardInDocument } from '../clipboard/dom';
import type { ExtensionState } from '../messaging/messages';
import { browser } from '../platform/browser';
import {
  applyTheme,
  renderActivity,
  renderProviderToggles,
  sendMessage,
  setStatus,
} from './common';

const globalToggle = document.querySelector<HTMLInputElement>('#global-enabled');
const providerList = document.querySelector<HTMLElement>('#providers');
const activityList = document.querySelector<HTMLElement>('#activity');
const copyPageButton = document.querySelector<HTMLButtonElement>('#copy-page');
const status = document.querySelector<HTMLElement>('#status');
const settingsButton = document.querySelector<HTMLButtonElement>('#open-settings');

let state: ExtensionState | null = null;

function render(): void {
  if (!state) return;
  applyTheme(state.preferences.theme);
  if (globalToggle) globalToggle.checked = state.preferences.enabled;
  if (providerList) {
    renderProviderToggles(providerList, state, (providerId, enabled) => {
      if (!state) return;
      void save({
        providers: { ...state.preferences.providers, [providerId]: enabled },
      });
    });
  }
  if (activityList) renderActivity(activityList, state.activity.slice(0, 5));
}

async function save(patch: unknown): Promise<void> {
  setStatus(status, 'Saving…');
  const response = await sendMessage({ type: 'SET_PREFERENCES', patch });
  if (!response.ok || !response.state) {
    const message = response.ok ? 'Could not save.' : response.error;
    console.error('[Unfurl] popup save failed', message);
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
    console.error('[Unfurl] popup failed to load state', message);
    setStatus(status, message);
    return;
  }
  state = response.state;
  render();
}

async function copyCurrentPage(): Promise<void> {
  setStatus(status, 'Copying…');
  let tab: { id?: number; url?: string } | undefined;
  try {
    [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  } catch (error) {
    console.error('[Unfurl] popup could not read the active tab', error);
    setStatus(status, 'Could not read this tab’s address.');
    return;
  }
  if (!tab?.url) {
    setStatus(status, 'Could not read this tab’s address.');
    return;
  }
  try {
    const protocol = new URL(tab.url).protocol;
    if (protocol !== 'http:' && protocol !== 'https:') {
      setStatus(status, 'This page is not an HTTP(S) link.');
      return;
    }
  } catch (error) {
    console.error('[Unfurl] popup could not parse the active tab URL', error);
    setStatus(status, 'Could not read this tab’s address.');
    return;
  }

  const response = await sendMessage({ type: 'RESOLVE_URL', url: tab.url });
  if (!response.ok) {
    console.error('[Unfurl] popup resolve failed', response.error);
    setStatus(status, response.error);
    return;
  }
  const result = response.result;
  const copyText = result?.url ?? tab.url;
  try {
    await writeClipboardInDocument(copyText);
  } catch (error) {
    console.error('[Unfurl] popup clipboard write failed', error);
    setStatus(status, 'Could not copy this link.');
    return;
  }
  const fresh = await sendMessage({ type: 'GET_STATE' });
  if (fresh.ok && fresh.state) {
    state = fresh.state;
    render();
  }
  if (result?.changed) {
    setStatus(
      status,
      result.usedFallback
        ? `Copied with alternate host ${result.hostname}. Preview rendering is not verified.`
        : 'Copied with Unfurl.',
    );
  } else if (result?.reason === 'no-eligible-host') {
    setStatus(status, 'No preview host available; copied the original link.');
  } else {
    setStatus(status, 'Copied the original link.');
  }
}

globalToggle?.addEventListener('change', () => {
  void save({ enabled: globalToggle.checked });
});

copyPageButton?.addEventListener('click', () => {
  void copyCurrentPage();
});

settingsButton?.addEventListener('click', () => {
  void browser.runtime.openOptionsPage();
});

void init();
