# Instagram Story Saver

![Version](https://img.shields.io/badge/version-1.6.0-24292f) ![Chrome](https://img.shields.io/badge/Chrome-116%2B-4285F4?logo=googlechrome&logoColor=white) ![Manifest](https://img.shields.io/badge/Manifest-V3-24292f) ![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-F7DF1E?logo=javascript&logoColor=black) ![Tests](https://img.shields.io/badge/tests-42%20passed-2ea44f) ![Status](https://img.shields.io/badge/status-release%20candidate-orange)

**A privacy-focused Chrome extension for saving photos and videos from Instagram Stories and Highlights, and individual or all photos from open Instagram posts.**

Instagram Story Saver adds download controls to the currently open Instagram story or photo publication. It saves the selected media to a dedicated folder in Chrome's configured download directory and automatically includes the Instagram profile username in the filename.

Built with vanilla JavaScript and Chrome Manifest V3, the extension runs locally without a backend, third-party processing services, analytics, or external runtime dependencies. It uses direct media downloads when possible and local video processing as a fallback for more complex playback formats.

> **Release status:** v1.6.0 — Post Photo Downloads (Release Candidate). All 42 automated tests pass, but end-to-end testing against a live, authenticated Instagram session remains pending.

## Table of contents

- [Features](#features)
- [Installation](#installation)
- [Usage](#usage)
- [Download location and filenames](#download-location-and-filenames)
- [Media support](#media-support)
- [How it works](#how-it-works)
- [Security](#security)
- [Privacy](#privacy)
- [Browser permissions](#browser-permissions)
- [Project structure](#project-structure)
- [Development and testing](#development-and-testing)
- [Troubleshooting](#troubleshooting)
- [Known limitations](#known-limitations)
- [Contributing](#contributing)
- [License and disclaimer](#license-and-disclaimer)

## Features

- **Stories and Highlights:** save media from both regular stories and saved highlight collections.
- **Photo and video support for Stories:** handle supported image formats and video containers, including MP4 and WebM.
- **Post photos:** save the current photo or all photos in an open carousel, in original slide order. Videos inside posts are skipped.
- **Integrated download button:** access the download action from the upper-right area of the story viewer without opening a separate extension popup.
- **Current-story detection:** identify the selected media as users navigate between stories, including stories within the same highlight collection.
- **Original media when available:** save complete CDN files or original Blob data without re-encoding when validation succeeds.
- **Video fallback:** process available MediaSource segments or capture the active video player's media stream locally when an original file cannot be retrieved.
- **Automatic file naming:** include the profile username, UTC timestamp, and story identifier in the filename.
- **Organized downloads:** save files in dedicated `Instagram Stories` and `Instagram Posts` subfolders and avoid overwriting existing files.
- **Security hardening:** validate download URLs, message senders, media types, file signatures, filenames, and resource limits.
- **Local processing:** no separate server, account registration, API key, npm installation, or build step.

## Installation

### Requirements

| Requirement | Details |
| --- | --- |
| Browser | Google Chrome 116 or later |
| Instagram | An existing browser session with access to the selected story or post |
| Runtime dependencies | None |
| Node.js | 22 or later, only for development and automated tests |

### Install from source

1. Download the repository as a ZIP from **Code → Download ZIP**, or clone it:

   ```bash
   git clone https://github.com/NkeX/Instagram-Story-Saver.git
   cd Instagram-Story-Saver
   ```

2. Extract the ZIP if you downloaded an archive.
3. Open `chrome://extensions/` in Google Chrome.
4. Enable **Developer mode** in the upper-right corner.
5. Click **Load unpacked** and select the directory containing `manifest.json`.
6. Confirm the extension is enabled, then reload Instagram with `Ctrl + Shift + R` (or `Cmd + Shift + R` on macOS).

The repository is intended for unpacked installation. This README does not claim that the extension is available on the Chrome Web Store.

### Update an existing installation

1. Replace the existing extension files with the new version.
2. Open `chrome://extensions/` and click the reload icon on the extension card.
3. Review any permission changes and keep only one version of the extension enabled.
4. Hard-refresh all open Instagram tabs. This is important because media observation hooks must initialize when the page loads.

## Usage

1. Open [Instagram](https://www.instagram.com/) and sign in normally if required.
2. Open a regular Story or Highlight you are authorized to view and save.
3. Click the extension's download icon in the upper-right area of the story.
4. Wait for validation or video processing to finish. Keep the story open while recording is in progress.
5. Find the saved file in Chrome's Downloads (`Ctrl + J`) or in the `Instagram Stories` subfolder.

The extension downloads one selected story at a time. It does not automatically download every story in a profile or highlight collection.

Supported route patterns:

```text
https://www.instagram.com/stories/username/123456789/
https://www.instagram.com/stories/highlights/17900000000000000/
```

### Photo posts and carousels

1. Open a photo publication from a profile or its permalink (`/p/SHORTCODE/`, including `/username/p/SHORTCODE/`). The controls appear over the media, not on profile grid thumbnails.
2. Click **Download current photo** to save the selected image. In a recognized carousel, use **Download all photos in this post** to save every photo as a separate file.
3. Keep the publication open until the batch finishes. Each photo is validated and downloaded sequentially in slide order. Video slides are skipped, not saved as thumbnails. No ZIP is created.
4. Check `Instagram Posts` in Chrome's downloads folder. If an item fails validation or the post changes, the batch stops and reports how many photos were saved; previous successful downloads remain.

Batch mode requires complete carousel metadata already received by Instagram and a match to the currently visible media. It supports up to 20 slides per publication. If the full list is unavailable, reopen the post or download photos individually; the extension will not silently treat an incomplete list as a complete carousel. A single-photo download may use the currently displayed CDN image when higher-resolution metadata is not available. The feature does not download the entire profile or videos from posts/Reels.

### Language support

The extension automatically uses Chrome’s UI locale via the built-in `chrome.i18n` API. English (`en`) and Russian (`ru`) are supported; unsupported locales fall back to English. Tooltips, accessible button labels, download status, recording progress and error messages are localized, as is the extension description. No language detection service or extra permission is used. Change Chrome’s display language and restart Chrome if needed, then reload the Instagram page. Instagram’s own language setting does not control the extension’s language. The download folder and filename format remain unchanged.

Translations live in `_locales/en/messages.json` and `_locales/ru/messages.json`. To add a language, copy the English message catalog into a supported Chrome locale directory and translate its values, keeping message keys and placeholders intact.

## Download location and filenames

Files are stored relative to Chrome's configured download directory. The subfolder is created automatically as needed; the extension does not require unrestricted filesystem access.

```text
Downloads/
├── Instagram Stories/
│   ├── example_user_2026-12-07_10-15-30_123456789.jpg
│   ├── example_user_2026-12-07_10-16-05_123456790.mp4
│   └── another_profile_2026-12-07_10-17-12_123456791.webm
└── Instagram Posts/
    ├── example_user_AbC123_01.jpg
    ├── example_user_AbC123_02.jpg
    └── example_user_AbC123_03.jpg
```

Filename pattern:

```text
username_YYYY-MM-DD_HH-mm-ss_ID.ext
```

| Component | Description |
| --- | --- |
| `username` | Detected Instagram profile username, normalized for safe filenames |
| `YYYY-MM-DD_HH-mm-ss` | Download timestamp in UTC |
| `ID` | Individual story identifier when available; otherwise a numeric fallback hash |
| `ext` | Extension derived from the validated media format |

A highlight collection ID is not treated as an individual story ID. When a filename already exists, Chrome assigns a unique name rather than overwriting the existing file. If the owner cannot be identified, the extension reports an error instead of using an invented username.

Post filenames follow `username_SHORTCODE_NN.ext`, where `NN` is the original slide position (01–20). Skipped video slides leave gaps. Single-photo fallback uses 01 when a carousel is not detected, or 00 when a carousel is detected but its current position is unknown. Repeated downloads use Chrome's unique-name handling. File extensions reflect the validated format.

Chrome download preferences and browser policies may affect the final download experience.

## Media support

| Media | Formats / method | Quality and compatibility |
| --- | --- | --- |
| Images | JPEG, PNG, WebP, AVIF, GIF | Original file when a valid complete response is available |
| Direct video | MP4, WebM, MOV | Original file when a valid complete response is available |
| Complete video Blob | Supported MP4 or WebM data | Original data when accessible and accepted by validation |
| MediaSource video | Local mirror of available complete segments | May require re-encoding; depends on available buffers |
| Player-stream fallback | `captureStream()` and `MediaRecorder` | May require re-encoding; depends on browser and playback behavior |

Supported formats are subject to URL, size, MIME, and file-header checks. A supported container does not guarantee that every codec or Instagram delivery method will work. Audio is preserved when a usable audio track is available to the recording pipeline.

## How it works

The extension separates page-level media detection from privileged download operations.

```mermaid
flowchart TD
    A[Trusted user click] --> B[Isolated content script]
    C[Instagram DOM and bounded media caches] --> B
    B --> D{Complete media URL available?}
    D -->|Yes| E[Service worker validates request]
    E --> F[Offscreen document fetches media]
    F --> G{File accepted?}
    G -->|Yes| H[Validated local Blob]
    G -->|Video rejected| I[Local video fallback]
    D -->|No, video| I
    D -->|No, photo| K[Report error]
    G -->|Photo rejected| K
    I --> J[Original Blob, MediaSource mirror or player capture]
    J --> L[Validated recording transfer and assembly]
    L --> H
    H --> M[Chrome Downloads]
```

### Media detection

For posts, `post-cache.js` observes supported carousel metadata on profile and post routes, retaining only bounded media records. `post-content.js` identifies the visible photo in the open publication and matches it to the carousel record before starting an ordered batch. Each photo passes the same offscreen validation pipeline as a story photo.

Early MAIN-world scripts observe relevant metadata and MediaSource buffers already received by the Instagram page. An isolated content script identifies the active story, resolves the media source and profile name, and handles the download button. The MAIN-world scripts have no privileged extension API access.

### Direct downloads

The service worker validates the request and delegates fetching to an offscreen document. Only allowlisted HTTPS Meta CDN URLs are accepted. Fetches omit credentials and referrers, disallow redirects, and require a complete response. The received data is checked before Chrome receives a local Blob URL for saving.

### Video fallback

When direct video retrieval fails, the extension attempts to obtain a complete original Blob. If that is unavailable, it may reconstruct playback in a separate local player from already buffered MediaSource data, or capture the original player's media stream. It does not record the desktop, microphone, or unrelated browser tabs. The recording is transferred to the offscreen document for validation and assembly.

## Security

Version 1.4.0 introduces a dedicated security-hardening layer. Its design reduces unnecessary privileges and limits how untrusted page data can reach the download pipeline.

| Control | Implementation |
| --- | --- |
| User initiation | Real browser click required via `Event.isTrusted` |
| Message validation | Sender identity, top-level Instagram route, tab/document IDs, permitted actions and payload schemas |
| Network restrictions | HTTPS Meta CDN allowlist; no arbitrary hosts, embedded credentials, redirects or range responses |
| Credential handling | Direct fetches use `credentials: 'omit'` and `referrerPolicy: 'no-referrer'` |
| Media validation | Supported MIME and file-header signature checks; output extension derived from detected content |
| File path protection | Normalized username and numeric ID; fixed download subfolder |
| Resource protection | Bounded caches, request timeouts, rate limits and concurrent job limits |
| Content Security Policy | Bundled scripts only on extension pages, blocked objects and restricted network destinations |
| External code | No remotely loaded executable code or external runtime dependencies |

### Resource limits

| Resource | Configured limit |
| --- | ---: |
| Photo size | 32 MiB |
| Video size | 120 MiB |
| Reserved/logical offscreen byte budget | 160 MiB |
| Concurrent offscreen jobs | 2 |
| Active jobs per tab | 1 |
| MediaSource cache per page | 64 MiB |
| Post metadata cache per page | 24 carousels / 4 MiB logical serialized data |
| Post batch limit | 20 slides; one photo at a time |
| Direct fetch timeout | 25 seconds |
| Maximum recording duration | 180 seconds |

These are application-level limits, not hard caps on total browser RAM consumption. Copies, decoded media, network buffers, and additional tabs can increase actual memory use.

**Security boundaries:** MAIN-world events and page DOM data are untrusted. A nonce correlates requests and responses but does not authenticate a hostile script in the same page. Header checks are not a full malware scan, media decoder validation, or protection against every malformed file. The extension has not undergone an independent security audit or penetration test.

See [SECURITY.md](SECURITY.md) for the threat model, remaining risks, and responsible vulnerability reporting instructions.

## Privacy

Instagram Story Saver processes the selected story or post media, username, identifier, and relevant already received Instagram metadata and media buffers. Bounded in-memory carousel metadata may be observed while viewing a profile or post so it is available when a publication is opened. No profile-wide downloading or persistent metadata storage is performed.

The extension does not intentionally collect passwords, read cookies or account tokens, collect analytics, store browsing history, or send media to third-party processing services. Direct media retrieval contacts the original Meta CDN hosts. Signed media URLs are not intentionally persisted by the extension. Chrome may independently retain download history, logs, or other browser-managed data.

Downloaded media remains on the user's device until removed. Use the extension only to save content you are authorized to retain, and respect the privacy and rights of other users.

Read [PRIVACY.md](PRIVACY.md) for the full privacy statement.

## Browser permissions

The extension uses two Chrome API permissions and scoped website access:

| Permission / access | Purpose |
| --- | --- |
| `downloads` | Save validated local media through the Chrome Downloads API |
| `offscreen` | Fetch, validate, and assemble media Blobs outside the service worker |
| `https://*.cdninstagram.com/*` | Retrieve and validate media from Instagram CDN hosts |
| `https://*.fbcdn.net/*` | Retrieve and validate media from Meta CDN hosts |
| Content scripts on `https://www.instagram.com/*` | Detect stories and open posts and initialize early media hooks, including during single-page navigation |

The Instagram content-script match covers the entire Instagram website so the early hooks are available before entering the story viewer. This is broader than a story-only route, but download actions are restricted to supported Stories and post permalink routes.

The two CDN host permissions were introduced in v1.4.0 to validate files before saving them. The extension does not request `cookies`, `tabs`, `webRequest`, `debugger`, `<all_urls>`, camera, or microphone permissions. These permission choices reduce exposure but do not make a browser extension inherently risk-free.

## Project structure

```text
Instagram-Story-Saver/
├── manifest.json          # Manifest V3 configuration and permissions
├── background.js          # Service worker and download orchestration
├── content.js             # Story viewer UI and user interaction
├── security.js            # URL, payload, format and filename validation
├── story-core.js          # Story route, media and profile resolution
├── post-core.js           # Post routes, carousel validation and ordered plans
├── post-cache.js          # Bounded MAIN-world carousel metadata cache
├── post-content.js        # Isolated post UI and sequential photo downloads
├── media-cache.js         # Bounded MAIN-world metadata cache
├── mse-cache.js           # Bounded MAIN-world MediaSource segment cache
├── recorder.js            # Local video processing and recording
├── offscreen.html         # Offscreen document entry point
├── offscreen.js           # Checked CDN fetches and Blob assembly
├── _locales/
│   ├── en/messages.json   # English (default)
│   └── ru/messages.json   # Russian
├── tests/
│   ├── core.test.cjs      # Functional regression tests
│   ├── security.test.cjs  # Security-focused tests
│   ├── i18n.test.cjs      # Localization tests
│   └── posts.test.cjs     # Post and carousel tests
├── README.md
├── CHANGELOG.md
├── SECURITY.md
├── PRIVACY.md
├── TESTING.md
└── .gitignore
```

### Technology stack

| Technology | Purpose |
| --- | --- |
| JavaScript | Extension logic without a framework |
| Chrome Manifest V3 | Extension architecture and permission model |
| Chrome Runtime API | Communication between extension contexts |
| Chrome Downloads API | Local file saving |
| Chrome Offscreen API | Blob creation and media processing |
| Fetch, Blob and MediaSource APIs | Media retrieval and buffering |
| MediaRecorder API | Local video-stream recording |
| Node.js built-in test runner | Dependency-free automated testing |

## Development and testing

No package manager, transpiler, or build pipeline is required. Edit the source files, reload the unpacked extension, and hard-refresh Instagram to apply changes.

Run the automated test suite from the repository root with Node.js 22 or later:

```bash
node --test tests/*.test.cjs
```

Run each suite independently:

```bash
node --test tests/core.test.cjs
node --test tests/security.test.cjs
node --test tests/i18n.test.cjs
node --test tests/posts.test.cjs
```

### Current verification status

| Verification | Result |
| --- | --- |
| Functional regression tests | 16 passed |
| Security-focused tests | 12 passed |
| Localization tests | 5 passed |
| Post and carousel tests | 9 passed |
| Total automated tests | **42 passed, 0 failed** |
| Live Chrome / Instagram integration | Not verified for v1.6.0 |
| Independent security audit | Not performed |

The browser integration test for v1.4.0 was blocked by managed browser policies in the development environment. Version 1.6.0 has not been tested end-to-end in Chrome; post UI, offscreen behavior and locale selection are covered by mocked fixtures and API tests. The automated tests do not establish that every Instagram video can be downloaded or that all runtime message paths work in a live browser.

Before marking the release stable, follow [TESTING.md](TESTING.md) to verify normal stories, Highlights, all available video fallback paths, audio, filenames, download locations, navigation, security controls, and resource cleanup in a supported Chrome installation.

## Troubleshooting

| Problem | Suggested action |
| --- | --- |
| Download button is missing | Check that the extension is enabled and hard-refresh Instagram. Open a supported story, highlight or photo post permalink. |
| All photos button is missing or fails | Open the actual publication, not the profile grid; reopen it to load carousel metadata, or download photos individually. |
| A photo cannot be saved | Wait for the full media to load. Reopen the story; the CDN response may have been rejected by validation. |
| A video has no direct URL | Allow the local video fallback to complete without switching stories. |
| The story changes during recording | Reopen the original story and try again. Instagram may automatically advance or replace its player. |
| Profile name cannot be detected | Open the highlight from the corresponding profile rather than a standalone highlight link. |
| Video has no audio | The playback source may not expose an accessible audio track. Try again with the original story loaded. |
| Download is not in the expected folder | Check Chrome's download location and `chrome://downloads/`. |
| Extension reports a security validation error | The URL, response format, size, or file signature may be unsupported. Do not disable validation to force a download. |

For reproducible bugs, inspect the extension card and its service-worker console at `chrome://extensions/`. Remove usernames, signed CDN URLs, session identifiers, and private media from logs or screenshots before sharing them.

## Known limitations

- Instagram is a dynamic website. Changes to its interface, network responses, playback implementation, or media URLs can affect story detection and download reliability.
- Stricter security validation may reject legitimate files, URL variants, redirects, partial responses, or unsupported media formats.
- The MediaSource mirror requires sufficient compatible buffered segments. The original-player fallback can fail if Instagram replaces the media element during recording.
- Local video recording may re-encode the source and may not preserve the original bitrate, codec, frame timing, or audio. The original-player fallback may stop up to 120 ms before the end.
- Batch downloading is limited to photos in one open carousel (up to 20 slides); complete metadata must be available. Post videos, Reels, entire-profile downloads, background harvesting, private-content access bypass, and DRM circumvention are not supported.
- Only Chrome 116+ is currently targeted; other Chromium browsers and operating systems have not been independently verified.
- The extension is a release candidate. Full live-browser verification is still required.

## Contributing

Bug reports and technical feedback are welcome. For a useful report, include the extension and Chrome versions, the media context (Story, Highlight, single post or carousel), whether the media is an image or video, expected behavior, actual behavior, and relevant sanitized error messages.

For security-sensitive findings, follow [SECURITY.md](SECURITY.md) and report privately to the repository owner. Do not include passwords, cookies, signed CDN URLs, or other users' private media in public issues.

For proposed changes, prioritize minimal permissions, local processing, dependency-free code, bounded resources, and regression tests. Run the existing test suite before submitting changes. Reuse and redistribution remain subject to the repository's licensing terms.

See [CHANGELOG.md](CHANGELOG.md) for the release history.

## License and disclaimer

No license has been selected for this release. The availability of source code does not, by itself, grant permission to reuse, modify, or redistribute it. Refer to the repository owner's licensing terms when available.

Instagram Story Saver is an independent project. It is not affiliated with, endorsed by, sponsored by, or operated by Instagram or Meta Platforms, Inc. Instagram and Chrome are trademarks of their respective owners.

The extension is intended for saving media that the user is authorized to access and retain. Users are responsible for respecting copyright, privacy, applicable law, and Instagram's terms of use. Viewing a story does not automatically grant the right to redistribute it.

---

Developed under **[NkeX](https://github.com/NkeX)**.
