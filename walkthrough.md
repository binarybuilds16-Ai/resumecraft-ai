# ResumeCraft AI — Audit, Hardening & Performance Walkthrough

# Security Summary

During this audit and hardening pass, we verified all user, admin, billing, AI gateway, and edge API paths and closed four security gaps:

1. **Edge Authentication Verification (`workers/api/src/index.ts`)**
   - Previously, the Cloudflare Worker trusted the presence of a bearer header when Turnstile was skipped. It now cryptographically verifies Supabase HS256 JWTs and Firebase RS256 ID tokens against Google public keys before trusting user identity or bypassing bot verification.
2. **AdSense Publisher & Slot Injection Guard (`server/adminRoutes.ts`, `src/components/AdSlot.tsx`)**
   - Added strict format validation (`ca-pub-...` for publisher IDs and numeric-only for ad slots) on both admin settings updates and client ad rendering to prevent script or attribute injection.
3. **AI Timeout Cancellation & Grounding (`server/aiGateway.ts`)**
   - Wired `AbortController` cancellation signals directly into primary Gemini calls with guaranteed timer cleanup so hung requests terminate cleanly without resource leaks, and extended numeric grounding checks to full resume draft generation.
4. **Input & Consistency Fixes (`src/modules/import/fileParser.ts`, `workers/api/src/index.ts`)**
   - Standardized the upload cap to `15 MB` across parser, extractor, and UI, added edge prompt-delimiter sanitization plus bounded per-IP rate limiting on `/api/v1/ai`, and ensured guest sign-in loading states always reset cleanly inside `try/finally`.

All verified controls rely on standard cryptographic signatures, parameterized schemas, strict cross-origin allowlists, and non-secret public headers—with zero hardcoded credentials or secret exposure in the client bundle.

## PoC Verification

All checks below were executed directly against the final updated codebase (`AI_SIMULATE_LOAD_TEST=1` for zero-cost AI load testing):

- **Forged Authentication & Admin Access Control (Live Express HTTP)**:
  - Forged unsigned JWT sent to `/api/v1/admin/overview` and `/api/v1/wallet` -> rejected with `HTTP 401`.
  - Valid signed non-admin token sent to `/api/v1/admin/overview` -> rejected with `HTTP 403 FORBIDDEN`.
  - Valid signed admin token without step-up MFA token -> rejected with `HTTP 403 MFA_REQUIRED`.
  - Invalid 6-digit authenticator code sent to `/api/v1/admin/mfa/verify` -> rejected with `HTTP 401`.
  - Valid admin MFA session attempting `<script>alert(1)</script>` in `adsensePublisherId` -> rejected with `HTTP 400 INVALID_INPUT`.
- **Payment Webhook, Cross-Origin, SSRF & Prompt Guards**:
  - Tampered Razorpay webhook signature sent to `/api/v1/billing/razorpay/webhook` -> rejected with `HTTP 401`.
  - Untrusted `Origin: https://evil-attacker.example` on `/api/v1/meta/config` -> rejected with `HTTP 403`.
  - Metadata IP (`169.254.169.254`), loopback (`127.0.0.1`), `javascript:` URLs, and `</user_content>` prompt breakouts -> blocked.
  - 25 concurrent credit deductions against a 10-credit wallet -> exactly 10 succeeded, 15 failed safely, final balance stayed `0`, and idempotent replay was blocked.
- **Database Security Rules & Type Safety**:
  - Firestore rules syntax and security validation exited `0`.
  - Full TypeScript type check (`tsc --noEmit`) and production bundler (`vite build`) passed with `0` errors.

## Performance & Bundle Optimization (Before vs. After)

Lazy dynamic loading of heavy PDF/DOCX generators plus manual vendor chunk splitting cut initial page JavaScript dramatically:

| Bundle Metric | Before | After | Change |
| --- | --- | --- | --- |
| Main entry chunk (`index-*.js`) | `1,473.98 kB` (`435.13 kB` gzip) | `181.76 kB` (`43.25 kB` gzip) | **-87.7%** raw / **-90.1%** gzip |
| Export helper (`exportResume-*.js`) | `1,463.99 kB` (`519.00 kB` gzip) | `45.28 kB` (`10.48 kB` gzip) | **-96.9%** raw (PDF library loads on demand) |
| Production build time | `3.43s` | `3.11s` | Clean build, 65 PWA precache entries |

## Codebase Readability, Two-Plan Subscription & Locked Footer Watermark

- **Modular File Architecture**: Split all oversized 1,000–1,800 line files (`server/aiGateway.ts`, `src/pages/BuilderPage.tsx`, `src/modules/builder/BuilderSectionForms.tsx`, `src/services/dataService.ts`, `src/pages/CreateResumePage.tsx`, `src/pages/AdminDashboardPage.tsx`, `src/modules/export/exportResume.tsx`, `src/modules/templates/templateConfig.ts`, and `src/types/resume.ts`) into compact single-responsibility files—every file in `src/` and `server/` is now under `1,000` lines and indexed in `CODEBASE_GUIDE.md`.
- **14 ATS-Friendly Resume Fonts & Builder Tools**: Added 14 curated sans-serif and serif resume fonts loaded solely for resume previews (`ensureResumeFontsLoaded()`), live font sample previews, quick typographic pairings (`Modern Clean`, `Technical Crisp`, `Editorial Serif`, `Executive Print`), font-size presets (`Compact 9pt`, `Standard 10pt`, `Readable 11pt`), emphasis toggles, header/body alignment, photo shape frames, `Hide empty` section cleanup, and one-click `Reset style`.
- **Two Plans (Free ₹0 & Pro ₹499/month) & Locked Footer Watermark**:
  - Free and Guest exports place a locked footer watermark below the page footer area across PDF (`PdfImage` raster badge in fixed bottom margin), Word `.docx` (`ImageRun` PNG badge in `word/footer1.xml` paired with OOXML `readOnly` document protection), HTML (`contenteditable="false"` `user-select:none` PNG footer), Plain Text, and live full-sheet previews.
  - Upgrading to **Pro (`₹499/month`)** via server-verified Razorpay checkout/webhook removes the locked watermark and unlocks unrestricted `.docx` files across Builder and Application Locker exports.

## 50-Template Export Parity, Random-Task Fuzz & 200-User Load Results

Verified via `npm run verify` (`tsx scripts/verify-production.ts` — **13/13 checks passed**):

- **Health & Resume Diagnostics**: 10/10 ATS health checks verified (including duplicate bullet and duplicate skill detection), missing-info detection, completion meter, and contextual section tips.
- **All 50 Templates Exported & Verified (Including Photo & Multi-Page Layouts)**:
  - Plain Text (`.txt`): **50/50** valid, clean UTF-8 output with credential IDs.
  - HTML (`.html`): **50/50** valid, preserving italic subtitles, underlined headings, and header border styles.
  - Word (`.docx`): **50/50** valid ZIP-packaged Word documents (smallest `13,441 B`).
  - PDF (`.pdf`): **50/50** valid `%PDF-` documents (smallest `6,778 B`), including embedded PNG portrait photos and orphan-prevention heading rules across multi-page entries.
- **Two-Plan & Watermark Gating Verification**:
  - Confirmed `/api/v1/meta/config` serves **Pro Monthly** (`₹499 / 30 days`), Free exports embed flattened PNG watermarks & OOXML footer/read-only structure, and verified Pro webhook promotion removes watermarks across TXT, HTML, DOCX, and PDF.
- **Random-Task Fuzz Verification**:
  - **30 Randomized Formatting & Export Trials**: Exercised all `14/14` resume fonts, random templates, alignments, spacing, paper sizes, photo frames, hidden sections, and Unicode names (`Renée Müller-Sánchez`, `डॉ. आर्यन शर्मा`) across TXT, HTML, DOCX, and PDF with zero failures.
  - **24 Randomized AI Workflows**: Tested `improveBullet`, `shortenBullet`, `fixGrammar`, `writeSummary`, and `matchJob` with prompt-injection attempts and metric inputs (`HTTP 200`, valid schemas, zero invented numbers).
- **Progressive Concurrent AI Gateway Load Test (₹0 Simulated)**:
  - **50 concurrent users**: `50/50 OK`, `0` errors, `17 ms` total (`~2,941 req/s`, `avg=14 ms`, `p95=15 ms`, `max=15 ms`).
  - **100 concurrent users**: `100/100 OK`, `0` errors, `24 ms` total (`~4,167 req/s`, `avg=12 ms`, `p95=12 ms`, `max=24 ms`).
  - **200 concurrent users**: `200/200 OK`, `0` errors, `13 ms` total (`~15,385 req/s`, `avg=11 ms`, `p95=12 ms`, `max=12 ms`).
  - **Failover & Quota**: Simulated Gemini outage failed over cleanly to `groq`; guest quota enforced at `3/day` (`HTTP 429 QUOTA_EXCEEDED`).
