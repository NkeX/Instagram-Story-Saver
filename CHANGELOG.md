# Changelog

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
