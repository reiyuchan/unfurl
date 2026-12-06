# 02 — Clipboard Integration

## Automatic copy handling
Use a content-script `copy` event listener where supported. For an eligible event:
1. Read the selected/copied text from the event's selection context or `clipboardData`.
2. Confirm it contains exactly one supported HTTP(S) URL and no surrounding prose.
3. Resolve the source provider from the bundled provider configuration.
4. Select an eligible alternative host using the provider health/fallback logic.
5. If a valid replacement is selected, write the transformed URL to `event.clipboardData` and call `preventDefault()`.
6. If parsing, matching, configuration, or host selection fails, do not interfere with the original copy operation.

Do not intercept arbitrary text, multiple URLs, files, or non-HTTP(S) schemes in the initial release.

## Platform limitations
A page `copy` event does not cover every clipboard write path. In particular, `navigator.clipboard.writeText()` and browser-native context-menu actions such as “Copy link address” may bypass the page event. Do not claim universal clipboard interception.

Do not use clipboard polling. Do not request clipboard read access merely to detect copy operations.

## Explicit fallback
Provide a configurable extension context-menu item named **Copy link with Unfurl**. It should:
- Be available for supported link contexts.
- Read the clicked link URL supplied by the browser context-menu event, not by reading the clipboard.
- Apply the same provider matching and host selection/failover logic.
- Copy the transformed URL through a supported MV3 mechanism.
- Copy the original URL if all alternatives are unavailable.
- Provide concise success/failure feedback where practical.

If a service worker cannot safely write to the clipboard directly, investigate an offscreen document and the minimum required permission. Do not introduce broad permissions without documenting why they are necessary.

## Safety and correctness
- Never replace a URL with a malformed or unvalidated URL.
- Do not partially modify clipboard contents.
- If an operation fails, preserve or copy the original URL rather than returning a broken alternative.
- Prevent double transformation.
