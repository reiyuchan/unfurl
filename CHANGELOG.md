# Changelog

## 0.2.0 — 2026-12-07

### Added

- Firefox support: a Manifest V3 build compiled from the same source tree into `dist/firefox/`.
- A promise-based WebExtension adapter (`globalThis.browser ?? globalThis.chrome`) used by the background, content script, popup, options page, storage and clipboard code.
- An AMO-ready Firefox manifest with a classic background script and `browser_specific_settings.gecko`, including `data_collection_permissions.required: ["none"]`.

### Changed

- Chrome and Firefox manifests are generated from one source; builds emit `dist/chrome/` and `dist/firefox/`.
- The Chrome-only offscreen clipboard fallback is feature-detected and excluded from the Firefox bundle.
- The options page uses `options_ui` so it works on Firefox 142+ as well as Chrome.
- CI uploads both unpacked builds and publishes `unfurl-<tag>-chrome.zip` and `unfurl-<tag>-firefox.zip` on tag pushes.
- The Firefox minimum supported version is 142.

### Fixed

- Stabilized the resolver overall-deadline test against millisecond timing races.
