# 07 — Testing and Acceptance

## Configuration tests
- Valid `providers.json` loads successfully.
- Missing required fields, invalid hostnames, duplicate IDs, and malformed JSON are rejected safely.
- Unknown provider domains remain unchanged.
- Matching is case-insensitive and does not use unsafe substring matching.
- Multiple source domains can map to one provider.
- No provider mappings exist in application code outside the supplied JSON.

## Transformation tests
- Correctly replaces only the hostname.
- Preserves scheme, path, query, and fragment by default.
- Handles ports according to documented provider policy.
- Does not double-transform alternative-host URLs.
- Disabled providers and hosts are skipped.
- Invalid candidate URLs are rejected.

## Failover tests
- First configured healthy host is selected.
- If the first host times out, the next eligible host is checked.
- If the first host returns a confirmed failure, the next host is tried.
- If the first host is cached unhealthy, it is skipped until its failure TTL expires.
- A cached healthy host is reused until its success TTL expires.
- Expired health entries trigger a new check.
- If every host fails, the original URL is returned.
- If the overall deadline expires, the operation terminates promptly and returns a safe result.
- Concurrent requests for the same host share one in-flight check.
- Ambiguous CORS/browser-policy failures are not incorrectly classified as confirmed host downtime.
- A successful root response is not treated as proof that a third-party crawler can render a preview.

## Clipboard tests
- Supported single URL is transformed when a healthy alternative is available.
- Original URL remains unchanged when no provider matches.
- Original URL remains unchanged when every alternative is unavailable.
- Plain text, multiple URLs, unsupported schemes, and malformed URLs are not transformed.
- Context-menu action uses the same resolver and failover logic.
- Unsupported clipboard pathways are documented; no claim of universal interception is made.

## Cross-browser build tests
- Both `dist/chrome/` and `dist/firefox/` build from the shared source.
- The Firefox manifest uses `background.scripts`, omits the `offscreen` permission, and declares `browser_specific_settings.gecko`.
- The Chrome manifest keeps the service worker and `offscreen` permission.
- Clipboard code skips the offscreen fallback when the API is absent.

## Privacy and permission tests
- No clipboard polling or background clipboard reads.
- No full copied URL is persisted.
- No copied URL is sent to a remote service.
- Permissions are limited to implemented functionality.
- Health checks do not include source URL data by default.

## Release acceptance
The extension is not ready until the clipboard proof of concept works in supported scenarios, fallback behavior is tested, all provider mappings are supplied/approved, and browser permission limitations are documented.
