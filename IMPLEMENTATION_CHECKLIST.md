# ResumeCraft AI — Production Implementation Checklist

Use this checklist to resume work cleanly in AI Studio, Antigravity, or local development.

## Completed in Codebase
- [x] **Existing Features Preserved**: Locked typography (`Fraunces`, `Plus Jakarta Sans`, `IBM Plex Mono`), `<BrandLogo isStatic />`, light/dark theme, 50 resume templates, `/create` multimodal flow, live editor, ATS checks, PDF/DOCX/TXT/HTML/JSON exports, drafts, and version history.
- [x] **Multi-Provider AI Gateway** (`server/aiGateway.ts`): Gemini primary (`gemini-4-hydrogen` + `gemini-3.5-flash-lite`), Groq, OpenRouter, and Cloudflare Workers AI fallbacks, circuit breakers, timeouts, retries, caching, deduplication, concurrency cap, and ₹0 global daily cap.
- [x] **Security Hardening** (`server/security.ts`, `server/profileImporters.ts`, `public/_headers`): Firebase + Supabase JWT verification, strict Origin allowlist, Turnstile verification, prompt-injection delimiter isolation, SSRF/XSS URL validation, PII-redacted structured logging, and RFC 6238 TOTP Admin MFA.
- [x] **Monetization & Atomic Credit Wallet** (`server/billingService.ts`, `server/platformStore.ts`, `src/pages/UpgradePage.tsx`): Idempotent race-free credit ledger, Razorpay Test Mode order/verify/webhook HMAC-SHA256 verification, purchase restore, and Google Play Billing endpoint contract.
- [x] **Admin Control Panel** (`src/pages/AdminDashboardPage.tsx`, `server/adminRoutes.ts`): Real runtime telemetry (zero mocked stats), AI provider/quota management, user/credit controls, 50-template Free/Pro toggles, pricing packs, feature flags, AdSense controls (OFF by default), maintenance mode, web/Android version control, error/audit logs, and support ticket triage.
- [x] **Supabase Migrations** (`supabase/migrations/001_initial_schema.sql`, `002_rls_and_storage.sql`, `003_credit_wallet_rpcs.sql`) & env-gated client config (`src/services/supabaseConfig.ts`).
- [x] **Cloudflare Pages & Workers** (`workers/api/wrangler.toml`, `workers/api/src/index.ts`, `public/_headers`, `public/_redirects`).
- [x] **GitHub Actions CI/CD** (`.github/workflows/ci.yml`, `deploy-staging.yml`, `deploy-production.yml`, `android-release.yml`).
- [x] **Documentation & Verification Suite** (`docs/PRODUCTION_SETUP_GUIDE.md`, `docs/ANDROID_API_CONTRACT.md`, `CHANGELOG.md`, `scripts/verify-production.ts`, `walkthrough.md`).
- [x] **Codebase Audit, UX & Export Parity** (`src/modules/health/healthEngine.ts`, `src/components/TemplatePickerGrid.tsx`, `src/pages/BuilderPage.tsx`, `src/modules/export/exportResume.tsx`, `vite.config.ts`): Completion meter, duplicate-bullet/skill & missing-info detection, contextual section tips, Favorite & Recent templates, lazy PDF/DOCX chunking (`1,473.98 kB -> 176.06 kB` initial app JS), and 50/50 template export parity with pagination safeguards.
- [x] **Edge & Gateway Hardening** (`workers/api/src/index.ts`, `server/aiGateway.ts`, `server/adminRoutes.ts`, `src/components/AdSlot.tsx`): Cryptographic edge JWT verification, AdSense publisher/slot strict pattern checks, Gemini request `AbortController` timeouts, and full 50-template AI draft recommendation support.
- [x] **Modularization, 14 Resume Fonts & Random-Task Verification** (`CODEBASE_GUIDE.md`, `src/modules/builder/BuilderDesignPanel.tsx`, `src/types/resumeSchemas.ts`, `scripts/verify-production.ts`): Split all >1,000-line files into compact readable modules, expanded resume typography to 14 ATS-friendly fonts with quick pairings, size presets, and reset/cleanup tools, aligned guest draft UI copy, and passed `12/12` checks including 30 randomized formatting/export trials and 24 randomized AI workflows.

## Manual Owner Setup Required Before Public Production Launch
- [ ] Create free **Supabase** project and apply `supabase/migrations/001–003`.
- [ ] Configure **Google OAuth** and Email verification in Supabase Auth.
- [ ] Create free **Cloudflare Pages** project (`resumecraft-ai`) and deploy `workers/api` via `wrangler deploy`.
- [ ] Set production secrets in Cloudflare Workers & GitHub Secrets (see `.env.example` and `docs/PRODUCTION_SETUP_GUIDE.md`).
- [ ] Set `ADMIN_TOTP_SECRET` in production secrets and enroll `binarybuilds16@gmail.com` in Google Authenticator / Authy.
- [ ] Add Razorpay **Test Mode** keys (`rzp_test_...`) and test webhook flow before ever enabling `livePaymentsEnabled`.
- [ ] Keep `adsEnabled = false` until Google AdSense / AdMob approval is granted.
- [ ] Initialize separate Native Android Kotlin + Jetpack Compose repository pointing to `/api/v1/*` per `docs/ANDROID_API_CONTRACT.md`.
