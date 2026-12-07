# 06 — Permissions and Privacy

## Principles
- No clipboard polling.
- No background clipboard reads.
- No transmission of copied URLs to Unfurl servers.
- No browsing-history collection.
- No analytics by default.
- Do not persist full copied URLs.
- Bundled provider configuration requires no remote configuration request.

## Permissions
Request only permissions required by implemented features. Review the need for:
- `contextMenus` for the explicit copy action.
- `storage` for user preferences and optional minimal host-health cache.
- `clipboardWrite` for explicit context-menu copying, plus the Chrome-only `offscreen` permission for its background clipboard fallback. Firefox builds omit `offscreen` and use content-script/script-injection paths.
- Host permissions limited to configured alternative hosts if required for health checks.

Do not request `clipboardRead` for the intended workflow. Do not request broad host access without documenting the exact need and user impact.

For AMO, declare `browser_specific_settings.gecko.data_collection_permissions.required: ["none"]`: Unfurl collects and transmits no user data.

## Health-check privacy
Health checks contact configured alternative hosts on demand. They must not include the original source URL, user identifiers, or copied content unless a future provider-specific check is explicitly reviewed and approved. Prefer a host root or a supplied static health endpoint.

Explain in the privacy documentation that a health check may reveal the user's IP address to the alternative host, as ordinary network requests do. Do not perform continuous background probing.

## Data retention
Persist only user settings and, if necessary, minimal hostname-level health state with expiration. Do not store copied URLs, page contents, or selection text. Recent activity may be kept in memory-backed session storage as time, provider, host and outcome metadata, which contains no URL and is cleared when the browser closes.
