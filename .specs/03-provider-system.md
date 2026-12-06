# 03 — Provider System and Host Failover

## Core rule
`providers.json` is the sole source of truth for provider matching and alternative-host mappings. Provider-specific mappings must not be hardcoded in application logic. The coding agent must not invent mappings; only values supplied and approved by the project owner may be included.

## Configuration shape
Use a provider-oriented JSON structure. The following is illustrative only; the example hostnames are placeholders and must not be treated as real mappings.

```json
{
  "version": 1,
  "providers": [
    {
      "id": "example-provider",
      "name": "Example Provider",
      "enabledByDefault": true,
      "sourceDomains": ["source.example", "www.source.example"],
      "hosts": [
        {
          "id": "primary",
          "hostname": "preview-a.example",
          "enabledByDefault": true
        },
        {
          "id": "secondary",
          "hostname": "preview-b.example",
          "enabledByDefault": true
        }
      ],
      "healthCheck": {
        "mode": "reachability",
        "timeoutMs": 3000,
        "successTtlSeconds": 300,
        "failureTtlSeconds": 60
      }
    }
  ]
}
```

## Schema and validation
- `version`: required positive integer used for schema evolution.
- `providers`: required array.
- `id`: required stable unique identifier.
- `name`: required display name.
- `enabledByDefault`: boolean.
- `sourceDomains`: non-empty array of normalized hostnames.
- `hosts`: ordered array of alternative host definitions. Array order is priority order.
- Each host has a stable `id`, a `hostname`, and `enabledByDefault`.
- Hostnames must contain only a hostname; reject schemes, paths, credentials, query strings, fragments, whitespace, and invalid hostname syntax.
- Reject duplicate provider IDs, duplicate host IDs within a provider, and duplicate normalized source domains.
- Validate the full configuration at startup. Invalid provider entries should be rejected safely and reported to development diagnostics; a malformed overall document must not crash the extension.
- Unknown fields may be ignored for forward compatibility only when doing so cannot change security-sensitive behavior.
- User enable/disable preferences are stored separately and must not mutate the bundled configuration.

## Matching and URL transformation
- Normalize hostnames case-insensitively and remove a trailing dot for comparisons.
- Match exact domains or explicitly configured subdomains only. Do not use unsafe substring matching (for example, `notyoutube.com` must not match `youtube.com`).
- Resolve the most specific valid provider match deterministically.
- Select the first enabled and currently eligible host in configured order.
- Replace only the URL hostname. Preserve scheme, port policy, path, query, and fragment according to the provider's explicit rules. By default preserve path, query, and fragment; do not silently invent provider-specific rewrites.
- Do not transform a URL whose hostname is already one of that provider's configured alternative hosts.
- If no provider matches, the provider is disabled, or no alternative host is eligible, leave the original URL unchanged.

## Ordered host failover
For a provider with hosts `[primary, secondary, tertiary]`:
1. Consider hosts in JSON order.
2. Skip hosts disabled by bundled defaults or user preference.
3. Consult the host health cache. A host in a temporary unhealthy state is skipped until its failure TTL expires.
4. For hosts with unknown or expired health, run a bounded health check.
5. Select the first host that passes the configured check.
6. If a check fails or times out, mark that host temporarily unhealthy and continue to the next host.
7. If every host is disabled, unhealthy, or fails its check, return the original URL unchanged.

The fallback process must be bounded by per-host timeouts and a reasonable overall deadline. Do not let a copy operation hang indefinitely. If the overall deadline is reached, use the best already-confirmed eligible host if one exists; otherwise use the original URL.

## Health-check semantics
Health checking must distinguish the following states:
- `unknown`: no recent check is available.
- `healthy`: the configured check succeeded recently.
- `unhealthy`: the configured check failed or timed out recently.
- `previewUnknown`: the host is reachable, but preview-service behavior cannot be verified reliably.

A basic reachability check may use a lightweight request to the host root or a configured health endpoint, subject to browser CORS, CSP, mixed-content, and network restrictions. Use only checks that the browser can perform legitimately. A failed CORS response does not necessarily mean the remote host is down; classify ambiguous browser-policy failures as `unknown` rather than definitively unhealthy.

A successful root response proves only reachability. It does **not** prove that the provider-specific URL transformation works or that Discord/Telegram can fetch metadata. If the provider configuration later supplies a reliable provider-specific test URL or validation method, it may be used. Do not invent test URLs or claim third-party preview success based on a homepage check.

The extension cannot directly guarantee how an external platform's crawler will fetch or render a URL. Present this as an inherent limitation.

## Caching and retry behavior
- Cache health per normalized alternative hostname (and check mode where relevant), not per full user URL.
- Cache successful reachability checks for the configured success TTL.
- Cache confirmed failures for the configured failure TTL; failures should generally expire sooner than successes so recovered hosts can be retried.
- Apply a small randomized jitter to retry timing to avoid synchronized bursts.
- Do not run duplicate concurrent checks for the same host; share an in-flight check.
- Do not continuously probe hosts in the background. Check on demand when a transformation needs a host.
- Do not persist full copied URLs as part of health state.
- Bound concurrency and request frequency.
- User-disabled hosts must remain disabled regardless of health status.

## User preferences and diagnostics
The UI may expose provider enablement and, if useful, host priority/enablement in a later version. For the initial release, preserve the JSON order as priority unless a separate approved UI requirement says otherwise. An approved settings UI now lets users enable/disable hosts and reorder them per provider; the override lives in user preferences and the bundled order remains the default.

Diagnostics may show host status and last-check time, but must not expose full copied URLs. Avoid alarming users for transient or ambiguous browser-network errors.

## Example behavior
If host A times out, host B returns a successful reachability result, and host C is not needed, select host B. If host A and B fail and C passes, select C. If all three fail or cannot be checked before the deadline, copy the original URL unchanged.
