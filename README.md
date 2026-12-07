<div align="center">

# Instagram Story Saver

**Save Instagram Stories and Highlights directly from Chrome.**

A lightweight, privacy-conscious browser extension for downloading individual photos and videos — no backend, no analytics, no runtime dependencies.

![Version](https://img.shields.io/badge/version-1.4.0-24292f?style=flat-square)
![Status](https://img.shields.io/badge/status-release%20candidate-orange?style=flat-square)
![Chrome](https://img.shields.io/badge/Chrome-116%2B-4285F4?style=flat-square&logo=googlechrome&logoColor=white)
![Manifest](https://img.shields.io/badge/Manifest-V3-24292f?style=flat-square)
![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-F7DF1E?style=flat-square&logo=javascript&logoColor=black)

[Download source](https://github.com/NkeX/Instagram-Story-Saver/archive/refs/heads/master.zip) · [Installation](#installation) · [Changelog](CHANGELOG.md) · [Report an issue](https://github.com/NkeX/Instagram-Story-Saver/issues)

</div>

> **v1.4.0 — Security Hardening (Release Candidate).** The project reports 28 passing automated tests. Live Chrome/Instagram integration testing is still pending; this version is not yet a verified stable release.

## Features

- Save individual Stories and Highlights using an integrated download control.
- Download images and videos, retaining original media data when available and accepted.
- Fall back to local video capture when a complete video file cannot be retrieved.
- Name downloads automatically using the profile, timestamp and story identifier.
- Process media on your device without an external processing service.

## Installation

**Requirements:** Google Chrome 116 or newer and access to the selected Instagram story.

1. [Download the repository ZIP](https://github.com/NkeX/Instagram-Story-Saver/archive/refs/heads/master.zip) and extract it.
2. Open `chrome://extensions/` in Chrome.
3. Enable **Developer mode**.
4. Select **Load unpacked** and choose the extracted directory containing `manifest.json`.
5. Refresh Instagram (`Ctrl+Shift+R` on Windows/Linux, `Cmd+Shift+R` on macOS).

Alternatively, clone the repository:

```bash
git clone https://github.com/NkeX/Instagram-Story-Saver.git
```

Installation is currently manual; Chrome Web Store availability is not claimed. No npm installation or build is needed.

## Usage

1. Open a Story or Highlight on [Instagram](https://www.instagram.com/).
2. Click the download icon in the story viewer.
3. Keep the story open until processing finishes.
4. Find the file in Chrome's downloads.

Files are saved inside the `Instagram Stories` directory within your configured download location.

```text
Instagram Stories/
├── example_user_2026-12-07_10-15-30_123456789.jpg
└── example_user_2026-12-07_10-16-05_123456790.mp4
```

The extension currently displays its in-page messages in Russian.

## Media compatibility

| Media | Supported formats |
| --- | --- |
| Photos | JPEG, PNG, WebP, AVIF, GIF |
| Video | MP4, WebM, MOV |

Availability depends on the delivery method and validation. Video recording fallbacks can change encoding, quality or audio availability. Instagram updates may affect compatibility.

## Security & privacy

The extension uses a deliberately limited permission set and validates media before saving it. Version 1.4.0 restricts direct requests to permitted Meta CDN destinations, checks message origins and payloads, and enforces media format and resource limits.

- No analytics or intentional collection of passwords, cookies or account tokens.
- Temporary metadata and media buffers are kept in bounded memory caches.
- Direct requests omit credentials and referrers; redirects are rejected.
- No remotely loaded executable code.

### Permissions

| Permission | Purpose |
| --- | --- |
| `downloads` | Save media through Chrome. |
| `offscreen` | Fetch and assemble local media Blobs. |
| `*.cdninstagram.com`, `*.fbcdn.net` | Retrieve media from permitted CDN hosts. |
| `www.instagram.com` | Observe page media and provide the story-viewer control. |

See the [privacy statement](PRIVACY.md) and [security policy](SECURITY.md) for scope, limits and remaining risks. The extension has not been independently security-audited.

## Development

Built with JavaScript and Chrome Manifest V3, using a service worker, content scripts and an offscreen document.

Run the automated suites with Node.js 22+:

```bash
node --test tests/*.test.cjs
```

| Verification | Reported status |
| --- | --- |
| Functional tests | 16 passed |
| Security tests | 12 passed |
| Live browser integration | Pending |

For the manual release checklist, see [TESTING.md](TESTING.md). For version history, see [CHANGELOG.md](CHANGELOG.md).

## Support

[Open an issue](https://github.com/NkeX/Instagram-Story-Saver/issues) with your Chrome and extension versions, the media type, reproduction steps and sanitized error messages. Report security issues privately as described in [SECURITY.md](SECURITY.md). Do not share session data, signed media URLs or private content.

## License & disclaimer

No reuse or redistribution license has been selected. Public access to this repository does not grant permission to reuse or redistribute its code.

This independent project is not affiliated with Instagram or Meta. Use it only to save content you are authorized to retain, respecting copyright, privacy and applicable terms. It does not provide bulk collection or access-control bypasses.

---

<div align="center">

Developed by **[NkeX](https://github.com/NkeX)**.

</div>
