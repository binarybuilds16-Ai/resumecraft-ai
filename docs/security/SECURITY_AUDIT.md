# ResumeCraft AI — Comprehensive Security, Privacy & Production Readiness Audit

> **Status:** Remediated baseline completed — see **[REMEDIATION_STATUS.md](./REMEDIATION_STATUS.md)** for applied fixes, before/after metrics (`4,339.21 KiB → 2,373.04 KiB` PWA precache, `21/21` verification passing), remaining open items, and the final **CONDITIONALLY READY** verdict.  
> **Audit Date:** December 27, 2026  
> **Repository:** `binarybuilds16-Ai/resumecraft-ai` (commit `3e57d21`, branch `main`)  
> **Audit Scope:** Full-stack web app, Express API (`server.ts`, `server/`), Vercel serverless wrapper (`api/index.ts`), Cloudflare Workers edge API (`workers/api/`), Firebase Auth & Firestore rules (`firestore.rules`), Supabase PostgreSQL migrations (`supabase/migrations/`), CI/CD workflows (`.github/workflows/`), dependencies, privacy/legal readiness, accessibility, performance, and Android API contract.  
> **Disclaimer:** This is an evidence-based defensive code, configuration, and local verification audit. It is **not** a legal opinion, a penetration test against live cloud infrastructure, or a guarantee that the application is completely free of vulnerabilities.

---

## 1. Executive Summary

ResumeCraft AI demonstrates **stronger-than-average foundational security engineering** for a modern AI-powered SaaS application:
- Default-deny `firestore.rules` with owner isolation, email-verification gating, and field allowlists.
- Strict Express CORS origin validation, security headers, body-size limits, Zod input validation, and structured PII-redacted logging.
- Prompt-injection boundary sanitization (`<user_content>`), numeric grounding checks, and circuit-breaker failover across AI providers.
- Client-side AES-256-GCM encryption for the Guest Workspace (`src/services/localVault.ts`) using a non-extractable IndexedDB `CryptoKey`.
- Zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `new Function` sinks found in `src/`, `public/`, or `index.html`.
- Clean `tsc --noEmit`, `eslint firestore.rules`, and `vite build` runs with no private provider keys detected in git history or build artifacts.

However, the audit uncovered **several High and Medium findings** — particularly across the **unreleased Supabase migrations**, the **Cloudflare Workers edge mirror (`workers/api/`)**, **Express AI gateway caching/Turnstile/quota enforcement**, **payment refund handling**, **CSP completeness**, and **CI/CD / supply-chain hygiene** — that **must** be remediated before enabling Supabase Auth, Cloudflare Workers cutover, or live payments.

### Finding Summary

| Severity | Confirmed | Suspected / Unverified Config | Total |
|---|---:|---:|---:|
| **Critical** | 0 | 0 | **0** |
| **High** | 5 | 0 | **5** |
| **Medium** | 11 | 2 | **13** |
| **Low** | 7 | 1 | **8** |
| **Informational** | 3 | 3 | **6** |
| **Total** | **26** | **6** | **32** |

> **No active private credential exposure** (API keys, private keys, service account JSON, live payment secrets) was found in the current working tree, `dist/` bundle, or the 232 unique Git objects scanned. Immediate containment actions therefore focus on **blocking privilege-escalation and bypass paths before production cutover** (see Section 5).

---

## 2. Automatically Detected Technology Stack & Architecture

| Layer | Technology | Notes |
|---|---|---|
| **Frontend SPA** | React 19.0.1, TypeScript 7.0.2, Vite 8.3.0 (rolldown), Tailwind CSS v4.3.3, Zustand 5.1.0, React Router 7.18.7, `motion`, `@dnd-kit`, `lucide-react` | PWA via `vite-plugin-pwa` 2.0.0 |
| **Client Document / OCR** | `pdfjs-dist` 6.5.438, `mammoth` 1.13.1, `tesseract.js` 7.0.0, `@react-pdf/renderer` 4.9.2, `docx` 9.16.2 | Runs client-side in browser |
| **Backend API (Primary)** | Express 4.21.2 (`server.ts`, `server/`), Zod 4.6.7, `dotenv` 17.2.3 | Also mounted by Vercel via `api/index.ts` |
| **Edge API Mirror** | Cloudflare Workers (`workers/api/src/index.ts`, `wrangler.toml`) | Separate implementation; has parity gaps vs `server/` |
| **Legacy Serverless** | `api/ai.ts`, `api/health.ts`, `api/import/github.ts`, `api/import/orcid.ts` | Superseded by `api/index.ts` rewrite in `vercel.json` |
| **Auth & Primary DB** | Firebase Auth + Cloud Firestore (`firestore.rules`) | Env-overridable; fallback `firebase-applet-config.json` (`aerobic-spider-5c43l`) |
| **Target SQL / Support DB** | Supabase PostgreSQL (`supabase/migrations/001–003`, `supabase/support-only.sql`) | Free project inactive; migrations ready, not applied |
| **AI Providers** | `@google/genai` (Gemini primary), Groq, OpenRouter, Cloudflare Workers AI | Multi-provider failover with circuit breaker |
| **Payments** | Razorpay (order/verify/webhook HMAC-SHA256) + Google Play Billing contract (501 stub) | Sandbox default; `livePaymentsEnabled = false` |
| **Bot Protection** | Cloudflare Turnstile | Optional; env-gated |
| **Mobile App** | **Not present in this repository** (API contract only in `docs/ANDROID_API_CONTRACT.md`) | `.github/workflows/android-release.yml` guards on `./android` |
| **CI/CD & Hosting** | GitHub Actions (`ci.yml`, `deploy-staging.yml`, `deploy-production.yml`, `android-release.yml`), Vercel (`vercel.json`), Cloudflare Pages (`public/_headers`, `public/_redirects`) | Dual deployment targets (Vercel active, Cloudflare configured) |

---

## 3. Application Component Inventory & Security Boundaries

| Component | Trust Boundary | Auth Requirement | Primary Data Handled |
|---|---|---|---|
| Public SPA (`/`, `/privacy`, `/terms`, `/cookies`, `/refunds`, `/contact`) | Untrusted browser | None | Static UI, contact ticket form |
| Public Portfolio (`/p/:slug`) | Untrusted browser | None (if `published == true`) | Publicly published resume snapshot |
| Guest Workspace (`localVault.ts`) | Untrusted browser | None (local only) | AES-256-GCM encrypted resume PII in `localStorage` |
| Authenticated App (`/app/*`) | Authenticated browser | Firebase Auth (email verified) | Resumes, versions, claims, job matches, applications |
| Express API (`/api/v1/*`) | Public Internet → Server | Optional on `/ai` & `/import/*`; Bearer + verified email on `/wallet`, `/billing/*`, `/me/access` | AI prompts, profile imports, billing, telemetry, feedback |
| Admin Control Plane (`/api/v1/admin/*`) | Public Internet → Server | Bearer + verified email + `ADMIN_EMAILS` + RFC 6238 TOTP `X-Admin-Session` | Runtime config, flags, quotas, users, tickets, logs |
| Razorpay Webhook (`/api/v1/billing/razorpay/webhook`) | Razorpay → Server | Raw-body HMAC-SHA256 signature | Payment capture & refund events |
| Cloudflare Worker (`workers/api/`) | Public Internet → Edge | Bearer JWT (Firebase RS256 / Supabase HS256) | Edge AI, imports, quota/wallet, Razorpay webhook |
| Firestore (`firestore.rules`) | Browser → Google Cloud | Firebase Auth + `email_verified == true` + `uid` owner check | All user workspace collections + `/portfolios/{slug}` |
| Supabase Postgres (`supabase/migrations/`) | Server/Edge/Browser → Postgres | `service_role` or RLS `auth.uid()` | Target SQL schema + support tickets |

---

## 4. Top High-Priority Findings (Quick Reference)

1. **`RC-001` (High)** — Pre-verification admin privilege escalation in `supabase/migrations/001_initial_schema.sql:254` (`handle_new_auth_user` grants `role = 'admin'` on hardcoded email match before email verification; `is_admin()` does not check confirmation).
2. **`RC-002` (High)** — Turnstile bot-protection bypass in `server.ts:210` (checks `!req.header('authorization')` presence instead of cryptographically valid bearer token).
3. **`RC-003` (High)** — Cross-user AI response cache leakage & quota bypass in `server/aiGateway.ts:141–168` (`cacheHash` is global across callers, omits `callerKey`, skips quota increment on cache hit, and suffers TOCTOU race condition under concurrent requests).
4. **`RC-004` (High)** — Cloudflare Worker auth & business-logic parity gaps in `workers/api/src/index.ts:104–121, 1160–1270, 1282–1338` (Supabase HS256 accepts unverified emails without `iss`/`role` checks; feedback returns `201` on swallowed DB failure; webhook hardcodes `p_delta: 100` without verifying `amount`/`currency`; no quotas or numeric grounding on `/api/v1/ai`).
5. **`RC-005` (High)** — Refund webhook does not revoke entitlements or credits in `server/billingService.ts:364–370` and `workers/api/src/index.ts:1257–1270` (`refund.processed` updates status only).

See [VULNERABILITY_REGISTER.md](./VULNERABILITY_REGISTER.md) for all 32 findings with full CWE/OWASP metadata, redacted evidence, root causes, and regression tests.

---

## 5. Immediate Containment Actions (Before Next Deployment or Cutover)

- **Do not** apply `supabase/migrations/001_initial_schema.sql` as-is in production until `handle_new_auth_user()` removes the hardcoded admin email and `is_admin()` requires verified email (`RC-001`).
- **Do not** route production traffic to `workers/api/` until parity fixes (`RC-004`, `RC-008`, `RC-011`, `RC-016`) are applied and `ADMIN_EMAILS` is removed from `workers/api/wrangler.toml` (`RC-014`).
- **Keep** `livePaymentsEnabled = false` and `adsEnabled = false` until refund revocation (`RC-005`), server-side order verification (`RC-007`), and legal business details (`RC-026`) are completed.
- **Keep** `ADMIN_SESSION_SECRET` and `ADMIN_TOTP_SECRET` explicitly configured as dedicated random secrets in deployment environments so signing never falls back to `RAZORPAY_KEY_SECRET` or `GEMINI_API_KEY` (`RC-006`).

---

## 6. Verification Executed vs. Unverified Scope

| Check | Status | Notes |
|---|---|---|
| `npm ci --no-audit --no-fund` | Executed (PASS) | 761 packages installed; `EBADENGINE` warning (`@firebase/*` wants Node `>=24.12.0`, VM has `v22.23.5`) |
| `npm run lint` (`tsc --noEmit`) | Executed (PASS) | 0 errors |
| `npm run lint:rules` (`eslint firestore.rules`) | Executed (PASS) | 0 errors |
| `npm run build` (`vite build`) | Executed (PASS) | Built in 1.33s; 64 precache entries (4,339.21 KiB) |
| `node scripts/check-secrets.mjs` | Executed (PASS w/ expected public refs) | Scanned 232 Git objects + `dist/`; only public Firebase config and test fixture flagged |
| `npm audit` | Executed (4 Moderate) | `glob` & `minimatch` via `vite-plugin-pwa` / `workbox-build` |
| Hosted Firebase / Supabase / Vercel / Cloudflare consoles | **Inaccessible** | Requires owner provider access; flagged in `PRODUCTION_READINESS_CHECKLIST.md` |
| Live penetration testing / load testing / ZAP / MobSF | **Not run** | Outside safe local scope; native Android repo not attached |
| Full assistive-technology screen reader testing | **Not run** | Requires manual NVDA/VoiceOver/TalkBack verification |

---

## 7. Security Audit Deliverable Index

- [VULNERABILITY_REGISTER.md](./VULNERABILITY_REGISTER.md) — Full finding register (`RC-001`–`RC-032`)
- [THREAT_MODEL.md](./THREAT_MODEL.md) — Architecture diagrams, STRIDE matrix & abuse cases
- [SECRETS_AUDIT.md](./SECRETS_AUDIT.md) — Secret scanning across code, git history & bundles
- [DEPENDENCY_AUDIT.md](./DEPENDENCY_AUDIT.md) — Supply-chain, `npm audit`, lockfiles & licenses
- [PRIVACY_COMPLIANCE_AUDIT.md](./PRIVACY_COMPLIANCE_AUDIT.md) — DPDP / GDPR / 19-point legal readiness
- [PERFORMANCE_AUDIT.md](./PERFORMANCE_AUDIT.md) — Bundle sizes, precache, scalability & cost audit
- [TESTING_MATRIX.md](./TESTING_MATRIX.md) — Automated checks, fault/edge-case & WCAG matrix
- [REMEDIATION_PLAN.md](./REMEDIATION_PLAN.md) — Dependency-aware phased implementation roadmap
- [PRODUCTION_READINESS_CHECKLIST.md](./PRODUCTION_READINESS_CHECKLIST.md) — Go/No-Go checklist
