import { extractSingleHttpUrl, isTransformableText } from './clipboard/candidate';
import { writeClipboardInDocument } from './clipboard/dom';
import { loadBundledConfig } from './config/bundled';
import type { MessageResponse } from './messaging/messages';
import { browser } from './platform/browser';

const { config } = loadBundledConfig();

async function rewrite(originalUrl: string): Promise<void> {
  try {
    const resolution = (await browser.runtime.sendMessage({
      type: 'RESOLVE_URL',
      url: originalUrl,
    })) as MessageResponse;
    if (!resolution.ok || !resolution.result?.changed) return;
    await writeClipboardInDocument(resolution.result.url);
  } catch (error) {
    // The original URL is already on the clipboard; nothing else to do.
    console.error('[Unfurl] automatic copy rewrite failed', error);
  }
}

document.addEventListener('copy', (event) => {
  const clipboardData = event.clipboardData;
  if (!clipboardData) return;

  const selected = window.getSelection()?.toString() ?? '';
  const candidate = extractSingleHttpUrl(clipboardData.getData('text/plain') || selected);
  if (!candidate || !isTransformableText(candidate, config)) return;

  try {
    clipboardData.setData('text/plain', candidate);
  } catch {
    return;
  }
  event.preventDefault();
  void rewrite(candidate);
});

browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (
    typeof message !== 'object' ||
    message === null ||
    (message as { type?: unknown }).type !== 'WRITE_CLIPBOARD'
  ) {
    return false;
  }
  const text = (message as { text?: unknown }).text;
  if (typeof text !== 'string') {
    sendResponse({ ok: false, error: 'text must be a string' });
    return false;
  }
  writeClipboardInDocument(text).then(
    () => sendResponse({ ok: true }),
    (error: unknown) => {
      console.error('[Unfurl] content-script clipboard write failed', error);
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    },
  );
  return true;
});
