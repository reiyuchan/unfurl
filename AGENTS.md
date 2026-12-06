## Project Mission

Implement **Unfurl**, a browser extension that transforms supported social-media URLs into alternative-host URLs intended to generate richer link previews.

The product specifications in `.specs/` and provider configuration in `config/providers.json` are the primary project references.

## Required Reading

Before implementing anything:

1. Read `README.md`.
2. Read `.specs/README.md`.
3. Read all relevant files in `.specs/`.
4. Inspect `config/providers.json`.
5. Follow the implementation sequence in `.specs/08-implementation-plan.md`.

Do not skip the clipboard proof of concept.

## Source of Truth

`config/providers.json` is the single source of truth for:

- Provider IDs and names.
- Source domains.
- Alternative hostnames.
- Provider and host enablement defaults.
- Host priority.
- Health-check configuration.

Rules:

- Never hardcode provider mappings in application logic.
- Never invent additional providers or alternative hosts.
- Never silently change host priority.
- Never remove mappings without an explicit decision.
- Keep provider matching generic and data-driven.
- Bundle the configuration locally with the extension.
- Do not introduce remote configuration fetching unless the specifications are explicitly revised.

If a specification conflicts with the configuration or another specification, report the conflict instead of silently choosing an interpretation.

## Clipboard Integration

Clipboard behavior is subject to browser limitations.

Requirements:

- Build and test a minimal clipboard proof of concept first.
- Do not assume every copy operation can be intercepted.
- Do not assume `navigator.clipboard.writeText()` can be universally intercepted.
- Do not assume native **Copy link address** can be universally intercepted.
- Implement an explicit **Copy link with Unfurl** context-menu action.
- Never poll clipboard contents.
- Do not request clipboard-read permission without an explicitly approved requirement.

Document browser-specific behavior and test results.

## URL Processing

- Use a standards-compliant URL parser.
- Accept supported HTTP(S) URLs only.
- Match hostnames exactly or using valid subdomain boundaries.
- Never use unsafe substring matching.
- Replace only the hostname by default.
- Preserve paths, query strings, and fragments.
- Avoid double-transforming alternative-host URLs.
- Leave unsupported and malformed URLs unchanged.
- Preserve the original URL when transformation cannot be completed.

## Host Health and Failover

- Try enabled hosts in configured priority order.
- Use bounded health-check timeouts.
- Try the next host when the current host fails.
- Cache successful and failed checks temporarily.
- Respect configured cache TTL values.
- Avoid continuous background probing.
- Fall back to the original URL when all alternatives fail.

Important: basic host reachability does not prove third-party crawler compatibility. Never claim that a host is guaranteed to generate previews merely because its health check succeeds.

## Privacy and Permissions

Privacy is a core requirement.

- Never poll or read clipboard contents unnecessarily.
- Never transmit copied URLs.
- Never collect browsing history.
- Do not add analytics or telemetry by default.
- Request only the permissions required by implemented functionality.
- Keep provider configuration bundled locally.

Every requested permission should have a clear technical justification.

## Architecture and Code Quality

- Keep provider configuration separate from application logic.
- Keep URL transformation logic independent from UI components.
- Keep health-check logic modular.
- Prefer small modules with clear responsibilities.
- Avoid unnecessary dependencies.
- Handle malformed URLs, network failures, timeouts, and missing configuration safely.
- Use descriptive naming and consistent formatting.
- Avoid implementing placeholder functionality that appears complete but is not.

## Testing Requirements

Add or update tests for relevant behavior, including:

- Source-domain matching.
- Subdomain matching.
- Unsupported URLs.
- Malformed URLs.
- Already-transformed URLs.
- Path, query, and fragment preservation.
- Host priority.
- Host failover.
- Timeout handling.
- Health-check caching.
- Original URL fallback.
- Clipboard integration and browser limitations.

Run available tests, linting, type checks, and builds before reporting completion.

Never claim a test or browser behavior was verified unless it was actually tested.

## Documentation

When implementation decisions change:

- Update the relevant specification.
- Update `README.md` when setup or user-visible behavior changes.
- Keep examples consistent with `config/providers.json`.

Do not silently diverge from the specifications.

## Task Completion Report

At the end of each implementation task, report:

1. What was implemented.
2. Which files were changed.
3. Tests and commands executed.
4. Known limitations.
5. Any unresolved decisions.

If an important requirement is ambiguous, ask one focused question rather than inventing an answer.
