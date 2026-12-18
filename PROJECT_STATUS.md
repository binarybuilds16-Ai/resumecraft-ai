# ResumeCraft AI — Project Status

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
| Firebase Auth & Firestore | Configured (Exported Project) | Uses `firebase-applet-config.json` (`aerobic-spider-5c43l`); owner should migrate to own Firebase or Supabase project before public launch |
| Supabase Migrations (`supabase/migrations/001–003`) | Ready / Not Applied | 17 tables + RLS + private storage + atomic RPCs; **no external project connected yet** |
| Cloudflare Workers API (`workers/api/`) | Partial Mirror | Edge AI, meta config, health, feedback, webhook sig check work; **quota stubbed, webhook doesn't fulfill credits/Pro, GitHub/ORCID schema diverges from Express backend** |
| Vercel Serverless Mirror (`api/`) | Partial / Legacy | Extensionless imports (`../server/...`); primary local/Node server is `server.ts` |
| Multi-Provider AI Gateway (`server/aiGateway.ts`) | Implemented | Gemini primary + Groq, OpenRouter, Cloudflare AI fallbacks; circuit breaker, cache, dedup, daily caps. Works in manual mode with zero keys |
| Billing & Credit Wallet (Razorpay / Play Contract) | Implemented (Sandbox Default) | Server-authoritative 10-currency pricing (`₹499/mo` Pro), atomic credit ledger, HMAC signature/webhook verification. Live payments OFF by default |
| Admin Console (`/app/admin`) | Implemented | RBAC allowlist (`ADMIN_EMAILS`) + RFC 6238 TOTP MFA step-up session + real runtime telemetry |
| Local Git Checkpoint | Initialized | Baseline commit created locally; no remote connected |

## Critical Gaps / Known Limitations
1. **No AI keys in local `.env`**: AI actions return `503 AI_NOT_CONFIGURED` cleanly until `GEMINI_API_KEY` (or fallback keys) are provided; manual workflows work fully.
2. **In-memory + JSON persistence (`.runtime-state/`)**: Express server persists users, wallets, payments, config, logs, and tickets locally to `.runtime-state/` — suitable for local dev/single-node, **not** multi-instance production (cut over to Supabase PostgreSQL).
3. **Firebase project ownership**: `firebase-applet-config.json` still references the exported AI Studio Firebase project (`aerobic-spider-5c43l`). Create an owner-controlled Firebase or Supabase project prior to public launch.
4. **Cloudflare Worker parity**: Before deploying `workers/api` to production, align `/api/v1/import/{github,orcid}` response format with `server/profileImporters.ts`, wire real Supabase quota/wallet/webhook fulfillment, and configure exact `ALLOWED_ORIGINS`.
5. **Email/Password Auth**: Needs verification that Email/Password provider is enabled in Firebase Console (or migrated to Supabase Auth).
6. **Public Portfolio Route (`/p/:slug`)**: Reads from Firestore / local guest vault; when migrating to Supabase, add a public read RLS view or edge endpoint for published portfolios.
7. **Admin Email UI check**: `src/layouts/AppLayout.tsx` checks `binarybuilds16@gmail.com` client-side only for sidebar link visibility; backend remains authoritative via `ADMIN_EMAILS`.
8. **TypeScript 7 & modern dependency versions**: `package.json` uses cutting-edge versions (`typescript ^7.0.2`, `vite ^8.3.0`, `@google/genai ^3.9.0`, `firebase ^13.5.0`, `eslint ^10.16.0`) exported from Dec 2026 registry — monitor peer dependency compatibility on upgrades.
