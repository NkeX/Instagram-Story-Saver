# Instagram Story Saver

**Version 1.4.0 — Security Hardening (release candidate)**

A local Chrome Manifest V3 extension for saving the photo or video in the currently open Instagram Story or Highlight. No account login inside the extension, external services, analytics, dependencies, or background harvesting. Only save media you have permission to keep; respect privacy, copyright and Instagram's terms.

## Install / update

1. Extract the archive. Open `chrome://extensions/`.
2. Enable Developer mode, select **Load unpacked**, then select the folder containing `manifest.json`.
3. For an update, replace the previous folder's contents, reload the extension and review the new CDN host permissions. Do not enable multiple versions at once.
4. Reload Instagram (`Ctrl+Shift+R`), open a Story or Highlight and click the download icon on the story.

Chrome 116+ is required. There is no build step or npm install. Photos and videos are saved in `Instagram Stories/` inside Chrome's configured download directory, using `username_YYYY-MM-DD_HH-mm-ss_ID.ext` (UTC); duplicate names are uniquified by Chrome. If the story ID is unavailable a numeric hash is used. Highlights' collection ID is not treated as an individual story ID.

## Features and limits

- Regular Stories and Highlights; photos and videos.
- Direct JPEG, PNG, WebP, AVIF, GIF, MP4, WebM and MOV when the URL, MIME and signature pass checks. Full files only; redirects, range responses and unsupported formats are refused. Direct video rejection may trigger a local video fallback.
- A complete original Blob can be saved without re-encoding. For MediaSource, the extension can mirror already buffered complete segments (64 MiB cache per page, at most one mirror) or record the visible video using `captureStream` / `MediaRecorder`. It does not record the screen, microphone or other tabs. Local recording may re-encode, may omit unavailable audio, and the original-player fallback may stop up to 120 ms before the end. Stay on the story until saving completes. Duration limit: 180 s; file limit: 120 MiB (32 MiB for photos).
- A stricter release may reject some legitimate CDN links, media formats or previously prefetched metadata. No insecure direct-download fallback is used. Instagram changes may break detection or playback; live testing is required.

## Permissions

| Permission | Purpose |
| --- | --- |
| `downloads` | Save verified local media with Chrome Downloads. |
| `offscreen` | Fetch, validate and assemble local media blobs. |
| `https://*.cdninstagram.com/*`, `https://*.fbcdn.net/*` | Fetch media from Meta CDNs without cookies, referrer or redirects; new in 1.4.0. |
| Content scripts on `https://www.instagram.com/*` | Detect the active story and observe the media metadata / buffers already received by the page. |

No `cookies`, `tabs`, `webRequest`, `debugger`, `<all_urls>` or externally connectable pages. The broad Instagram match is required for SPA navigation and early media hooks. No new API permissions compared to 1.3.0; two CDN host permissions are new. See [SECURITY.md](SECURITY.md) and [PRIVACY.md](PRIVACY.md).

## Development

```text
manifest.json       Extension configuration
security.js        URL, MIME/signature, filenames and size validation
story-core.js      Route and media selection
media-cache.js     Bounded passive metadata cache (MAIN world)
mse-cache.js       Bounded passive segment cache (MAIN world)
content.js         Isolated UI and trusted-click handling
recorder.js        Local video recording
background.js      Validated message handling and Chrome Downloads
offscreen.html/js  Local blob assembly and checked CDN fetches
tests/             Functional and security tests
```

Run with Node.js 22+ (no dependencies):

```sh
node --test tests/*.test.cjs
```

Release candidate status: 28 automated tests passed (16 regression and 12 security tests); JavaScript syntax checked. End-to-end Chrome test **not run successfully**: the environment's managed policies block loading extensions and navigation. The actual Instagram CDN responses, Chrome messaging and download integration have not been verified in this version. Follow [TESTING.md](TESTING.md) before calling this release stable.

## License

No redistribution license is selected in this package. The repository owner should select a license before offering the code for reuse. This is an independent project, not affiliated with Meta or Instagram.
