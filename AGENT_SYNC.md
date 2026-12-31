# ResumeCraft AI — Shared Agent Sync Log (Antigravity ↔ Codex ↔ GitHub ↔ Vercel)

> **Purpose:** Single source of truth for **every AI coding agent** (Antigravity, ChatGPT Codex, etc.) and human developer pushing to `binarybuilds16-Ai/resumecraft-ai`.  
> **Rule:** Before making changes, **read this file** to avoid duplicating completed fixes. After pushing changes, **append a concise entry** under `## Change Log` and update `## Findings Status`.

---

## Current State

- **Branch:** `main`
- **Production Hosting Target:** Vercel (`api/index.ts` catch-all Express API + Vite SPA). Cloudflare Workers (`workers/api/`) is a secondary mirror — **not** active production traffic.
- **Database / Auth:** Firebase Auth + Cloud Firestore (`firestore.rules`). Guest mode uses encrypted local storage (`src/services/localVault.ts`, AES-256-GCM + IndexedDB key). Supabase PostgreSQL (`supabase/migrations/001–004`) is staged / not yet active in production.
- **Budget & Flags:** `livePaymentsEnabled = false`, `adsEnabled = false` by default.
- **Verification Commands:** `npm run lint`, `npm run lint:rules`, `npm run build`, `node scripts/check-secrets.mjs`, `npm run verify`.

---

## Security Findings Status (Avoid Duplication)

| ID | Severity | Status | Notes |
|---|---|---|---|
| `RC-001` | High | **FIXED** (`4381a69`) | Hardcoded admin email removed from `001_initial_schema.sql`; `is_admin()` checks `email_confirmed_at IS NOT NULL` in `002_rls_and_storage.sql`; additive `004_security_hardening.sql` added. |
| `RC-002` | High | **FIXED** (`4381a69`) | `server.ts` verifies Bearer token before skipping Turnstile (regression test: dummy header returns `403`). |
| `RC-003` | High | **FIXED** (`4381a69`) | `server/aiGateway.ts` scopes `cacheHash` to `callerKey` and reserves quota synchronously before upstream AI call (refunds on busy/error; regression test: `3/8` guest race passes). |
| `RC-004` | High | **PARTIAL** (`4381a69`) | Worker `index.ts` fixed for Supabase HS256 email verification/`iss`/`role`, prod `localhost` CORS, `503` feedback fail-closed, and webhook secret fallback. **Still open before Worker cutover:** AI quota/grounding parity + webhook pack/amount lookup. |
| `RC-005` | High | **FIXED** (`4381a69`) | `server/billingService.ts` revokes `pro`, `adFree`, and unspent credits idempotently on `refund.processed`. |
| `RC-006` | Medium | **FIXED** (`4381a69`) | `server/security.ts` removes `ADMIN_SESSION_SECRET` fallback to `RAZORPAY_KEY_SECRET` / `GEMINI_API_KEY`. |
| `RC-007` | Medium | **PARTIAL** (`4381a69`) | Dedicated `RAZORPAY_WEBHOOK_SECRET` required & `order_sandbox_*` rejected once configured. **Still open before live payments:** upstream Razorpay `GET /v1/payments/{id}` capture/amount check. |
| `RC-008` | Medium | **FIXED** (`4381a69`) | `verifySupabaseJwt()` validates secret length `>= 32`, `iss`, `iat`, `nbf`. |
| `RC-009` | Medium | **FIXED** (`4381a69`) | `verifyAdminTotpCode(code, adminUid)` prevents TOTP replay within ±1 step. |
| `RC-010` | Medium | **FIXED** (`4381a69`) | `server/ai/providers.ts` emits `guardrailWarning` on retry grounding failures for all 4 remaining actions. |
| `RC-011` | Medium | **FIXED** (`4381a69`) | Worker sends Gemini key via `x-goog-api-key` header instead of `?key=` query string. |
| `RC-012` | Medium | **OPEN** | Tighten CSP in `vercel.json` / `public/_headers` / `server/security.ts` (add `default-src`, `connect-src`, `img-src`, `font-src`, `style-src`, `frame-src`, `form-action` — test in `Report-Only` on staging first). |
| `RC-013` | Medium | **FIXED** (`4381a69`) | Removed hardcoded `ADMIN_EMAILS` from `workers/api/wrangler.toml`. |
| `RC-014` | Medium | **OPEN** | Move rate limits/wallets/payments/audit logs off ephemeral memory/`.runtime-state/` to Supabase Postgres / Redis before multi-instance or paid launch. |
| `RC-015` | Medium | **OPEN (Upstream)** | 4 moderate build-time advisories (`glob`, `minimatch` via `vite-plugin-pwa`/`workbox-build`). Do **not** run `npm audit fix --force`. |
| `RC-016` | Medium | **MOSTLY FIXED** (`4381a69`) | Workflows now have `permissions: contents: read`, `lint:rules`, `verify`, `check-secrets.mjs`, blocking `npm audit --audit-level=high`, and env-var keystore handling. **Optional remaining:** pin GitHub Actions to commit SHAs. |
| `RC-017` | Medium | **FIXED** (`4381a69`) | `firestore.rules` enforces hidden email/phone on published portfolios; `PortfolioStudioPage.tsx` defaults `showEmail` to `false`. |
| `RC-018` | Medium | **FIXED** (`4381a69`) | `vite.config.ts` trims initial PWA precache from `4,339.21 KiB` (64 entries) to `2,373.04 KiB` (61 entries, **-45.3%**). |
| `RC-019`–`RC-031` | Low/Info | **MOSTLY FIXED** | See `docs/security/REMEDIATION_STATUS.md` for full table. |

---

## Remaining Manual Owner Actions

1. **Firebase / GCP Console:** Confirm owned project (`VITE_FIREBASE_*` + `FIREBASE_PROJECT_ID` + `VITE_FIREBASE_DATABASE_ID`), restrict browser API key by HTTPS HTTP referrer & APIs, enable Email/Password + ≥12-char password policy, and verify authorized domains.
2. **Vercel Env Vars:** Set `APP_URL`, `ALLOWED_ORIGINS`, `ADMIN_EMAILS`, `ADMIN_SESSION_SECRET` (≥32 chars), `ADMIN_TOTP_SECRET`, `VITE_SUPPORT_EMAIL`, and server-only `SUPABASE_URL` + `SUPABASE_SUPPORT_SECRET_KEY`. Run `npm run check:release` with production vars injected.
3. **Legal / Compliance:** Populate registered operator name, address, Grievance Officer/DPO contact, finalized refund/cancellation window, and retention schedule before enabling live payments (`RC-026`).
4. **Native Android:** Attach Kotlin/Compose repo for OWASP MASVS/MASTG audit & Play Billing verification before Play Store release.

---

## Change Log (Newest First)

- **2026-12-31 (Codex)** — Merged the responsive UI and homepage preview transitions with the existing scroll progress bar, visibility guard, flow showcase and compact builder presets. No security findings changed.

- **2026-12-27 (Antigravity) — UI/UX, Motion Graphics & Performance Upgrade:**
  - Evaluated Motion, GSAP, Lenis, Lottie, Rive, Three.js, React Three Fiber, and Lucide React; kept existing `motion` + `lucide-react` + native CSS/SVG (`0` new runtime deps, `+20.87 KiB` PWA precache).
  - Added `ScrollProgressBar`, `InteractiveTiltCard` (CSS perspective, desktop pointer only), `TabVisibilityGuard`, `.rc-hero-grid`, selective `.is-scrolled` glassmorphism, and lazy-loaded `ResumeFlowShowcase` (`7.84 kB` / `2.55 kB` gzip).
  - Verified with `npm run lint`, `npm run lint:rules`, `npm run build` (`1.42s`), and `npm run verify` (`21/21`). See `docs/UI_UX_MOTION_UPGRADE.md`.

- **2026-12-27 (Antigravity) — 6-Item Security Checklist Hardening:**
  - Confirmed **01** API keys stay server-side only (zero private `VITE_*` vars in `src/` or `dist/`); **04** `firestore.rules` default-deny + `002_rls_and_storage.sql` RLS enabled on all 17 tables.
  - **02** Added per-user rate limits on `/api/v1/billing/razorpay/verify` (15/min), `/restore` (10/min), and `/google-play/verify` (10/min) in `server.ts`.
  - **03** Added deduplicated daily `80% / 95% / 100%` `ai_budget_alert` structured logs (plus admin error log at 100%) in `server/aiGateway.ts`.
  - **05** Aligned frontend upload caps in `documentExtractor.ts` and `fileParser.ts` from `15 MB` to **`10 MB`** matching Supabase `resume-documents` bucket.
  - **06** Added per-IP rate limit (`10 / 5 min`) alongside per-account limit (`8 / 5 min`) on `POST /api/v1/admin/mfa/verify` in `server/adminRoutes.ts` (note: app uses Email/Password + Google OAuth + Admin TOTP MFA; no SMS/phone OTP).
- **2026-12-27 (Antigravity) — Builder Formatting, Export Loopholes & Offline Parser Fixes (`533416c`):**
  - Closed Pro template export bypasses inside `BuilderPage.tsx` (`runExport` / `handleCopyPlainText`), `ApplicationsPage.tsx` (frozen application locker export), and `PublicPortfolioPage.tsx` (public PDF falls back to `minimal` when `!isPro`).
  - Added Free attribution footer on cover letter DOCX downloads in `CareerToolsPage.tsx`.
  - Clarified Free read-only vs Pro editable DOCX copy in `BuilderExportMenu.tsx` and added `max-h-[calc(100vh-5rem)] overflow-y-auto` so the menu fits on 712px-height laptops.
  - Fixed `BuilderDesignPanel.tsx`: exact multi-property active check on quick formatting pairings, `flex-wrap` on Pro layout banner buttons, and balanced single-line font size preset chips (`9pt Compact`, `10pt Std`, `11pt Large`).
  - Fixed `src/modules/create/documentExtractor.ts`: sanitized AI-draft personal/project links via `sanitizeExternalUrl()`, and filtered contact lines (`email`/`phone`/URL) out of the offline parser's `Summary` fallback (verified via browser QA & smoke test).
- **2026-12-27 (Antigravity) — Repo Page & `README.md` (`7535feb`):**
  - Updated GitHub About description, homepage, topics, and full public-ready `README.md` (zero security/secret internals).
- **2026-12-27 (Antigravity) — Auth isolation, OCR fixes & `AGENT_SYNC.md` (`7cfb513`):**
  - Added `AGENT_SYNC.md` (linked from `AGENTS.md`) as shared multi-agent handoff log.
  - Auth & per-user local isolation: handled `resendVerificationEmail` errors/double-submit in `AuthPages.tsx`; checked `emailVerified` on Google sign-in and cleared offer calculator key on logout in `useAuthStore.ts`; namespaced `OfferNegotiationPage.tsx` `localStorage` key per user/guest ID.
  - OCR & resume parsing (`src/modules/create/documentExtractor.ts`): added `reconstructPdfLines()` (preserves newlines using `hasEOL`/Y-coords), added `preprocessCanvasForOcr()` (grayscale + contrast stretch), filled PDF render canvas white before rendering, reused a single Tesseract worker across multi-page scanned PDFs, and hardened `parseRawTextLocallyToResume()` (stops matching `2021-2025` as phone numbers, skips `RESUME`/`CURRICULUM VITAE` headers for `fullName`, strips OCR noise punctuation, recognizes additional resume headings).
- **2026-12-27 (Antigravity) — Commit `4381a69`:**
  - Remediated `RC-001`–`RC-011`, `RC-013`, `RC-016`–`RC-019`, `RC-023`, `RC-024`, `RC-027`, `RC-028`, `RC-031`.
  - Added regression test suite in `scripts/verify-production.ts` (**21/21 passing**).
  - Trimmed PWA precache by **-45.3%**.
- **2026-12-27 (Antigravity) — Commit `eed929e`:**
  - Added initial 10-file audit baseline in `docs/security/`.
