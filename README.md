# ResumeCraft AI

English-only AI resume builder featuring 50 structured templates (including 13 portrait layouts), multimodal import (PDF, DOCX, TXT, JSON backup, OCR scan, camera capture, and voice dictation), live split-pane editing with 14 ATS-friendly resume fonts, deterministic ATS health checks, job match tailoring, cover letter tools, shareable portfolios, and PDF/DOCX/TXT/HTML/JSON exports.

## Quick Start (Local & Google Antigravity)

**Requirements:** Node.js `>= 22.18.0` (Node 22 runs `server.ts` natively with `node server.ts`).

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables (optional for guest/local mode)
cp .env.example .env

# 3. Start full-stack dev server (Express API + Vite SPA on http://localhost:3000)
npm run dev
```

### Production Build & Start

```bash
npm run build   # Builds frontend + PWA into dist/
npm start       # Serves API + built dist/ via Node 22 native TypeScript (port 3000)
```

### Verification & Quality Checks

```bash
npm run lint        # TypeScript check (tsc --noEmit)
npm run lint:rules  # Validate firestore.rules with @firebase/eslint-plugin-security-rules
npm run verify      # Full automated suite (50 templates, fuzz, security PoCs, 200-user AI load)
```

## Architecture & Project Map

- `src/` — React 19 + TypeScript + Tailwind CSS v4 + Zustand SPA (`CreateResumePage`, `BuilderPage`, `BuilderDesignPanel`, `ResumePreview`, `AdminDashboardPage`, `exportResume`).
- `server.ts` & `server/` — Express API server (`aiGateway.ts`, `adminRoutes.ts`, `platformStore.ts`, `billingService.ts`, `profileImporters.ts`, `security.ts`). Supports `RESUMCRAFT_NO_LISTEN=1` for isolated testing.
- `firebase-applet-config.json` & `firestore.rules` — Firebase Auth + Firestore rules and `firebase-blueprint.json` schema.
- `workers/api/` & `supabase/migrations/` — Production Cloudflare Workers API edge mirror and PostgreSQL migrations.
- `docs/` — Setup & API integration guides (`PRODUCTION_SETUP_GUIDE.md`, `ANDROID_API_CONTRACT.md`).
- `CODEBASE_GUIDE.md` — Compact module directory map for developers and AI coding agents.
- `IMPLEMENTATION_CHECKLIST.md` — Production cutover checklist (Supabase, Cloudflare, Razorpay, Admin TOTP).
