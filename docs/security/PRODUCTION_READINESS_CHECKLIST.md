# ResumeCraft AI — Production Readiness Checklist (Go / No-Go)

> **Current Recommendation:** **Conditional GO for Free/Guest Local Beta** · **NO-GO for Live Payments, Supabase Auth Cutover, or Cloudflare Worker Production Traffic** until blocking items below are checked.

---

## 1. Security & Access Control
- [ ] `RC-001` Hardcoded admin email removed from `supabase/migrations/001_initial_schema.sql`; `is_admin()` checks verified email.
- [ ] `RC-002` Turnstile check verifies Bearer token validity, not header presence.
- [ ] `RC-003` AI cache scoped to `callerKey`; quota/credit reserved atomically before upstream call.
- [ ] `RC-006` `ADMIN_SESSION_SECRET` fails closed in production (no fallback to `RAZORPAY_KEY_SECRET` or `GEMINI_API_KEY`).
- [ ] `RC-008` `verifySupabaseJwt()` validates `iss`, `iat`, `nbf`, and secret length.
- [ ] `RC-009` TOTP replay protection enabled; `ADMIN_TOTP_SECRET` configured via server env only.
- [ ] `RC-012` Full CSP (`default-src`, `connect-src`, `form-action`, `frame-src`) verified in staging with zero violations.
- [ ] `RC-013` `ADMIN_EMAILS` removed from `workers/api/wrangler.toml` `[vars]`.
- [x] Zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `new Function` sinks in frontend.
- [x] Production source maps disabled in `vite.config.ts`.
- [x] Guest workspace encrypted with AES-256-GCM + non-extractable IndexedDB key (`localVault.ts`).

## 2. Database, Storage & Persistence
- [x] `firestore.rules` passes `npm run lint:rules` (default deny, owner isolation, `email_verified`).
- [ ] `RC-017` `firestore.rules` enforces empty email/phone on published portfolios when toggles are `false`.
- [ ] Firebase emulator suite (`scripts/verify-firebase.mjs`) re-run after rule changes and passes.
- [ ] `RC-014` Production wallets, payments, plans, audit logs, and rate limits moved off ephemeral memory/JSON.
- [ ] `RC-031` `payment_transactions.amount_minor` migration added before multi-currency SQL cutover.
- [ ] Backup & point-in-time recovery (PITR) verified in Supabase/Firestore consoles (**unverified**).

## 3. Billing, Payments & Business Logic
- [ ] `RC-005` `refund.processed` webhook revokes Pro, `adFree`, and unspent credits idempotently.
- [ ] `RC-007` Dedicated `RAZORPAY_WEBHOOK_SECRET` configured; sandbox orders blocked when live/test keys set; upstream capture/amount verified.
- [ ] Staging end-to-end payment test completed (order → capture → duplicate webhook → refund).
- [x] `livePaymentsEnabled = false` and `adsEnabled = false` by default.
- [x] Server-authoritative 10-currency pricing verified in `npm run verify`.

## 4. AI Gateway & Grounding
- [ ] `RC-010` `guardrailWarning` surfaced on retry failure for `matchJob`, `generateCareerDoc`, `negotiateOffer`, and `buildResumeDraft`.
- [ ] `RC-011` Worker Gemini call moved from `?key=` query string to `x-goog-api-key` header.
- [ ] Provider API zero-training/retention policies reviewed; hard spending caps/alerts set in provider consoles.
- [x] Prompt delimiter sanitization (`<user_content>`) and multi-provider circuit-breaker failover verified (`20/20`).

## 5. CI/CD, Dependencies & Supply Chain
- [ ] `RC-016` Least-privilege `permissions:`, SHA-pinned actions, blocking `npm audit --audit-level=high`, and Gitleaks added to workflows.
- [ ] `RC-024` `package.json` `engines.node` bumped to `>=24.12.0`.
- [ ] `RC-025` Single canonical root lockfile + `workers/api/package-lock.json` committed (if using Worker).
- [ ] `RC-015` Upstream patch tracked for `glob` / `minimatch` (4 moderate build-time advisories).
- [x] No private credentials detected in 232 Git objects or `dist/` (`scripts/check-secrets.mjs`).

## 6. Cloud Infrastructure (Owner Verification Required — `RC-032`)
- [ ] Owned Firebase project configured (`VITE_FIREBASE_*`, `FIREBASE_PROJECT_ID`, `VITE_FIREBASE_DATABASE_ID`).
- [ ] GCP browser API key restricted by HTTPS HTTP referrer and required Firebase APIs only.
- [ ] Firebase Auth password policy set to ≥12 chars; authorized domains restricted.
- [ ] `APP_URL`, `ALLOWED_ORIGINS`, `TRUST_PROXY`, `TRUST_CF_HEADERS` verified for exact production topology.
- [ ] `npm run check:release` executed with real production env vars injected and passes.
- [ ] Active Supabase project restored/verified; support ticket creation survives cold start.
- [ ] `RC-030` Legacy unused `api/*.ts` files cleaned up after confirming `api/index.ts` path.

## 7. Privacy, Legal, Accessibility & Performance
- [ ] `RC-026` Legal operator name, address, Grievance Officer/DPO contact, retention schedule, and `VITE_SUPPORT_EMAIL` published.
- [ ] Refund, cancellation, renewal, and tax disclosures approved by counsel before enabling checkout.
- [ ] DPAs executed/accepted for all enabled third-party processors.
- [ ] `RC-018` PWA precache reduced from 4.34 MiB to <~1.2 MiB (exclude lazy export/import bundles).
- [ ] `axe-core` + Lighthouse + manual keyboard/screen-reader audit completed at 390px and 1366px.
- [ ] Native Android repo attached and MASVS/MASTG + Play Billing verification completed (before Play Store release).
