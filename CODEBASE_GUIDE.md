# ResumeCraft AI — Codebase Guide

Modular index for engineers and AI agents. Every core module is kept compact so it can be read in full without truncation.

## Core Invariants
1. **Website Typography (Locked)**: `Fraunces` (display), `Plus Jakarta Sans` (body/UI), `IBM Plex Mono` (tabular/metadata) in `index.html` and `src/index.css`. Never override global website typography when adding resume fonts.
2. **Resume Formatting Fonts (14)**: Defined in `RESUME_FONT_VALUES` (`src/types/resumeSchemas.ts`) and loaded strictly for resume previews/builder via `ensureResumeFontsLoaded()` (`src/modules/templates/templateTypes.ts`).
3. **English-Only & Grounded AI**: All AI prompts generate professional English only, preserve Unicode names/orgs, and enforce server-side numeric grounding (`verifyGroundedNumbers` in `server/ai/prompts.ts`).
4. **Plans & Watermark Gating**: Free (`₹0/mo`, 36 core templates, raster PNG watermark) vs Pro Monthly (`₹499/mo`, localized in 10 currencies, all 50 templates, watermark-free exports, unlocked DOCX, +100 credits).

## Directory Map

### Backend (`server.ts` & `server/`)
- `server.ts` — Express API app factory (`createApiApp`), port 3000 runtime entry (`RESUMCRAFT_NO_LISTEN=1` for isolated tests), and Vite middleware integration in dev.
- `server/aiGateway.ts` — AI quota, 12h SHA-256 cache, in-flight deduplication, concurrency cap, and `handleAiAction` / `getQuotaStatus`.
- `server/ai/schemas.ts` — Zod request/response schemas and `VALID_TEMPLATE_IDS` (50 IDs).
- `server/ai/prompts.ts` — Prompt builders, strict JSON schemas, and `verifyGroundedNumbers`.
- `server/ai/providers.ts` — Gemini, Groq, OpenRouter, Cloudflare AI clients, circuit breaker, and `executeWithFailover`.
- `server/platformStore.ts` — Runtime config/telemetry persistence (`.runtime-state/`), atomic credit wallet mutex ledger, optional UUID-guarded Supabase sync (`credit_transactions`, `audit_logs`, `feedback_tickets`).
- `server/adminRoutes.ts` — Admin console endpoints protected by JWT auth, `ADMIN_EMAILS` allowlist, and RFC 6238 TOTP MFA step-up session.
- `server/security.ts` — CORS origin allowlist, Firebase RS256 & Supabase HS256 JWT verification, TOTP MFA & random-seeded ephemeral signing key fallback, Turnstile check, SSRF guards, prompt sanitization, PII-redacted logging.
- `server/billingService.ts` — Razorpay order creation, HMAC-SHA256 signature/webhook verification, and Google Play Billing verification contract.
- `server/profileImporters.ts` — GitHub & ORCID SSRF-safe profile importers.

### Edge & Serverless Mirrors (`workers/`, `api/`, `supabase/`)
- `workers/api/src/index.ts` + `wrangler.toml` — Cloudflare Workers edge API mirror (requires parity updates before production cutover; see `PROJECT_STATUS.md`).
- `api/` — Legacy Vercel serverless handlers (`health.ts`, `ai.ts`, `import/github.ts`, `import/orcid.ts`).
- `supabase/migrations/` — Additive PostgreSQL migrations (`001_initial_schema.sql`, `002_rls_and_storage.sql`, `003_credit_wallet_rpcs.sql`).

### Types & Data Layer (`src/types/`, `src/services/`, `src/stores/`)
- `src/types/resume.ts` — Barrel re-exporting `resumeSchemas.ts` and `sampleResumes.ts`.
- `src/services/firebase.ts` — Firebase Auth & Firestore client (currently reads `firebase-applet-config.json`).
- `src/services/supabaseConfig.ts` — Env-gated Supabase REST config helper (inactive until `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` are set).
- `src/services/localVault.ts` — Browser AES-256-GCM encrypted `localStorage` vault backed by IndexedDB key.
- `src/services/dataService.ts` — Barrel re-exporting `guestVaultService.ts`, `resumesService.ts`, and `careerRecordsService.ts`.
- `src/services/platformClient.ts` — Frontend client for `/api/v1/meta/config`, `/api/v1/wallet`, billing, telemetry, feedback, and admin APIs.
- `src/stores/` — Zustand stores: `useAuthStore.ts`, `useResumeStore.ts`, `useUiStore.ts`.

### Templates & Export (`src/modules/templates/`, `src/modules/export/`)
- `src/modules/templates/templateConfig.ts` — Barrel combining 50 templates from `templateDefinitionsCore.ts` (37) + `templateDefinitionsPhoto.ts` (13) and tokens from `templateTypes.ts`.
- `src/modules/templates/ResumePreview.tsx` — Live resume sheet renderer supporting all 50 templates, 14 resume fonts & plan-gated footer watermark.
- `src/modules/templates/internationalAdapter.ts` — Regional resume adaptation helpers.
- `src/modules/export/exportResume.tsx` — Barrel re-exporting `exportPdf.tsx`, `exportDocx.ts`, `exportTextHtml.ts`, `exportHelpers.ts`, and `watermarkAsset.ts`.
- `src/modules/export/exportCareerDoc.tsx` — Cover letter / career document PDF exporter.

### Builder, Creation & Pages (`src/modules/builder/`, `src/modules/create/`, `src/pages/`)
- `src/pages/CreateResumePage.tsx` + `src/modules/create/` (`ComposerAttachmentList.tsx`, `CreateTemplateDrawer.tsx`, `documentExtractor.ts`, `useVoiceInput.ts`).
- `src/pages/BuilderPage.tsx` + `src/modules/builder/` (`BuilderDesignPanel.tsx`, `BuilderSectionForms.tsx`, `PersonalSectionForm.tsx`, `SummarySectionForm.tsx`, `BulletEditorList.tsx`, `BuilderHistoryDialog.tsx`, `BuilderExportMenu.tsx`).
- `src/pages/AdminDashboardPage.tsx` + `src/modules/admin/AdminOpsTabs.tsx` — TOTP MFA-gated admin control plane.
- `src/shared/pricingCurrencies.ts` + `src/hooks/useLocalizedPricing.ts` — Top 10 global currencies, geo detection, and localized Pro checkout pricing.
- Feature pages: `LandingPage`, `AuthPages`, `DashboardPage`, `ResumeHealthPage`, `JobMatchPage`, `ImportPage`, `CareerInterviewPage`, `CareerToolsPage`, `GrowthPage`, `RoadmapInterviewPage`, `AnalyticsPage`, `OfferNegotiationPage`, `ApplicationsPage`, `PortfolioStudioPage`, `PublicPortfolioPage`, `SettingsPage`, `UpgradePage`, `PublicPages`.

### Documentation & Tooling
- `AGENTS.md` & `.agent/rules/resumecraft-rules.md` — Persistent AI development instructions.
- `PROJECT_STATUS.md` — Accurate feature & infrastructure status.
- `ROADMAP.md` — Prioritized roadmap.
- `CHANGELOG.md` — Change history.
- `IMPLEMENTATION_CHECKLIST.md` — Production cutover checklist.
- `security_spec.md` — Firestore security invariants & adversarial test payloads.
- `scripts/verify-production.ts` — Zero-cost (₹0) verification suite (`npm run verify`).
