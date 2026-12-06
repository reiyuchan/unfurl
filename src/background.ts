import {
  buildContextMenuPatterns,
  CONTEXT_MENU_ID,
  CONTEXT_MENU_PAGE_ID,
  contextMenuUrl,
  handleContextMenuClick,
} from './background/context-menu';
import { RecentActivity } from './activity/activity';
import { loadBundledConfig } from './config/bundled';
import { copyTextToClipboard } from './clipboard/write';
import { HealthChecker } from './health/health';
import { handleMessage } from './messaging/messages';
import { resolveReplacementUrl } from './resolve';
import { mergePreferences } from './settings/preferences';
import {
  chromeStorageArea,
  loadPreferences,
  savePreferences,
} from './settings/storage';

const { config } = loadBundledConfig();
const health = new HealthChecker();
const area = chromeStorageArea();
const activity = new RecentActivity(chromeStorageArea('session'));

function getPreferences() {
  return loadPreferences(area, config);
}

async function setPreferences(patch: unknown) {
  const current = await getPreferences();
  const next = mergePreferences(current, patch, config);
  await savePreferences(area, next);
  return next;
}

async function resolve(
  url: string,
  preferences: Awaited<ReturnType<typeof getPreferences>>,
) {
  const result = await resolveReplacementUrl(url, { config, preferences, health });
  try {
    await activity.record(result);
  } catch (error) {
    console.error('[Unfurl] could not record recent activity', error);
  }
  return result;
}

function showNotification(message: string) {
  chrome.notifications.create(
    {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icon128.png'),
      title: 'Unfurl',
      message,
    },
    () => void chrome.runtime.lastError,
  );
}

async function syncContextMenu() {
  const preferences = await getPreferences();
  await new Promise<void>((resolve) => chrome.contextMenus.removeAll(() => resolve()));
  if (!preferences.contextMenuEnabled) return;
  const targetUrlPatterns = buildContextMenuPatterns(config);
  if (targetUrlPatterns.length === 0) return;
  chrome.contextMenus.create(
    {
      id: CONTEXT_MENU_ID,
      title: 'Copy link with Unfurl',
      contexts: ['link'],
      targetUrlPatterns,
    },
    () => void chrome.runtime.lastError,
  );
  chrome.contextMenus.create(
    {
      id: CONTEXT_MENU_PAGE_ID,
      title: 'Copy this page with Unfurl',
      contexts: ['page'],
      documentUrlPatterns: targetUrlPatterns,
    },
    () => void chrome.runtime.lastError,
  );
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (typeof message === 'object' && message !== null && 'target' in message) {
    // Messages addressed to the offscreen document are not ours to answer.
    return false;
  }
  void handleMessage(message, {
    config,
    health,
    getPreferences,
    setPreferences,
    resolve,
    copyText: copyTextToClipboard,
    getActivity: () => activity.list(),
  }).then((response) => {
    if (!response.ok) {
      console.error('[Unfurl] background message failed', response.error);
    }
    sendResponse(response);
  });
  return true;
});

chrome.contextMenus.onClicked.addListener((info) => {
  const url = contextMenuUrl(info.menuItemId, info);
  if (!url) return;
  void (async () => {
    const preferences = await getPreferences();
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await handleContextMenuClick(url, {
      resolve: (candidate) => resolve(candidate, preferences),
      copy: (text) => copyTextToClipboard(text, tab?.id),
      notify: showNotification,
      notificationsEnabled: preferences.notificationsEnabled,
      onError: (error) => console.error('[Unfurl] context-menu copy failed', error),
    });
  })();
});

chrome.runtime.onInstalled.addListener(() => void syncContextMenu());
chrome.runtime.onStartup.addListener(() => void syncContextMenu());
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes.preferences) void syncContextMenu();
});
