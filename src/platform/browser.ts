type WebExtensionApi = typeof chrome;

const scope = globalThis as typeof globalThis & {
  browser?: WebExtensionApi;
  chrome?: WebExtensionApi;
};

/**
 * Promise-based WebExtension API. Firefox exposes `browser`; Chrome exposes
 * `chrome` (with promise overloads). Prefer `browser`, which is promise-based
 * in both browsers, without shipping a runtime polyfill.
 */
export const browser = (scope.browser ?? scope.chrome) as WebExtensionApi;

/** Firefox has no offscreen documents, so the clipboard fallback is optional. */
export function hasOffscreenSupport(
  api: { offscreen?: unknown } | undefined = browser,
): boolean {
  return Boolean(api?.offscreen);
}

/**
 * Await a WebExtension call that is promise-based on Firefox but still
 * callback-based on some Chrome versions. The promise wins when one is
 * returned; otherwise the callback resolves.
 */
function callAsync<T>(invoke: (callback: (value: T) => void) => unknown): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const finish = (value: T) => {
      if (settled) return;
      settled = true;
      const error = browser.runtime.lastError;
      if (error) reject(new Error(error.message ?? 'WebExtension call failed'));
      else resolve(value);
    };
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      reject(error);
    };

    let result: unknown;
    try {
      result = invoke(finish);
    } catch (error) {
      fail(error);
      return;
    }

    const thenable = result as { then?: unknown } | undefined;
    if (typeof thenable?.then === 'function') {
      (result as Promise<T>).then(finish, fail);
    }
  });
}

/** Create a context-menu item and resolve once the browser accepts it. */
export function createContextMenu(
  properties: chrome.contextMenus.CreateProperties,
): Promise<void> {
  return callAsync((done) => browser.contextMenus.create(properties, () => done(undefined)));
}

/** Remove every context-menu item owned by the extension. */
export function removeAllContextMenus(): Promise<void> {
  return callAsync((done) => browser.contextMenus.removeAll(() => done(undefined)));
}

/** Show a notification and resolve with its browser-assigned id. */
export function showNotification(
  options: chrome.notifications.NotificationCreateOptions,
): Promise<string> {
  return callAsync((done) => browser.notifications.create(options, done));
}
