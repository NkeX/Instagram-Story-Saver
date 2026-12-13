# Instagram Story Saver

![Version](https://img.shields.io/badge/version-1.6.0-blue)
![Chrome](https://img.shields.io/badge/Chrome-116%2B-4285F4?logo=googlechrome&logoColor=white)
![Manifest](https://img.shields.io/badge/Manifest-V3-24292f)
![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-F7DF1E?logo=javascript&logoColor=black)

A lightweight Chrome extension for saving Instagram Stories, Highlights, and post photos directly from the Instagram interface. No backend, analytics, or external runtime dependencies.

## Features

- Download photos and videos from Stories and Highlights.
- Save a single post photo or all photos in an open carousel as separate files.
- Preserve original media when available, with local video recording as a fallback.
- Automatically organize downloads and include usernames in filenames.
- English and Russian UI, selected automatically from Chrome's language.
- Local media processing with URL and file validation.

## Installation

These instructions are for users who already have [permission](LICENSE) to install and run the extension.

Requires Google Chrome 116 or later.

1. [Download the ZIP](https://github.com/NkeX/Instagram-Story-Saver/archive/refs/heads/master.zip) and extract it.
2. Open `chrome://extensions/` and enable **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`.
4. Reload Instagram.

To update, replace the extension files, reload the extension in Chrome, and refresh Instagram.

## Usage

Open a Story, Highlight, or photo post on Instagram and click the download icon. For carousels, choose the current photo or all photos. Keep the viewer open until the download finishes.

Files are saved inside Chrome's configured download directory:

- `Instagram Stories/` — Stories and Highlights.
- `Instagram Posts/` — Post and carousel photos.

Post videos and Reels are not supported. Video fallback may re-encode media; carousel batches require complete metadata. Instagram updates may affect compatibility.

## Privacy & Security

The extension uses scoped Instagram and Meta CDN access and does not request cookie, camera, or microphone permissions. Media processing takes place on your device, without third-party processing services. No independent security audit has been performed.

## Development

Built with vanilla JavaScript and Chrome Manifest V3. No build step or npm installation is required.

Run automated tests with Node.js 22+:

```bash
node --test tests/*.test.cjs
```

**Release status:** 42 automated tests reported passing; live Chrome/Instagram verification is pending.

[Changelog](CHANGELOG.md) · [Privacy](PRIVACY.md) · [Security](SECURITY.md) · [Testing](TESTING.md) · [Report a bug](https://github.com/NkeX/Instagram-Story-Saver/issues)

## Disclaimer

An independent project, not affiliated with Instagram or Meta. Only save media you are authorized to retain.

## License

Copyright © 2026 NkeX. All rights reserved.

You may view and study this source code. Installing or running the extension, reusing the code, modifying it or distributing it requires prior written permission from NkeX, subject to the exceptions in the [proprietary license](LICENSE). Earlier MIT grants remain unaffected.

---

Developed by [NkeX](https://github.com/NkeX).
