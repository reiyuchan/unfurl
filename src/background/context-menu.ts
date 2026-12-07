import type { ProviderConfig } from '../config/types';
import type { ResolveResult } from '../resolve';

export const CONTEXT_MENU_ID = 'unfurl-copy-link';
export const CONTEXT_MENU_PAGE_ID = 'unfurl-copy-page';

export function contextMenuUrl(
  menuItemId: string | number,
  info: { linkUrl?: string; pageUrl?: string },
): string | undefined {
  if (menuItemId === CONTEXT_MENU_ID) return info.linkUrl;
  if (menuItemId === CONTEXT_MENU_PAGE_ID) return info.pageUrl;
  return undefined;
}

/** Link contexts where the explicit action is offered. */
export function buildContextMenuPatterns(config: ProviderConfig): string[] {
  const patterns = new Set<string>();
  for (const provider of config.providers) {
    for (const domain of provider.sourceDomains) {
      patterns.add(`*://${domain}/*`);
      patterns.add(`*://*.${domain}/*`);
    }
  }
  return [...patterns];
}

export function feedbackFor(result: ResolveResult): string {
  if (!result.changed) {
    return result.reason === 'no-eligible-host'
      ? 'No preview host available; copied the original link.'
      : 'Copied the original link.';
  }
  if (result.usedFallback) {
    return `Alternate preview host used: ${result.hostname}. Preview rendering is not verified.`;
  }
  return `Copied link with Unfurl${result.providerName ? ` (${result.providerName})` : ''}.`;
}

export interface ContextMenuDeps {
  resolve: (url: string) => Promise<ResolveResult>;
  copy: (text: string) => Promise<void>;
  notify: (message: string) => void | Promise<void>;
  notificationsEnabled: boolean;
  onError?: (error: unknown) => void;
}

export interface ContextMenuOutcome {
  handled: boolean;
  copied: boolean;
  result?: ResolveResult;
}

/**
 * Context-menu flow. It always copies something: the transformed URL when one
 * is resolved, otherwise the original link.
 */
export async function handleContextMenuClick(
  linkUrl: string | undefined,
  deps: ContextMenuDeps,
): Promise<ContextMenuOutcome> {
  if (!linkUrl) return { handled: false, copied: false };

  let result: ResolveResult | undefined;
  try {
    result = await deps.resolve(linkUrl);
  } catch (error) {
    deps.onError?.(error);
    result = undefined;
  }

  const text = result?.url ?? linkUrl;
  try {
    await deps.copy(text);
  } catch (error) {
    deps.onError?.(error);
    if (deps.notificationsEnabled) await deps.notify('Unfurl could not copy the link.');
    return { handled: true, copied: false, result };
  }

  if (deps.notificationsEnabled) {
    await deps.notify(result ? feedbackFor(result) : 'Copied the original link.');
  }
  return { handled: true, copied: true, result };
}
