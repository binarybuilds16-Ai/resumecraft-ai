# ResumeCraft AI — Permanent AI & Developer Instructions

These instructions apply to all AI coding agents (Antigravity, ChatGPT Codex, etc.) and engineers working in this repository.

> **Multi-Agent Sync:** Always read [`AGENT_SYNC.md`](./AGENT_SYNC.md) before starting work to avoid duplicating already-fixed items, and update its `## Change Log` and `## Security Findings Status` tables after pushing changes.

## 1. Product Identity & Non-Negotiable Invariants
- **English-Only**: All UI copy, templates, exports, and AI prompts are strictly English-only. Preserve Unicode characters inside user names and organization names.
- **Locked Website Typography**: Never override global website fonts (`Fraunces` for display, `Plus Jakarta Sans` for body/UI, `IBM Plex Mono` for tabular/metadata) defined in `index.html` and `src/index.css`.
- **14 Resume Formatting Fonts**: Keep all 14 fonts in `RESUME_FONT_VALUES` (`src/types/resumeSchemas.ts`) and load them strictly for resume previews/builder via `ensureResumeFontsLoaded()` (`src/modules/templates/templateTypes.ts`).
- **50 Structured Templates**: Maintain all 50 templates (`37` core in `templateDefinitionsCore.ts` + `13` portrait in `templateDefinitionsPhoto.ts`) with full PDF, DOCX, TXT, HTML, and JSON export parity.
- **Brand Logo & Theme**: Keep `<BrandLogo isStatic />` in persistent chrome and preserve light/dark design tokens (`--bg`, `--surface`, `--ink`, `--accent: #0F6B4F`).
- **Plans, Watermark & Credit Logic**:
  - Preserve **Free** (`₹0/mo`, 36 core templates, watermarked exports via flattened raster PNG from `watermarkAsset.ts`) and **Pro Monthly** (`₹499/mo`, localized across 10 currencies via `src/shared/pricingCurrencies.ts`, watermark-free exports, unlocked editable DOCX, all 50 templates, +100 AI credits).
  - Never unlock paid features or remove watermarks client-side without server-verified entitlement.
- **Build & Input Modes**: Preserve Quick, Custom/Template, and Manual Build modes, plus multimodal inputs (paste, PDF, DOCX, TXT, JSON backup, OCR scan, camera crop, voice dictation).
- **Grounded AI**: Every AI workflow must keep server-side prompt delimiter isolation (`<user_content>`), numeric grounding verification (`verifyGroundedNumbers` in `server/ai/prompts.ts`), and zero-hallucination guardrails.
- **Initial ₹0 Operating Budget**: Keep free-tier AI caps (`AI_DAILY_QUOTA_FREE`, `AI_DAILY_QUOTA_GUEST`, `AI_GLOBAL_DAILY_CAP`, `AI_MAX_CONCURRENT`), keep `adsEnabled = false` by default, and keep `livePaymentsEnabled = false` until explicitly authorized.

## 2. Local Development Workflow (Windows & Independent of Google AI Studio)
- **Runtime**: Node.js `>= 22.18.0` (verified locally on Node `v24.11.1`, npm `11.6.2`).
- **Install**: `npm install` (uses `package.json`; `bun.lock` is retained from export).
- **Dev server (full-stack Express API + Vite SPA)**: `npm run dev` → `http://localhost:3000`
- **Typecheck / Lint**: `npm run lint` (or `npm run typecheck`) → `tsc --noEmit`
- **Firestore rules lint**: `npm run lint:rules`
- **Production build**: `npm run build` → outputs to `dist/`
- **Production start**: `npm start` (runs `node server.ts` natively with `NODE_ENV=production` recommended)
- **Automated verification (₹0 simulated AI)**: `npm run verify` (`tsx scripts/verify-production.ts`)
- Optional credentials live in `.env` (never commit `.env*` except `.env.example`). Guest mode, manual resume creation, editing, 50 templates, deterministic ATS checks, and all local exports MUST continue working when API keys are empty.

## 3. Architecture & Coding Rules
- Read `CODEBASE_GUIDE.md` before modifying core modules.
- Keep modules focused and readable; avoid monolithic rewrites or unrelated refactors.
- Never hardcode secrets, API keys, service account JSON, static session-signing fallback strings, or `aistudio-build` User-Agent headers.
- Server routes must validate inputs with Zod, enforce Bearer auth + email verification on user/billing routes, enforce `ADMIN_EMAILS` + RFC 6238 TOTP MFA on `/api/v1/admin/*`, and keep strict `Origin` CORS allowlisting.
- When changing `supabase/migrations/*.sql`, keep migrations strictly additive and verify table/column parity with `server/platformStore.ts` and `workers/api/src/index.ts`.
- Verify `workers/api/` changes separately (`cd workers/api && npx tsc --noEmit` once worker deps are installed).
- Never delete user data, alter production Firebase/Supabase resources, connect GitHub remotes, deploy publicly, or enable paid services without explicit owner approval.

## 4. Verification Before Finishing Any Change
1. Run `npm run lint` and `npm run build`.
2. Run `npm run verify` for backend, export parity, security PoC, or template changes.
3. For UI/UX changes, inspect in the browser at desktop and mobile viewports.
4. Record meaningful modifications in `CHANGELOG.md` and keep `PROJECT_STATUS.md` accurate. Never fabricate passing test outcomes.
