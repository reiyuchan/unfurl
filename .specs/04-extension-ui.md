# 04 — Extension UI

## Popup
The popup should provide:
- Global Unfurl enable/disable toggle.
- Provider list with per-provider enable/disable controls.
- Short explanation of what Unfurl changes.
- Link to settings.
- Privacy-safe recent activity showing time, provider, host and outcome; never full URLs.

## Settings
Include:
- Per-provider enablement.
- Per-host enablement and priority order.
- Excluded source domains.
- Context-menu action enablement.
- Notification preferences.
- Light/dark/system theme preference.

Host health may be displayed as a subtle status such as Available, Temporarily unavailable, or Not checked. The settings page lists each host with its enable toggle, priority controls and conservative status text. Avoid implying that “Available” guarantees a third-party platform will render a preview. Where appropriate, use wording such as “Host reachable; preview rendering not verified.”

## Fallback feedback
When the preferred host is unavailable and a later host is selected, do not interrupt the copy flow with a modal. An optional unobtrusive notification may say that an alternate host was used. If every host is unavailable, copy the original URL and optionally explain that no configured preview host was available.

## UI principles
- Keep the popup compact and accessible.
- Use clear labels and keyboard-operable controls.
- Do not expose full copied URLs in recent activity or diagnostics.
- Do not add controls for behavior that is not implemented.
