import { writeClipboardInDocument } from './clipboard/dom';
import { browser } from './platform/browser';

browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (
    typeof message !== 'object' ||
    message === null ||
    (message as { type?: unknown }).type !== 'OFFSCREEN_COPY' ||
    (message as { target?: unknown }).target !== 'offscreen'
  ) {
    return false;
  }

  const text = (message as { text?: unknown }).text;
  if (typeof text !== 'string') {
    console.error('[Unfurl] offscreen copy request had a non-string text value');
    sendResponse({ ok: false, error: 'text must be a string' });
    return false;
  }

  writeClipboardInDocument(text).then(
    () => sendResponse({ ok: true }),
    (error: unknown) => {
      console.error('[Unfurl] offscreen clipboard write failed', error);
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    },
  );
  return true;
});
