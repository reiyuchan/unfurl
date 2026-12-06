# 08 — Implementation Plan

## Phase 1: Repository inspection
- Inspect the existing project structure, tooling, manifest, and build setup.
- Read all specifications.
- Identify the current clipboard interception approach and browser constraints.
- Do not add provider mappings that have not been supplied.

## Phase 2: Clipboard proof of concept
- Build a minimal content-script copy-event prototype.
- Verify which copy flows can be intercepted.
- Test `event.clipboardData` replacement and `preventDefault()`.
- Document unsupported flows.
- Verify the explicit context-menu fallback and determine the least-privilege MV3 clipboard-write implementation.

## Phase 3: Configuration and provider engine
- Add the bundled `providers.json` file.
- Implement schema parsing and validation.
- Implement exact domain matching.
- Implement safe hostname-only replacement and URL preservation.
- Add tests before integrating clipboard behavior.

## Phase 4: Health checks and failover
- Implement on-demand, time-bounded host checks.
- Implement health states, success/failure TTLs, and in-flight request deduplication.
- Implement ordered fallback through configured hosts.
- Ensure ambiguous browser-policy failures are not mislabeled as definite downtime.
- Return the original URL when no host can safely be selected.
- Test deadlines, timeouts, cache expiration, recovery, and all-hosts-failed behavior.

## Phase 5: Clipboard and context-menu integration
- Connect both automatic copy handling and the explicit context-menu action to the same resolver.
- Ensure failures never produce malformed replacement URLs.
- Add unobtrusive feedback where appropriate.

## Phase 6: Popup and settings
- Implement global and per-provider controls.
- Add exclusions, context-menu preference, notifications, and theme settings.
- Display host health conservatively without promising third-party preview success.

## Phase 7: Privacy, testing, and release hardening
- Audit permissions and data storage.
- Verify no clipboard polling, background clipboard reads, or URL telemetry.
- Run unit, integration, and browser tests.
- Document limitations and user-facing behavior.
- Verify every mapping against the supplied configuration.
