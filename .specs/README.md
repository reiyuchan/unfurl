# Unfurl — Specification Index

These documents define the product and implementation requirements for the Unfurl browser extension.

## Source of truth
- `providers.json` is the sole source of provider and alternative-host mappings.
- Provider transformation behavior must be generic and data-driven. Do not hardcode provider-specific host mappings in application code.
- The actual `providers.json` values will be supplied separately. Never invent, assume, or silently add mappings.
- The bundled JSON file is authoritative for the initial release. Remote configuration updates are out of scope unless separately approved.

## Documents
1. `01-product-overview.md` — goals, scope, user flows
2. `02-clipboard-integration.md` — copy interception and fallback behavior
3. `03-provider-system.md` — provider JSON schema, host selection, health checks, failover
4. `04-extension-ui.md` — popup and settings
5. `05-architecture-and-data.md` — architecture, loading, state and caching
6. `06-permissions-and-privacy.md` — permissions and data handling
7. `07-testing-and-acceptance.md` — test requirements
8. `08-implementation-plan.md` — implementation phases

## Agent instructions
Read all relevant specifications before implementation. Follow the phases in `08-implementation-plan.md`. Prove clipboard behavior in a small proof of concept before building the full UI. Treat these specs and the supplied `providers.json` as the source of truth. If requirements conflict with browser platform limitations, document the limitation and propose the smallest safe alternative; do not claim unsupported clipboard interception. Do not invent provider mappings.

Implement host failover as specified in `03-provider-system.md`. In particular, distinguish basic host reachability from successful preview-service behavior: do not claim that a host is preview-capable based only on a successful TCP connection or homepage response.
