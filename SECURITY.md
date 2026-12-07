# Security policy

## Scope and threat model

Version 1.4.0 treats page DOM and MAIN-world custom events as untrusted. A nonce correlates a synchronous response with its request; it is **not authentication** and cannot protect against a hostile script running in the same page. An isolated content script requires a trusted browser click and validates returned fields. A hostile page can still influence which media/profile is displayed, interfere with playback or attempt clickjacking. A compromised browser, extension or operating system is outside the threat model.

## Controls

- No external message listener, remotely loaded code, eval, telemetry, credentials API or automatic download on page events.
- The service worker checks extension identity, top-level Instagram Stories URL, tab and document identifiers, action names, types, profile where known, UUIDs, sizes and base64 syntax. Recording keys include tab and document ID. Offscreen messages reject content-script and foreign extension senders.
- The only network requests made by the extension itself for direct downloads are HTTPS GETs to the allowlisted Meta CDN suffixes with allowed media filename extensions. No cookies, referrer, HTTP redirects, partial responses or non-CDN URLs. CDN signed query strings are necessary for access and not persisted by the extension. The page's own network traffic is not changed intentionally.
- All downloads are made from extension-created local Blob URLs, with normalized filenames in a fixed folder. MIME and header signature are checked against supported media formats, and extensions are derived from detected content. This is **not** a full container parser, malware scanner, decoder validation or polyglot detector. Malformed files exploiting browser or media-player bugs remain possible. Chrome's usual download protections are not bypassed.
- Limits: 32 MiB per photo, 120 MiB per video, 160 MiB reserved/logical bytes across up to two offscreen jobs; one job per tab; at least one second between new jobs in the same tab; a maximum of 128 recent tab entries, five-minute job expiration, 25-second direct-fetch timeout. MediaSource cache is limited to 64 MiB per page, at most 12 URLs and one mirror, plus recording limits. Metadata caches are bounded and cleared on leaving Stories. Actual browser RAM may exceed these logical limits due to copies, decoded frames, network buffering, and multiple tabs. The recording phase before transfer is per-tab, not globally bounded by offscreen limits.
- CSP limits extension-page scripts to bundled files, blocks objects and restricts fetch destinations to Meta CDNs. MAIN-world code executes under the page's environment and can be altered by the page; it has no extension API privileges.
- No disk cache is deliberately used by extension fetches. Browser-level network logs or download history may still record activity. No secrets or user media included in the repository.

## Known limitations and reporting

Security hardening is not a guarantee of absolute security or an independent penetration test. Live Chrome/Instagram integration must be tested before a stable release. If a security issue is found, contact the repository owner privately (for example via GitHub private vulnerability reporting if enabled). Include version, reproduction steps and impact; do not include credentials, cookies, signed URLs or other users' private media. Do not publish sensitive proof-of-concept data in a public issue.
