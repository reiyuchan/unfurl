# 01 — Product Overview

## Purpose
Unfurl is a browser extension that transforms copied URLs into alternative URLs intended to produce richer previews/embeds in messaging and social applications.

## Primary goals
- Transform a supported source URL to a configured alternative host when a suitable host is available.
- Support multiple alternative hosts for a provider and automatically skip hosts currently known to be unhealthy.
- Preserve the original URL when no configured alternative can be safely selected.
- Keep provider mappings externalized in a bundled JSON configuration.
- Make behavior predictable, privacy-conscious, and transparent to the user.

## Initial scope
- Manifest V3 for Chrome and Firefox, sharing one source tree with per-browser bundles and manifests (`dist/chrome/`, `dist/firefox/`).
- Single plain-text HTTP(S) URL per copy operation.
- Configured source domains only.
- Preserve path, query string, and fragment unless a supplied provider rule explicitly says otherwise.
- Avoid transforming an already transformed URL.
- Unknown or unsupported URLs are copied unchanged.
- An explicit extension context-menu action, “Copy link with Unfurl”, is the reliable fallback where automatic page-copy interception is unavailable.

## Host availability and fallback
Each provider may define an ordered list of alternative hosts. Unfurl selects the first eligible host according to the rules in `03-provider-system.md`. If a host is unhealthy, Unfurl tries the next configured host. If none is eligible, it copies the original URL unchanged.

A host being reachable is not proof that the destination platform can generate a rich preview. The implementation must distinguish:
1. **Reachability health** — whether the host can be contacted and responds within the configured timeout.
2. **Preview-service health** — whether the host appears to perform the provider-specific transformation/metadata behavior required for previews.

Only checks that can be performed reliably from the extension may be used. If preview-service health cannot be verified from the browser, label it as unknown rather than healthy. Do not promise that a browser-side check guarantees Discord, Telegram, or another third party will render an embed.

## Non-goals for the initial release
- Guaranteed interception of every clipboard write or browser-native copy command.
- Clipboard polling or reading clipboard contents in the background.
- Remote provider configuration updates.
- Uploading URLs or browsing activity to a server.
- Analytics by default.
