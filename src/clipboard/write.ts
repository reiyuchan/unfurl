import { browser, hasOffscreenSupport } from '../platform/browser';

/** Replaced at build time; Firefox bundles have no offscreen document. */
declare const __UNFURL_OFFSCREEN__: boolean;

interface ClipboardResponse {
  ok?: boolean;
  error?: string;
}

async function createOffscreenDocument(): Promise<void> {
  try {
    await browser.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['CLIPBOARD'],
      justification: 'Write the transformed URL to the clipboard for the explicit copy action.',
    });
    console.debug('[Unfurl] offscreen clipboard document created');
  } catch (error) {
    // The document may already exist after a service-worker restart.
    const message = error instanceof Error ? error.message : String(error);
    if (/single offscreen|already exists/i.test(message)) {
      console.debug('[Unfurl] reusing existing offscreen document');
      return;
    }
    console.error('[Unfurl] failed to create offscreen document', error);
    throw error;
  }
}

export async function ensureOffscreenDocument(): Promise<void> {
  if (__UNFURL_OFFSCREEN__) await createOffscreenDocument();
}

async function copyViaContentScript(tabId: number, text: string): Promise<boolean> {
  try {
    const response = (await browser.tabs.sendMessage(tabId, {
      type: 'WRITE_CLIPBOARD',
      text,
    })) as ClipboardResponse | undefined;
    if (response?.ok) {
      console.debug('[Unfurl] clipboard write completed in the page');
      return true;
    }
    console.warn('[Unfurl] page clipboard write failed', response?.error ?? 'No response');
  } catch {
    // Expected when the tab has no content script (for example, a link
    // context menu on an unrelated page). The page-script fallback handles it.
    console.debug('[Unfurl] content script unavailable; using page-script fallback');
  }
  return false;
}

async function copyViaScriptInjection(tabId: number, text: string): Promise<boolean> {
  try {
    const results = await browser.scripting.executeScript({
      target: { tabId },
      args: [text],
      func: async (value: string) => {
        try {
          await navigator.clipboard.writeText(value);
          console.debug('[Unfurl] clipboard write succeeded via injected clipboard API');
          return true;
        } catch (error) {
          console.warn(
            '[Unfurl] injected clipboard API failed; trying execCommand',
            error,
          );
        }

        const textarea = document.createElement('textarea');
        textarea.value = value;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '0';
        textarea.style.left = '0';
        textarea.style.opacity = '0';
        (document.body ?? document.documentElement).append(textarea);
        textarea.focus();
        textarea.select();

        let copied = false;
        try {
          copied = document.execCommand('copy');
        } catch (error) {
          console.error('[Unfurl] injected execCommand("copy") threw', error);
        } finally {
          textarea.remove();
        }
        if (copied) console.debug('[Unfurl] clipboard write succeeded via injected execCommand');
        return copied;
      },
    });
    if (results.some((result) => result.result === true)) return true;
    console.warn('[Unfurl] injected page clipboard write returned false');
  } catch (error) {
    console.error('[Unfurl] script injection clipboard write failed', error);
  }
  return false;
}

async function copyViaOffscreen(text: string): Promise<void> {
  await ensureOffscreenDocument();

  const send = () =>
    browser.runtime.sendMessage({
      type: 'OFFSCREEN_COPY',
      target: 'offscreen',
      text,
    }) as Promise<ClipboardResponse | undefined>;

  let response: ClipboardResponse | undefined;
  try {
    response = await send();
  } catch (error) {
    // The offscreen page may still be starting up right after creation.
    console.warn('[Unfurl] offscreen message failed; retrying once', error);
    await new Promise((resolve) => setTimeout(resolve, 100));
    response = await send();
  }

  if (!response?.ok) {
    const message = response?.error ?? 'No response from the offscreen clipboard document';
    console.error('[Unfurl] offscreen clipboard request failed', message);
    throw new Error(message);
  }
  console.debug('[Unfurl] copy request completed via offscreen document');
}

export async function copyTextToClipboard(text: string, tabId?: number): Promise<void> {
  try {
    if (tabId !== undefined) {
      if (await copyViaContentScript(tabId, text)) return;
      if (await copyViaScriptInjection(tabId, text)) return;
    }
    if (!hasOffscreenSupport()) {
      throw new Error('Clipboard write unavailable: this browser has no offscreen document.');
    }
    await copyViaOffscreen(text);
  } catch (error) {
    console.error('[Unfurl] copyTextToClipboard failed', error);
    throw error;
  }
}
