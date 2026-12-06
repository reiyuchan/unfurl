/**
 * Clipboard write for a focused extension/page document. Offscreen documents
 * are never focused, so this is used from content scripts and as a fallback.
 */
export async function writeClipboardInDocument(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    console.debug('[Unfurl] clipboard write succeeded via navigator.clipboard');
    return;
  } catch (error) {
    console.warn('[Unfurl] navigator.clipboard.writeText failed; trying execCommand', error);
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '0';
  textarea.style.left = '0';
  textarea.style.opacity = '0';
  document.body.append(textarea);
  textarea.focus();
  textarea.select();

  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch (error) {
    console.error('[Unfurl] execCommand("copy") threw', error);
    throw error;
  } finally {
    textarea.remove();
  }

  if (!copied) {
    throw new Error('Clipboard write failed');
  }
  console.debug('[Unfurl] clipboard write succeeded via execCommand');
}
