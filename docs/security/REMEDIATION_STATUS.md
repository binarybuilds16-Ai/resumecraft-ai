# ResumeCraft AI — Post-Remediation Status & Final Verdict

> **Updated:** December 27, 2026  
> **Production Readiness Verdict:** **CONDITIONALLY READY**  
> *(Safe for Free / Guest Beta on Vercel + Express + Firebase; **NO-GO** for live paid checkout, Cloudflare Worker cutover, or public commercial launch until owner cloud-console, persistence, and legal items below are verified.)*

---

## 1. Summary of Remediated Findings

| ID | Severity | Status | Fix Applied & Evidence |
|---|---|---|---|
| `RC-001` | High | **FIXED** | Removed hardcoded admin email from `supabase/migrations/001_initial_schema.sql`; updated `is_admin()` in `002_rls_and_storage.sql` to require `email_confirmed_at IS NOT NULL`; added additive `004_security_hardening.sql`. |
| `RC-002` | High | **FIXED & TESTED** | `server.ts` verifies Bearer token via `verifyBearerAuth()` before bypassing Turnstile. Regression test: dummy header returns `403`. |
| `RC-003` | High | **FIXED & TESTED** | `server/aiGateway.ts` scopes `cacheHash` to `callerKey` and reserves quota synchronously before upstream AI call (refunding on busy/error). Regression tests: guest race passes `3/8`, load stages enforce `maxConcurrentAi=60` (`60/100`, `60/200`). |
| `RC-004` | High | **PARTIALLY FIXED** | `workers/api/src/index.ts` now enforces verified email/`iss`/`role`/secret length for Supabase HS256, rejects `localhost` CORS in production, returns `503` on feedback DB error (UUID IDs), and drops `RAZORPAY_KEY_SECRET` fallback. *(Remaining before Worker cutover: add AI quota/grounding & webhook pack/amount lookup parity.)* |
| `RC-005` | High | **FIXED & TESTED** | `server/billingService.ts` revokes `pro`, `adFree`, and unspent credits idempotently on `refund.processed`. Regression test passed. |
| `RC-006` | Medium | **FIXED** | `server/security.ts` removes `ADMIN_SESSION_SECRET` fallback to `RAZORPAY_KEY_SECRET` / `GEMINI_API_KEY`; throws in production if unset. |
| `RC-007` | Medium | **PARTIALLY FIXED** | Dedicated `RAZORPAY_WEBHOOK_SECRET` required (no fallback) and `order_sandbox_*` rejected once credentials are set. *(Remaining before live payments: upstream capture/amount fetch from Razorpay API.)* |
| `RC-008` | Medium | **FIXED & TESTED** | `verifySupabaseJwt()` enforces `secret >= 32`, `iss`, `iat`, `nbf`. Regression test passed. |
| `RC-009` | Medium | **FIXED** | `verifyAdminTotpCode(code, adminUid)` tracks `lastUsedTotpStep` to block replay inside the ±1 drift window. |
| `RC-010` | Medium | **FIXED** | `server/ai/providers.ts` emits `guardrailWarning` on retry numeric grounding failures for `matchJob`, `generateCareerDoc`, `negotiateOffer`, and `buildResumeDraft`. |
| `RC-011` | Medium | **FIXED** | `workers/api/src/index.ts` sends Gemini key via `x-goog-api-key` header instead of URL query string. |
| `RC-013` | Medium | **FIXED** | Removed hardcoded `ADMIN_EMAILS` from `workers/api/wrangler.toml` `[vars]`. |
| `RC-016` | Medium | **FIXED** | Added `permissions: contents: read`, `lint:rules`, `verify`, `check-secrets.mjs`, blocking `npm audit --audit-level=high`, and env-var keystore handling across `.github/workflows/*.yml`. *(Remaining: pin GitHub Action commit SHAs.)* |
| `RC-017` | Medium | **FIXED** | `firestore.rules` (via `firestore-rules-author`) enforces empty `email`/`phone` on published portfolios when `showEmail`/`showPhone` are `false`; `PortfolioStudioPage.tsx` defaults `showEmail` to `false`. `npm run lint:rules` passes. |
| `RC-018` | Medium | **FIXED & MEASURED** | `vite.config.ts` excludes lazy `react-pdf.browser`, `pdf-`, and `lib-` chunks from initial precache and caches them at runtime. **Precache reduced from 4,339.21 KiB (64 entries) to 2,373.04 KiB (61 entries) — `-1,966.17 KiB (-45.3%)`!** |
| `RC-019` | Low | **FIXED & TESTED** | `isSafeExternalUrl()` blocks `::ffff:*`, `metadata.google.internal`, `metadata.goog`, hex and decimal IPv4 encodings. Regression test passed. |
| `RC-023` | Low | **FIXED & TESTED** | Added `jti` claim, `revokeAdminMfaSessionToken()`, and `POST /api/v1/admin/mfa/logout`. Regression test passed. |
| `RC-024` | Low | **FIXED** | Updated `package.json` `engines.node` to `>=24.12.0`. |
| `RC-027` | Info | **FIXED** | Express production fallback returns `404 { ok: false, code: 'NOT_FOUND' }` for unmatched `/api/*` before SPA catch-all. |
| `RC-028` | Info | **FIXED** | Removed `contactName` from `feedbackCreateSchema` and handler in `server.ts`. |
| `RC-031` | Info | **FIXED** | Added `payment_transactions.amount_minor BIGINT` in additive migration `supabase/migrations/004_security_hardening.sql`. |

---

## 2. Final Verification Evidence

| Check | Result | Notes |
|---|---|---|
| `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| `npm run lint:rules` (`eslint firestore.rules`) | **PASS** | 0 errors |
| `npm run build` (`vite build`) | **PASS** | Built in `1.37s`; precache `61` entries / **`2,373.04 KiB`** (**-45.3%** vs baseline `4,339.21 KiB`) |
| `node scripts/check-secrets.mjs` | **PASS** | 242 Git objects + `dist/` checked; only expected public Firebase config & test fixture |
| `npm run verify` | **PASS (21/21)** | All 20 baseline tests + new `RC-002/003/005/008/019/023` regression test suite passed |
| `npm run verify:support` | **Not Run** | Optional `.cache/integration` `@electric-sql/pglite` not installed in this VM |
| `npm audit` | **4 Moderate** | `glob` / `minimatch` build-time deps via `vite-plugin-pwa` (no `--force` downgrade applied) |

---

## 3. Remaining Open Items & Manual Owner Actions

1. **Before Live Payments (`RC-007`, `RC-014`, `RC-026`):**
   - Persist wallets, payments, plans, audit logs, and rate limits in Supabase PostgreSQL / Redis (instead of `.runtime-state/` / process memory).
   - Add upstream Razorpay `GET /v1/payments/{id}` capture & amount verification.
   - Populate legal entity name, address, Grievance Officer/DPO contact, `VITE_SUPPORT_EMAIL`, refund/cancellation terms, and DPAs reviewed by counsel.
2. **Before Cloudflare Worker Production Cutover (`RC-004`, `RC-025`):**
   - Complete AI quota/grounding and webhook pack/amount lookup parity in `workers/api/src/index.ts`.
   - Commit `workers/api/package-lock.json` and run `tsc --noEmit` in CI.
3. **Hardening Backlog (`RC-012`, `RC-015`, `RC-016`, `RC-021`, `RC-029`, `RC-032`):**
   - Roll out stricter CSP directives (`default-src`, `connect-src`, `frame-src`, `form-action`) in `Report-Only` first on staging.
   - Pin GitHub Actions to commit SHAs in `.github/workflows/*.yml`.
   - Encrypt `OfferNegotiationPage` values via `localVault.ts`.
   - Verify GCP API key restrictions, Firebase Auth ≥12-char password policy, Supabase backup/PITR, and `npm run check:release` with production env vars.
   - Attach native Android repository for OWASP MASVS/MASTG audit before Play Store release.
