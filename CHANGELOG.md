# Changelog

All notable changes to **ResumeCraft AI** follow [Semantic Versioning](https://semver.org/).

## Unreleased

- Added “Turn Anything Into a Resume” below the homepage headline, animated the preview selector and score ring, and added subtle card transitions with reduced-motion support.

- Introduced four responsive interface type sizes and an 8px layout grid. Updated the public site, workspace, editor controls and shared cards with translucent surfaces and ambient light.
- Refocused the landing page on building a resume and browsing templates. The sample health indicator uses the existing health checks.
- Fixed narrow-screen template previews and mobile workspace navigation. Show optimization shortcuts only when a resume exists.
- Added lightweight GPU-composited UI/UX & motion upgrade: selective header glassmorphism, subtle `.rc-hero-grid` texture, `ScrollProgressBar`, `InteractiveTiltCard` (desktop-only CSS perspective fallback for 3D), `TabVisibilityGuard` (pauses decorative CSS animations when tab is hidden), and lazy-loaded 2D SVG/Motion `ResumeFlowShowcase` (`7.84 kB` / `2.55 kB` gzip) with zero new runtime dependencies. See [docs/UI_UX_MOTION_UPGRADE.md](docs/UI_UX_MOTION_UPGRADE.md).
- Hardened 6-item launch checklist: added per-user rate limits on billing verify/restore endpoints (`server.ts`), added per-IP rate limit alongside per-account limit on Admin TOTP OTP (`server/adminRoutes.ts`), added deduplicated `80% / 95% / 100%` daily `ai_budget_alert` logs (`server/aiGateway.ts`), and aligned frontend upload limits to `10 MB` (`documentExtractor.ts`, `fileParser.ts`).
- Closed Pro template export bypasses in `BuilderPage.tsx`, `ApplicationsPage.tsx`, and `PublicPortfolioPage.tsx` (falls back to `minimal` for public Free PDFs), added Free attribution footer to cover letter DOCX exports (`CareerToolsPage.tsx`), sanitized AI-draft links via `sanitizeExternalUrl()`, and fixed contact-line leak into offline `Summary` fallback (`documentExtractor.ts`).
- Polished Builder formatting & export UX (`BuilderDesignPanel.tsx`, `BuilderExportMenu.tsx`): clarified Free read-only vs Pro editable DOCX copy, added vertical scroll cap on the Export popover for 712px screens, fixed Pro banner button wrapping, balanced font-size preset chips, and matched all style properties in the active quick-pairing highlight.
- Added shared `AGENT_SYNC.md` handoff log (linked from `AGENTS.md`) for Antigravity, ChatGPT Codex, GitHub, and Vercel.
- Fixed per-user local isolation & auth UX: namespaced `OfferNegotiationPage` storage per user/guest ID and cleared on logout (`useAuthStore.ts`), enforced `emailVerified` check on Google sign-in, and handled `resendVerificationEmail` errors with busy state in `AuthPages.tsx`.
- Fixed OCR & resume text extraction (`src/modules/create/documentExtractor.ts`): added `reconstructPdfLines()` to preserve PDF newlines, grayscale/contrast preprocessing for scanned images/PDFs, white PDF canvas fill, single Tesseract worker reuse across multi-page scanned PDFs, and hardened `parseRawTextLocallyToResume()` against year-range phone matches and generic `RESUME`/`CV` headers.
- Completed full security, privacy, compliance, performance, and production-readiness audit in `docs/security/` (32 findings tracked; verdict: **CONDITIONALLY READY** pending cloud console & legal owner inputs).
- Fixed High-severity findings: removed hardcoded admin email from Supabase signup trigger & required confirmed email in `is_admin()` (`001`, `002`, additive `004` with `amount_minor`), fixed Turnstile auth-header bypass (`server.ts`), scoped AI cache to `callerKey` with atomic pre-call quota reservation (`server/aiGateway.ts`), implemented idempotent entitlement & credit revocation on Razorpay `refund.processed` (`server/billingService.ts`), and hardened Cloudflare Worker JWT/CORS/feedback/`x-goog-api-key`/webhook parity (`workers/api/`).
- Fixed Medium/Low findings: removed `ADMIN_SESSION_SECRET` and `RAZORPAY_WEBHOOK_SECRET` fallbacks, enforced Supabase JWT `iss`/`iat`/`nbf`/secret length checks, added TOTP replay protection & `POST /api/v1/admin/mfa/logout` revocation, enforced grounding warnings across all AI actions, hardened `isSafeExternalUrl`, enforced hidden contact fields on published portfolios in `firestore.rules` + privacy-by-default `showEmail=false`, returned 404 JSON for unknown prod `/api/*` GETs, removed `contactName` from feedback schema, removed hardcoded `ADMIN_EMAILS` from `wrangler.toml`, trimmed PWA precache (`vite.config.ts`), aligned `engines.node >=24.12.0`, and hardened GitHub Actions workflows.
- Added security regression guards to `scripts/verify-production.ts` (`RC-002/003/005/008/019/023`).

- Preserved Firestore timestamp transforms during data cleanup and tested account deletion with the local Auth and Firestore emulators.
- Added standalone support storage SQL, durable admin reads and updates, and local PostgreSQL tests. Added a production configuration check.
- Updated the Vite React plugin to 6.4.0 with a scoped Babel 7 override. Published font license notices in the local build.

- Paginated workspace exports and deletion, including version history. Check recent sign-in before removing account records and show partial-failure guidance.
- Preserve unreadable guest storage, retain local-only records during migration and reset workspace state between sessions.
- Added shared dialog focus management and regression coverage for pagination boundaries.

- Removed default admin identities, tightened verified access, profile creation, origin handling, response headers and write limits.
- Added consent controls, adult confirmation, policy pages, deletion and refund request links, and reliable ticket acknowledgement.
- Reduced telemetry, updated signup, pricing, keyboard controls and contrast, and refreshed compatible npm dependencies.
- Added a local secret pattern check and regression coverage. See [release tasks](docs/SECURITY_AND_PRIVACY.md).

## [2.0.3] — Vercel Full-Stack API Parity & GitHub Sync (2026-12-27)

### Added
- Added [`api/index.ts`](api/index.ts) exporting `createApiApp()` from `server.ts` so all `/api/v1/*` routes (`meta/config`, `ai`, `ai/quota`, `import/*`, `wallet`, `billing/*`, `feedback`, `telemetry/event`, `admin/*`) are served on Vercel Serverless Functions.

### Fixed
- Guarded `startServer()` in `server.ts` with `process.env.VERCEL !== '1'` so importing `createApiApp()` inside Vercel Serverless Functions does not bind a local HTTP port.
- Updated `vercel.json` rewrites to route `/api/(.*)` through `/api/index`.

## [2.0.2] — Full Audit, Cloudflare Worker Parity & Asset Cleanup (2026-12-18)

### Added
- Created local gitignored `.env` initialized from `.env.example` with fresh random `ADMIN_TOTP_SECRET` and `ADMIN_SESSION_SECRET` (external API keys left empty; ₹0 budget preserved).
- Added `VITE_FIREBASE_*` and `VITE_ADMIN_EMAILS` env-var overrides (`src/services/firebase.ts`, `src/layouts/AppLayout.tsx`) for zero-rewrite migration to an owner-controlled Firebase project.
- Added `GET /api/v1/wallet`, real Supabase `GET /api/v1/ai/quota`, and transactional Razorpay webhook fulfillment (`adjust_ai_credits_atomic` RPC + `subscriptions` + `profiles`) to `workers/api/src/index.ts`.

### Fixed
- **Reference asset exposure & build size**: Moved `public/assets/aistudio/` (13 unreferenced files, ~15.6 MB) to `docs/reference-assets/aistudio/` via `git mv`; removed redundant `globIgnores` from `vite.config.ts`. Total `dist/` size dropped to `6.20 MB`.
- **Cloudflare Worker importer parity** (`workers/api/src/index.ts`): Aligned `/api/v1/import/github` and `/api/v1/import/orcid` response schemas with `server/profileImporters.ts` (`{ ok, result: { personal, rawText, claims, questions, sourceMeta } }`) with `redirect: 'error'` and URL scheme checks.
- **Proxy header hardening** (`server.ts`, `server/security.ts`): Replaced unconditional `app.set('trust proxy', true)` with configurable `TRUST_PROXY` (default `'loopback'`) and gated `cf-connecting-ip` trust behind `TRUST_CF_HEADERS=1` (or production + `cf-ray`).
- **Vite 8 HMR config** (`server.ts`): Switched deprecated `server.hmr.server` to `server.ws.server` (eliminated startup deprecation warning).
- **Prompt isolation & export parity** (`server/ai/prompts.ts`, `src/modules/export/exportTextHtml.ts`): Wrapped `ocrDocumentImage` text inside `<user_content>` delimiters, sanitized `missingKeywords` array entries, and added sanitized `proj.link` to HTML export.
- **CI/CD workflow alignment** (`.github/workflows/ci.yml`, `deploy-staging.yml`, `deploy-production.yml`): Switched from stale `bun install --frozen-lockfile` (out of sync after `esbuild` update) to Node 24 + `npm ci` with npm cache, added `lint:rules`, and switched audit check to `npm audit --audit-level=high`.
- **Builder & chunking polish** (`src/layouts/AppLayout.tsx`, `src/pages/BuilderPage.tsx`, `src/stores/useAuthStore.ts`, `vite.config.ts`, `package.json`): Moved inner section reorder list to a collapsible `"Switch / Reorder"` bar below `2xl:` (`520px` balanced editor/preview split at `1280x800` with zero label truncation and comfortable Personal info inputs), gated `testFirestoreConnection()` behind signed-in sessions so Guest Mode emits `0` console errors, split Firebase chunks into `core`/`auth`/`firestore`, and made `npm run clean` cross-platform for Windows.

---

## [2.0.1] — Local Windows Initialization, Security Audit & Doc Sync (2026-12-18)

### Added
- Created `AGENTS.md` and `.agent/rules/resumecraft-rules.md` with permanent workspace rules and product invariants.
- Created `PROJECT_STATUS.md` and `ROADMAP.md` reflecting verified implementation status and ₹0-budget cutover plan.
- Expanded `.env.example` (clearly separating optional local defaults vs production-mandatory secrets) and hardened `.gitignore` (blocking keys, keystores, service accounts, logs, and `.aistudio/`).

### Fixed
- **Admin session signing key** (`server/security.ts`): Replaced static fallback `'resumecraft-dev-ephemeral-session-key'` with a cryptographically random per-process seed when no secret env var is set.
- **Supabase JWT verification** (`server/security.ts`): Enforced explicit `email_verified === true` (or `email_confirmed_at`) and rejected non-`authenticated` `role` claims when present.
- **CORS tightening** (`server/security.ts`, `workers/api/src/index.ts`): Removed overly broad `*.run.app` and `*.pages.dev` origin wildcards; deploy origins must be listed via `APP_URL` or `ALLOWED_ORIGINS`.
- **Supabase table/column parity** (`server/platformStore.ts`, `workers/api/src/index.ts`): Fixed `credit_ledger` → `credit_transactions`, `admin_audit_logs` → `audit_logs`, `feedback_tickets.uid` → `user_id`, and guarded non-UUID IDs to prevent guaranteed-400 Postgres sync requests.
- **ORCID URL validation** (`workers/api/src/index.ts`): Validated `http(s)` scheme on `work.url` before returning to clients.
- **Google AI Studio decoupling** (`server/ai/providers.ts`, `server/adminRoutes.ts`): Replaced `aistudio-build` User-Agent header with `resumecraft-ai/2.0.0` and made admin runtime label dynamic.
- **Admin credit adjustment idempotency** (`server/adminRoutes.ts`): Added optional `idempotencyKey` support to `/api/v1/admin/users`.
- **Mobile header overflow & a11y** (`src/layouts/PublicLayout.tsx`, `src/pages/LandingPage.tsx`, `src/pages/BuilderPage.tsx`, `src/layouts/AppLayout.tsx`): Wrapped desktop header CTA button inside `<span className="hidden sm:inline-flex">` so `Button`'s `inline-flex` no longer overrides `hidden` at mobile widths, scaled mobile `BrandLogo` (`h-7 sm:h-8`), added `min-w-0` to hero grid columns, widened mobile Builder title input slightly, and added `aria-label` to icon-only Search/Health/Job Match/Versions buttons.
- **PWA precache bloat** (`vite.config.ts`): Added `globIgnores: ['assets/aistudio/**']` so unreferenced AI Studio reference images/screenshots are no longer precached into every user's browser service worker.
- **Dependency conflict** (`package.json`): Bumped `esbuild` from `^0.25.0` to `^0.28.0` to satisfy `vite@8.4.4` peer dependency (`^0.27.0 || ^0.28.0`) under strict npm resolution.
- **Documentation sync** (`CODEBASE_GUIDE.md`): Removed stale reference to nonexistent `src/components/CurrencySelector.tsx` and documented actual module layout.

---

## [2.0.0] — Production Infrastructure & Deployment Upgrade

### Added
- **Multi-Provider AI Gateway** (`server/aiGateway.ts`): Gemini primary (`gemini-4-hydrogen` + lightweight `gemini-3.5-flash-lite`) with Groq, OpenRouter, and Cloudflare Workers AI fallbacks, circuit breakers, timeouts, bounded retries, SHA-256 response cache, in-flight deduplication, concurrency cap, and global daily ₹0 budget cap.
- **Centralized Platform Control Plane** (`server/platformStore.ts`, `server/adminRoutes.ts`, `src/pages/AdminDashboardPage.tsx`): Server-authorized Admin Panel (`/app/admin`) protected by Firebase/Supabase JWT verification, `ADMIN_EMAILS` allowlist, and RFC 6238 TOTP MFA step-up session tokens.
- **Unified Monetization & Atomic Credit Wallet** (`server/billingService.ts`, `src/pages/UpgradePage.tsx`): Row/mutex-locked idempotent AI credit ledger, Razorpay Test Mode order creation + HMAC-SHA256 verification + signed webhooks, purchase restoration, and Google Play Billing verification endpoint contract.
- **AdSense Wrapper** (`src/components/AdSlot.tsx`): Feature-flagged, disabled by default, auto-hidden for Pro/Ad-Free users.
- **Supabase Production Migrations** (`supabase/migrations/001–003`): Full normalized PostgreSQL schema, Row Level Security on all 17 tables, private storage bucket policies, transactional credit wallet RPCs, and optimistic-concurrency cross-device sync RPC.
- **Cloudflare Deployment Layer** (`workers/api/`, `public/_headers`, `public/_redirects`): Production Cloudflare Workers edge API and Cloudflare Pages CDN/security headers.
- **GitHub Actions CI/CD** (`.github/workflows/ci.yml`, `deploy-staging.yml`, `deploy-production.yml`, `android-release.yml`).
- **Documentation & Automated Load/Security Verification** (`docs/PRODUCTION_SETUP_GUIDE.md`, `docs/ANDROID_API_CONTRACT.md`, `IMPLEMENTATION_CHECKLIST.md`, `scripts/verify-production.ts`).

### Security
- Added strict Origin/CORS allowlist on `/api/*` routes.
- Added prompt-injection delimiter isolation (`<user_content>`) and control-character sanitization.
- Sanitized external ORCID publication URLs against dangerous schemes and private SSRF hosts.
- Switched client IP detection to trusted Cloudflare/proxy headers and added PII-redacted structured logging.
- Updated PWA manifest description to remove legacy phrasing.
