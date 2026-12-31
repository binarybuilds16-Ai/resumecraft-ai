# ResumeCraft AI — Project Status

## Interface update — local build

Homepage transitions use the existing Motion package and CSS. Card entrances follow native scrolling in supporting browsers and respect reduced-motion preferences.

The UI uses four roles defined in src/interface.css and mapped in src/index.css. Labels are 14px and body text is 16px. Section headings and the landing title scale from 32px and 80px on wide screens to 24px and 48px on phones, with a 40px title below 368px. Layout spacing uses 8px increments with half steps for compact controls. Keep document typography, logo geometry and export formats independent. Glass surfaces have opaque alternatives and use the existing light and dark palettes.

## Current local review — pending deployment

See [security and privacy review](docs/SECURITY_AND_PRIVACY.md). The current Vercel routing uses api/index.ts with Express. This checkout has no private .env file. Admin access now requires a server allowlist. On Vercel, support submissions require confirmed Supabase storage. Confirm deployment settings before release. Local typecheck, Firestore lint, build and 20 verification cases passed. Guest export, cancellation, deletion and unreadable-data handling were checked in isolated Chromium sessions. Firebase Auth and Firestore emulator tests passed with 51 versions. Hosted Firebase remains unverified. The Supabase Free project was inactive. Support SQL passed locally with simulated REST. See [integration notes](docs/INTEGRATIONS.md).

## Historical baseline

> **Last updated**: December 18, 2026 (Local Windows Initialization & Audit)  
> **Runtime**: Local Express + Vite (independent of Google AI Studio) · **Budget mode**: ₹0 Free Tier

## Summary Matrix

| Area / Feature | Status | Notes |
|---|---|---|
| Core SPA & Routing (`src/App.tsx`) | Implemented | React 19, Vite 8, Tailwind v4, lazy route chunks, PWA manifest |
| Branding, Theme & Typography | Implemented | `<BrandLogo isStatic />`, light/dark theme, locked `Fraunces` / `Plus Jakarta Sans` / `IBM Plex Mono` |
| 50 Resume Templates & 14 Resume Fonts | Implemented | 37 core + 13 portrait templates; 14 ATS-friendly fonts scoped to resume preview/builder |
| Quick, Custom & Manual Build Modes (`/create`) | Implemented | Paste, PDF/DOCX/TXT/JSON upload, OCR (`tesseract.js` + optional Gemini Vision), camera crop, voice dictation (`en-US`) |
| Resume Editor & Live Preview (`/app/resumes/:id`) | Implemented | Drag-and-drop section ordering (`@dnd-kit`), undo/redo, autosave, version history, design panel |
| Export Engine (PDF, DOCX, TXT, HTML, JSON) | Implemented | `@react-pdf/renderer`, `docx`, flattened raster PNG watermark for Free tier, unlocked DOCX for Pro |
| ATS Health & Job Match | Implemented | 10 deterministic checks, duplicate detection, completion score, JD keyword matcher, AI batch tailoring |
| Career Suite (Cover Letters, Interview, Growth, Roadmap, Offers, Analytics) | Implemented | UI + server AI actions present; AI features require `GEMINI_API_KEY` or fallback keys |
| Application Tracker (`/app/applications`) | Implemented | CRUD, status tracking, frozen resume snapshots, CSV export |
| Portfolio Studio & Public View (`/app/portfolio`, `/p/:slug`) | Implemented | Slug editor, recruiter mode toggle, publish controls (Firestore/local guest vault) |
| Guest Mode (Encrypted Local Vault) | Implemented | AES-256-GCM encrypted `localStorage` with non-extractable IndexedDB key |
| Firebase Auth & Firestore | Configured (Env-Overridable) | Reads `VITE_FIREBASE_*` env vars first, falling back to `firebase-applet-config.json` (`aerobic-spider-5c43l`). Create your own Firebase project (or cut over to Supabase) before public launch |
| Supabase Migrations (`supabase/migrations/001–003`) | Ready / Not Applied | 17 tables + RLS + private storage + atomic RPCs; **no external project connected yet** |
| Cloudflare Workers API (`workers/api/`) | Parity Implemented | Full `/api/v1/import/{github,orcid}` schema parity, real Supabase quota & `/api/v1/wallet`, transactional Razorpay webhook fulfillment (`adjust_ai_credits_atomic` RPC), strict TS passing |
| Vercel Serverless Mirror (`api/`) | Legacy / Retained | Extensionless imports (`../server/...`); kept pending owner decision to standardize on Cloudflare vs Vercel |
| Local `.env` & Secrets | Configured Locally (Gitignored) | Generated fresh random `ADMIN_TOTP_SECRET` and `ADMIN_SESSION_SECRET`; all external API keys blank (`TRUST_PROXY=loopback`, `TRUST_CF_HEADERS=0`) |
| Multi-Provider AI Gateway (`server/aiGateway.ts`) | Implemented | Gemini primary + Groq, OpenRouter, Cloudflare AI fallbacks; circuit breaker, cache, dedup, daily caps. Works in manual mode with zero keys |
| Billing & Credit Wallet (Razorpay / Play Contract) | Implemented (Sandbox Default) | Server-authoritative 10-currency pricing (`₹499/mo` Pro), atomic credit ledger, HMAC signature/webhook verification. Live payments OFF by default |
| Admin Console (`/app/admin`) | Implemented | RBAC allowlist (`ADMIN_EMAILS`) + RFC 6238 TOTP MFA step-up session + real runtime telemetry |
| Local Git Checkpoint | Initialized | Baseline commit created locally; no remote connected |

## Critical Gaps / Known Limitations
1. **External credentials still required**: Local `.env` has random admin secrets ready, but `GEMINI_API_KEY`, `SUPABASE_*`, `RAZORPAY_*`, and `TURNSTILE_*` are intentionally blank until you provide them (manual mode works fully).
2. **In-memory + JSON persistence (`.runtime-state/`)**: Express server persists users, wallets, payments, config, logs, and tickets locally to `.runtime-state/` — suitable for local dev/single-node, **not** multi-instance production (cut over to Supabase PostgreSQL).
3. **Firebase project ownership**: `firebase-applet-config.json` still holds the exported AI Studio project fallback (`aerobic-spider-5c43l`). Override via `VITE_FIREBASE_*` / `FIREBASE_PROJECT_ID` in `.env` or cut over to Supabase before public launch.
4. **Public Portfolio Route (`/p/:slug`)**: Reads from Firestore / local guest vault; when migrating to Supabase, add a public read RLS view or edge endpoint for published portfolios.
5. **Email/Password Auth**: Verify Email/Password provider is enabled in your Firebase project (or migrate to Supabase Auth).
6. **TypeScript 7 & modern dependency versions**: `package.json` uses cutting-edge versions (`typescript ^7.0.2`, `vite ^8.3.0`, `@google/genai ^3.9.0`, `firebase ^13.5.0`, `eslint ^10.16.0`); monitor peer compatibility on upgrades.
7. **Legacy `api/` Vercel mirror**: Retained intentionally until owner confirms removing it in favor of Cloudflare Workers + Pages.
