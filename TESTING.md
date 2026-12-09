# Release verification

Automated: `node --test tests/*.test.cjs` (Node.js 22+). Check every bundled JavaScript file with `node --check <file>`.

Manual Chrome acceptance (not yet run for 1.6.0):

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
- Verify audio on videos with music; confirm no audio recording permission is requested.

Version 1.6.0 has not been accepted in a real browser. In the previous release, the test environment had `ExtensionInstallBlocklist: ["*"]` and `URLBlocklist: ["*"]`. The worker could not be started. Do not disable managed security policies to test; use a separate normal browser/profile on a machine you control.
