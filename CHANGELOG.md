# Changelog

## 1.6.5 — SPA Sender Validation Hotfix (release candidate)

- Capture the media route in the isolated content script at the trusted click, separately from the browser's potentially stale sender URL after same-document navigation.
- Require the browser-provided Instagram origin when using a different route; retain extension, top-frame, tab, document, profile, CDN and media checks. No new permissions.
- Add sanitized `senderReason` diagnostic categories for rejected messages; no raw identifiers, URLs or media contents are logged.
- Extend the mocked full transfer test to a stale profile URL, PNG and multi-chunk WebM data, and add three route/security regression tests. All 61 tests pass; live Instagram integration remains unverified.

## 1.6.4 — Download Message and Live Capture Hotfix (release candidate)

- Accept Chromium’s native 32-hex document identifier in addition to the previously accepted UUID syntax, retaining sender, origin, frame and session checks.
- Use an independent Canvas track for the live player, with available native audio, and prefer WebM for this fallback. Do not attach Web Audio to the page-owned player or bypass protected-media restrictions.
- Report sanitized validation errors and recording transfer stages instead of hiding them behind a generic save error.
- Add four regression tests including a mocked recorder → worker → offscreen → downloads PNG transfer. All 58 automated tests pass; live Chrome/Instagram verification remains pending. No new permissions.

## 1.6.3 — Stable Mirror Recording Hotfix (release candidate)

- Record reconstructed MediaSource playback with independent Canvas and Web Audio tracks to avoid premature decoder-track termination. Check for a cached mirror before attempting to fetch its non-file Blob URL.
- Shift-click can save the decoded current frame as PNG if no matching photo/poster is available, with explicit status and the existing validated local transfer path (32 MiB image limit).
- Include sanitized recorder position, duration, byte count and track states in local diagnostics. No new permissions.
- 54 automated tests pass. Local Chromium MediaSource fixture produced playable MP4 with non-silent audio and PNG. Live Instagram acceptance remains pending.

## 1.6.2 — Story Metadata and Recording Hotfix (release candidate)

- Retain bounded, short-lived prefetched story metadata across navigation and recognize explicit photo types even when a music playback URL is present.
- Use a fixed recording track set to avoid recorder termination when the source track collection changes.
- Add explicit Shift-click still-image download and sanitized local failure diagnostics. No new permissions or relaxed validation.
- Add three regression tests (51 total). Live Instagram acceptance remains pending.

## 1.6.1 — Story Recording Hotfix (release candidate)

- Reconcile native recorder stop with the pinned player and playback coverage, even when the final timeupdate is missing. Reject incomplete or replaced streams.
- Save the original photo without music when story metadata explicitly identifies a still image and matches its ID or an unambiguous observed source. Do not silently substitute generic video posters.
- Preserve download validation, permissions, localization and post downloads. Add six regression tests (48 total). Live Instagram acceptance remains pending.

## 1.6.0 — Post Photo Downloads (release candidate)

- Add single-photo downloads and ordered photo-only carousel batches from open publication permalinks.
- Save each image separately under `Instagram Posts` with username, post shortcode and slide index.
- Add bounded carousel metadata observation and validate the currently visible slide; stop on missing metadata, navigation or failed download.
- Preserve Stories, Highlights, video fallback, English/Russian localization and all existing permissions and validation.
- Add nine post tests (42 total). Live Chrome/Instagram acceptance remains pending.

## 1.5.0 — Localization (release candidate)

- Add automatic Chrome UI locale selection with English and Russian message catalogs and English fallback.
- Localize extension description, button tooltip, accessible name, status, progress and errors.
- Keep internal error codes independent of the UI language and avoid displaying raw browser errors.
- Retain v1.4.0 permissions, download behavior and security controls.
- Include expanded English README and five localization tests (33 total automated tests).
- Live Chrome/Instagram acceptance remains pending.

## 1.4.0 — Security Hardening (release candidate)

- Require trusted user clicks and validate MAIN-world response schemas.
- Restrict direct requests to Meta CDN media URLs; reject redirects, partial responses and credentialed requests.
- Validate actual file MIME and header signatures before Chrome Downloads, for direct files and recorded blobs.
- Add strict sender, action, profile, document/session and payload checks.
- Bound offscreen jobs, logical total byte budget, rate and lifetime; reduce segment and metadata cache limits and clear caches when leaving Stories.
- Add explicit extension CSP and narrow CDN host permissions.
- Retain Stories, Highlights, original Blob and local recording/mirroring support; stricter validation may affect compatibility.
- Add 12 security tests and security, privacy and manual verification documentation.
- Browser/Instagram integration not verified; treat as release candidate.

## 1.3.0

Improved video recording, independent MediaSource mirror, and automatic story-switch handling.

## 1.2.0

Original Blob and MediaRecorder fallback.

## 1.1.0

Highlights support and improved media/profile detection.

## 1.0.0

Initial Chrome Story Saver.
