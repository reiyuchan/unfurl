# Unfurl

<p align="center">
  <img src="public/logo.png" alt="Unfurl logo" width="160" />
</p>

**Every link deserves a preview.**

Unfurl is a browser extension that transforms supported social-media URLs into alternative-host URLs designed to generate richer link previews when shared in messaging apps and other platforms.

It uses a local, data-driven provider configuration and preserves the original URL when no supported transformation is available.

## User Interface

Explore Unfurl's interface and customization options.

<table>
  <thead>
    <tr>
      <th>Interface</th>
      <th>Preview</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Popup</strong></td>
      <td>
        <a href="https://github.com/reiyuchan/Unfurl/wiki/Quick-guide:-user-interface">
          <img src="https://github.com/user-attachments/assets/d9d081de-27c3-4043-a0ee-4b18ae6fc42b" width="100" alt="Popup main interface" />
          <img src="https://github.com/user-attachments/assets/bde698fd-8c4b-4590-bcd9-91cf8fe15d4d" width="100" alt="Popup recent activity" />
        </a>
      </td>
      <td>Quick access to link transformations, supported providers, and recent activity.</td>
    </tr>
    <tr>
      <td><strong>Context Menu</strong></td>
      <td>
        <a href="https://github.com/reiyuchan/Unfurl/wiki/Quick-guide:-user-interface">
          <img src="https://github.com/user-attachments/assets/8826e88b-3318-4d69-841a-ab94e5b691c6" width="180" alt="Unfurl context menu option" />
        </a>
      </td>
      <td>Copy supported links using the browser's right-click context menu.</td>
    </tr>
    <tr>
      <td><strong>Settings</strong></td>
      <td>
        <a href="https://github.com/reiyuchan/Unfurl/wiki/Quick-guide:-user-interface">
          <img src="https://github.com/user-attachments/assets/96c97534-85f0-46a7-adff-5ef2a647fe32" width="100" alt="Provider and host settings" />
          <img src="https://github.com/user-attachments/assets/43f90dda-36bd-4890-a067-a1a7d3b8254b" width="100" alt="Settings preferences" />
        </a>
      </td>
      <td>Customize providers, alternative host priority, notifications, excluded domains, and appearance.</td>
    </tr>
  </tbody>
</table>

[View the complete Quick Guide: User Interface →](https://github.com/reiyuchan/Unfurl/wiki/Quick-guide:-user-interface)

## Project Structure

```text
unfurl/
├── config/
│   └── providers.json
├── .specs/
├── src/
├── public/
├── tests/
├── AGENTS.md
├── README.md
├── build.mjs
└── package.json
```

- `config/providers.json` — single source of truth for provider mappings.
- `.specs/` — product and implementation specifications.
- `src/` — extension source code.
- `public/` — manifest and static pages copied into the build.
- `tests/` — unit and integration tests.
- `dist/` — generated extension build.

## Supported Providers

| Provider    | Source Domain          | Alternative Hosts                                           |
| ----------- | ---------------------- | ----------------------------------------------------------- |
| Bluesky     | `bsky.app`             | `bskx.app`, `bsyy.app`, `vxbsky.app`                        |
| Pixiv       | `pixiv.net`            | `phixiv.net`                                                |
| Instagram   | `instagram.com`        | `oginstagram.com`, `kkinstagram.com`, `ddinstagram.com`     |
| Reddit      | `reddit.com`           | `rxyddit.com`, `rxddit.com`, `vxreddit.com`                 |
| Threads     | `threads.net`          | `fixthreads.net`                                            |
| TikTok      | `tiktok.com`            | `tnktok.com`, `tiktxk.com`, `vxtiktok.com`                  |
| Twitter / X | `x.com`, `twitter.com` | `fixvx.com`, `fixupx.com`, `vxtwitter.com`, `fxtwitter.com` |
| Tumblr      | `tumblr.com`           | `tpmblr.com`                                                |

The source domains are initial assumed canonical mappings. Verify the intended URL formats before release.

## Provider Configuration

`config/providers.json` is the authoritative configuration.

It defines:

- Provider identifiers and display names.
- Supported source domains.
- Alternative hostnames.
- Provider and host enablement defaults.
- Alternative host priority.
- Health-check settings.

The order of hosts in each provider's `hosts` array is the default failover priority. Settings lets you enable or disable individual hosts and reorder them per provider; those overrides are stored with your preferences and never change the bundled configuration.

Provider mappings must be data-driven. Do not hardcode provider-specific mappings in application logic.

The configuration is bundled with the extension. Remote configuration updates are not part of the initial implementation.

## URL Transformation

The initial implementation should:

- Support one plain-text HTTP(S) URL at a time.
- Recognize supported source domains.
- Replace the hostname with an available alternative hostname.
- Preserve the original path, query string, fragment and any explicit port.
- Avoid transforming already-transformed URLs.
- Leave unsupported or malformed URLs unchanged.
- Fall back to the original URL if all alternative hosts fail.

A successful basic reachability check does not guarantee that Discord, Telegram, or another third-party crawler can generate a preview.

## Clipboard Integration

Browser clipboard APIs impose limitations.

The extension may modify clipboard data during a page's `copy` event, but this does not guarantee interception of every copying mechanism.

In particular:

- `navigator.clipboard.writeText()` cannot be universally intercepted.
- Native browser **Copy link address** is not universally interceptable.
- Clipboard polling is not permitted.

The extension must provide an explicit **Copy link with Unfurl** context-menu action as a reliable fallback.

The clipboard proof of concept is implemented. See **Clipboard Behavior and Limitations** for the supported and unsupported paths.

## Privacy

Unfurl follows a privacy-first approach:

- No clipboard polling or unnecessary clipboard reading.
- No copied URL telemetry.
- No browsing-history access.
- No analytics by default.
- Recent activity keeps only time, provider, host and outcome in memory-backed session storage; URLs are never stored.
- Minimal extension permissions.
- Locally bundled provider configuration.

## Specifications

Read the specifications before implementing features:

- `.specs/README.md`
- `.specs/01-product-overview.md`
- `.specs/02-clipboard-integration.md`
- `.specs/03-provider-system.md`
- `.specs/04-extension-ui.md`
- `.specs/05-architecture-and-data.md`
- `.specs/06-permissions-and-privacy.md`
- `.specs/07-testing-and-acceptance.md`
- `.specs/08-implementation-plan.md`

## Development

```bash
npm install
npm test              # unit and integration tests
npm run build         # type-check and bundle both targets
npm run build:chrome  # only dist/chrome/
npm run build:firefox # only dist/firefox/
npm run lint          # ESLint
```

Load `dist/chrome/` as an unpacked extension in Chrome, or `dist/firefox/` as a temporary extension in Firefox 142+ (`about:debugging` → This Firefox → Load Temporary Add-on).

`npm run build` shares one source tree and bundles the background script, content script, popup and settings page for both browsers. Chrome also gets the offscreen clipboard document. The bundled provider configuration is compiled into each build; there is no remote configuration request.

### Releases

`.github/workflows/build.yml` runs tests, build and lint on every push and pull request. Pushing any tag also packages each target as `unfurl-<tag>-chrome.zip` and `unfurl-<tag>-firefox.zip` (each with `manifest.json` at the archive root) and creates a GitHub release with generated notes. Tag the commit and push it:

```bash
git tag v0.1.0
git push origin v0.1.0
```

## Permissions

| Permission        | Why it is required                                                       |
| ----------------- | ------------------------------------------------------------------------ |
| `storage`         | User preferences and the session-backed recent-activity list (no URLs) |
| `contextMenus`    | The explicit “Copy link with Unfurl” and “Copy this page with Unfurl” actions |
| `activeTab`       | Read the current tab address when the popup’s “Copy this page” button is used |
| `scripting`       | Write the clipboard from the active page when its content script is unavailable |
| `clipboardWrite`  | Write the context-menu result and the async automatic-copy replacement   |
| `offscreen`       | Chrome only: a document that can access the clipboard from the MV3 service worker |
| `notifications`   | Optional concise feedback after a context-menu copy                      |

Host permissions are limited to the alternative hosts listed in `config/providers.json`. There is no `<all_urls>` host permission, no `clipboardRead`, no tabs access and no analytics.

## Clipboard Behavior and Limitations

Automatic handling listens for a page `copy` event. It only acts when the copied text is exactly one supported HTTP(S) URL. It writes the original URL immediately, resolves host health in the background, then writes the transformed URL from the focused page content script. If resolution or clipboard writing fails, the original URL remains.

The content script is injected only on configured source domains; copying a supported link while browsing an unrelated site is handled by the context-menu action instead. Some copy paths cannot be intercepted by a page listener or by `navigator.clipboard.writeText()` interception, including browser-native “Copy link address”, address-bar copies and site share/copy buttons. Clipboard polling and clipboard reads are intentionally not used.

For those paths, use **Copy this page with Unfurl** in the popup or right-click the page and choose **Copy this page with Unfurl**. Both take the current page address, run the same provider and host resolver, and copy the transformed URL (or the original URL when no host is available). Clipboard writes happen in the focused page content script; an offscreen document is only used as a Chrome fallback when no content script is available. Firefox does not support offscreen documents, so it uses the content-script and `scripting.executeScript` paths only.

Live checks in Chrome confirmed the explicit copy actions resolve the configured host and write the transformed URL to the clipboard. The automatic page copy-event path still needs a manual check in each browser and profile before release; its decision logic is covered by unit tests.

## Host Health

Health checks run on demand with a per-host timeout and an overall copy deadline. Results are cached per hostname and check mode with success/failure TTLs and jitter. Concurrent checks for one host are shared and concurrency is bounded. Any HTTP response, including a redirect or 4xx, is recorded as `previewUnknown` (“Host reachable; preview rendering not verified”); only a network failure, timeout or 5xx response is treated as a failure. A reachability success is not proof that Discord, Telegram or another crawler will render a preview. A failed CORS/browser-policy request is treated as unknown rather than confirmed downtime.

Health checks contact only configured alternative hosts, never include the copied source URL, and are not run continuously in the background. As with any network request, a check may reveal the user's IP address to that host.

The settings page shows each configured host with its last known in-memory status: **Not checked**, **Host reachable; preview rendering not verified**, or **Temporarily unavailable**. Statuses reset when the service worker restarts, and no status is stored on disk.

## Host Priority and Recent Activity

Settings lists each provider's hosts in the order they will be tried. Use **Up** / **Down** to change priority and the checkbox to disable a host; a disabled host is skipped regardless of its health. The bundled JSON order is the default until you change it.

The popup shows the five most recent copy outcomes as time, provider, host and whether the original link was kept. Entries contain no paths, queries or fragments and are kept only in `chrome.storage.session`, so they survive service-worker restarts but are cleared when the browser closes. There is no clipboard polling involved: entries are written from the resolver result after a copy the extension already handled.

## Release History

[Releases Page][Releases]

## About

[Privacy Policy][Privacy Policy]

[MIT License][License]

<!-----------------[ INTERNAL ]-------------------->
[Privacy Policy]: https://github.com/reiyuchan/unfurl/wiki/Privacy-policy
[License]: LICENSE
[Releases]: https://github.com/reiyuchan/unfurl/releases
