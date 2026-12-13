# Release verification

Automated: `node --test tests/*.test.cjs` (Node.js 22+). Check every bundled JavaScript file with `node --check <file>`.

Manual Chrome acceptance (not yet run for 1.6.5):

- Open a single photo from a profile and verify the single button and `Instagram Posts` filename.
- Open a carousel of several photos; verify both buttons, individual selection after navigating to another slide, all photos saved individually in slide order, and correct owner/shortcode/index. Repeat on a mixed photo/video carousel; verify videos and their posters are skipped.
- Test missing/incomplete metadata, failed downloads, route changes during a batch, and repeated clicks. Confirm partial results are reported and that no extra downloads run.
- Test Chrome in English and Russian; restart after changing display language if needed. Confirm localized extension description, tooltip, accessibility label, status, progress and errors. Check English fallback with an unsupported locale.
- Load unpacked; confirm no manifest/service-worker errors, and only the documented host/API permissions.
- Open a normal photo story, save it and confirm the filename, image contents and subfolder. Repeat on a Highlight photo.
- Test direct MP4, original Blob, complete MSE and original-player fallback video in regular stories and Highlights. Check duration, playback, audio and identity; repeat the same download.
- Navigate between stories and leave Stories during saving. Confirm no wrong media is silently saved, no unexpected download on a synthetic click, and no new extension errors.
- Use DevTools to verify CDN requests omit cookies and referrers and reject redirects and partial responses. Confirm Chrome Downloads receives a local Blob URL. Test bad MIME/HTML and oversized response via a controlled fixture (do not use other users' private data).
- Test two tabs, simultaneous jobs, tab closure and cache release. Observe memory in Chrome Task Manager; limits are logical, not hard process RAM caps.
- Test a still photo story with music; when matched metadata explicitly identifies it as a photo, verify the original image is saved without music and the status explains this. Test video with a static-looking frame to ensure it is not misclassified.
- Test prefetched stories, Shift-click still-image and decoded PNG frame downloads, and the local `[ISS diagnostic]` console output. Confirm no URLs, usernames or media data in that line.
- Verify audio on videos with music; confirm no audio recording permission is requested.

Version 1.6.3 passed a standalone local Chromium test of the recorder on a synthetic 320×480, 2.07-second MediaSource MP4 with a test tone: the output was a playable MP4 (2.03 seconds) with non-silent audio and a valid PNG frame. This was not an end-to-end extension or Instagram test. In the previous release, the test environment had `ExtensionInstallBlocklist: ["*"]` and `URLBlocklist: ["*"]`. The worker could not be started. Do not disable managed security policies to test; use a separate normal browser/profile on a machine you control.

Version 1.6.4 adds four automated regression tests, including a mocked full PNG transfer with the native Chromium 32-hex document identifier, rejection of invalid sender identifiers, live Canvas track selection and sanitized transfer-stage diagnostics. This is not a real extension installation or live Instagram test.

Version 1.6.5 extends the mocked transfer fixture with a stale profile sender URL and a current story path, PNG and multi-chunk WebM signature data; it adds three route/security tests. On a normal Chrome installation, open a profile then a story without reloading, save a PNG and a video, and repeat after opening a story directly. If sender validation fails, inspect the sanitized `senderReason` field in `[ISS diagnostic]`. No live Instagram or installed-extension browser test has been completed here.
