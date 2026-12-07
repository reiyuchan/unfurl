# 05 — Architecture and Data

## Configuration source
Bundle `providers.json` with the extension. Load it through the extension's packaged resources; do not fetch it remotely in the initial release. It is the only source of provider mappings.

Suggested logical modules:
- `platform`: a promise-based WebExtension adapter (`globalThis.browser ?? globalThis.chrome`) used by every browser-dependent module.
- `config`: load, parse, validate, and expose provider configuration.
- `providers`: domain matching and provider lookup.
- `transform`: safe URL parsing and hostname replacement.
- `health`: on-demand host checks, timeout handling, caching, and in-flight request deduplication.
- `clipboard`: copy-event integration and explicit context-menu copy flow.
- `settings`: user preferences stored separately from bundled provider data.
- `ui`: popup and settings presentation.

## Host health model
Maintain health state keyed by normalized hostname and check mode. Suggested fields:
- `status`: `unknown | healthy | unhealthy | previewUnknown`
- `checkedAt`: timestamp of last completed check.
- `expiresAt`: timestamp when the result should be rechecked.
- `failureReason`: sanitized category such as timeout, network, HTTP error, or browser-policy-ambiguous.

Do not store the original copied URL in health records.

## Failover algorithm
Expose one shared function for all copy entry points, conceptually:

`resolveReplacementUrl(originalUrl, preferences, providerConfig)`

It should:
1. Parse and validate the original URL.
2. Match a provider using exact normalized domain rules.
3. Apply global, provider, and host preferences.
4. Iterate hosts in configured priority order.
5. Use cached health where valid; otherwise run a bounded on-demand check.
6. Select the first eligible host.
7. Replace the hostname while preserving URL components according to provider rules.
8. Return the original URL if no safe host is available.

The content-script copy handler and context-menu action must use the same resolver to avoid inconsistent behavior.

## Browser support and MV3 constraints
- Chrome and Firefox share the same source and provider configuration.
- Generate browser-specific manifests from one source: Chrome uses a service worker and the offscreen clipboard fallback; Firefox uses a classic background script and has no offscreen permission.
- Keep the background bundle as a classic IIFE so Firefox MV3 event pages load it reliably.
- Feature-detect Chrome-only APIs (such as `offscreen`) instead of assuming they exist.
- Account for Manifest V3 service-worker suspension and lifecycle.
- Do not assume content scripts can perform arbitrary cross-origin health checks; browser CORS and host permissions may restrict them.
- Prefer centralizing health checks in the extension context with only the minimum required host permissions, or document why a different approach is necessary.
- Do not add broad `<all_urls>` access without a justified requirement and explicit review.
- Health checks must be abortable and time-bounded.
- A service-worker restart may discard in-memory cache; persistence is optional for initial release. If persisted, store only minimal hostname-level health data.

## Failure handling
- Configuration load/validation failure: disable transformation safely and preserve original URLs.
- Network timeout or confirmed host failure: mark host temporarily unhealthy and try the next host.
- Ambiguous CORS/browser-policy failure: do not confidently label host down; use a safe fallback policy and preserve the original URL if no host can be verified.
- URL construction/validation failure: skip that host and continue.
- All hosts exhausted: return original URL.
