# ResumeCraft AI — Dependency-Aware Remediation Plan

> Follow this sequence before executing broad architectural modifications or enabling paid/production cutovers.

---

## Phase 0 — Immediate Containment (Before Any Deployment / Cutover)
*Estimated effort: < 1 hour (config/ops + quick fixes)*

1. **Keep** `livePaymentsEnabled = false`, `adsEnabled = false`, and Supabase migrations **unapplied** until Phases 1–2 complete.
2. **Verify** explicit `ADMIN_EMAILS`, `ADMIN_SESSION_SECRET`, and `ADMIN_TOTP_SECRET` are set in production env vars (never rely on fallbacks).
3. **Verify** GCP API key HTTP referrer & API restrictions for `firebase-applet-config.json` (`aerobic-spider-5c43l`) or migrate to owner-controlled Firebase project (`RC-029`, `RC-032`).

---

## Phase 1 — High-Severity Security Fixes (Pre-Launch Blockers)
*Estimated effort: 1–2 days | Dependencies: None*

| Order | Finding | Action | Files | Complexity |
|---:|---|---|---|---:|
| 1 | `RC-001` | Remove hardcoded admin email from `handle_new_auth_user()`; require verified email in `is_admin()` | `supabase/migrations/001_initial_schema.sql`, `002_rls_and_storage.sql` | S |
| 2 | `RC-002` | Verify Bearer token before deciding whether to skip Turnstile on `/api/ai` & `/api/v1/ai` | `server.ts` | S |
| 3 | `RC-003` | Scope AI `cacheHash` to `callerKey`, reserve quota/credit atomically before upstream call (refund on failure) | `server/aiGateway.ts` | M |
| 4 | `RC-006` | Remove `ADMIN_SESSION_SECRET` fallback to `RAZORPAY_KEY_SECRET`/`GEMINI_API_KEY`; fail closed in prod | `server/security.ts` | S |
| 5 | `RC-008` | Validate `iss`, `iat`, `nbf`, and secret length in `verifySupabaseJwt()` | `server/security.ts` | S |
| 6 | `RC-009` | Add TOTP step replay protection (`lastUsedStep` per admin UID) | `server/security.ts` | S |
| 7 | `RC-005` | Implement idempotent entitlement & credit revocation on Razorpay `refund.processed` | `server/billingService.ts` | M |
| 8 | `RC-007` | Require dedicated `RAZORPAY_WEBHOOK_SECRET`, reject `order_sandbox_` when configured, verify capture/amount upstream | `server/billingService.ts` | M |
| 9 | `RC-010` | Surface `guardrailWarning` on retry grounding failures for `matchJob`, `generateCareerDoc`, `negotiateOffer`, `buildResumeDraft` | `server/ai/providers.ts` | M |

**Exit Criteria:** Add regression tests for each fix to `scripts/verify-production.ts`; `npm run lint`, `npm run build`, and `npm run verify` all pass.

---

## Phase 2 — Backend Architecture Decision & Parity Hardening
*Estimated effort: 2–4 days | Dependencies: Phase 1*

1. **Standardize hosting path** (recommended: keep Vercel + Express **OR** commit to Cloudflare Workers — avoid maintaining two divergent APIs).
   - If keeping **Cloudflare Workers**: fix `RC-004` (HS256 email verification/`iss`, production localhost CORS, feedback 503 on error, webhook pack/amount lookup, AI quotas/grounding), `RC-011` (`x-goog-api-key` header), `RC-013` (remove `ADMIN_EMAILS` from `wrangler.toml`), and `RC-025` (commit `workers/api/package-lock.json`).
   - If keeping **Vercel + Express**: remove legacy `api/ai.ts`, `api/health.ts`, `api/import/*.ts` (`RC-030`) and archive or disable Worker deploy workflows until needed.
2. **Persistence cutover (`RC-014`):** Before multi-instance or paid production, move rate limits to Upstash/Redis or edge WAF and persist wallets, payments, plans, and audit logs in Supabase PostgreSQL (adding `amount_minor` migration `RC-031`).
3. **Portfolio defense-in-depth (`RC-017`):** Enforce empty email/phone in `firestore.rules` when `published == true` and `showEmail == false` / `showPhone == false`; default `showEmail` to `false` in `PortfolioStudioPage.tsx`.
4. **Harden CSP (`RC-012`):** Roll out `default-src`, `connect-src`, `img-src`, `font-src`, `style-src`, `frame-src`, `form-action` in `Report-Only` on staging, verify zero violations, then enforce.
5. **Small Express & hygiene fixes:** `RC-019` (harden `isSafeExternalUrl`), `RC-021` (encrypt offer calculator via `localVault.ts`), `RC-023` (admin MFA logout/revocation), `RC-027` (404 JSON for unknown `/api/*`), `RC-028` (drop `contactName` from `feedbackCreateSchema`).

---

## Phase 3 — Supply Chain, CI/CD & Performance
*Estimated effort: 1 day | Dependencies: Phase 1–2*

1. **CI/CD Hardening (`RC-016`):** Add `permissions: { contents: read }`, pin GitHub Actions to commit SHAs, remove `|| true` on `npm audit`, add `lint:rules`, `verify`, secret scan (Gitleaks), and pin Supabase CLI version.
2. **Dependencies (`RC-015`, `RC-024`, `RC-025`):** Bump `engines.node` to `>=24.12.0`, remove unused `bun.lock` if npm is canonical, move build/lint tools (`vite`, `eslint`, etc.) to `devDependencies`, and monitor upstream `vite-plugin-pwa`/`workbox-build` fix for `glob`/`minimatch`.
3. **PWA Precache Trim (`RC-018`):** Exclude lazy PDF/DOCX/import chunks from precache and move to `runtimeCaching` (verify precache drops below ~1.2 MiB).
4. **Accessibility pass:** Run Playwright + `axe-core` at 390px and 1366px across light/dark modes, plus manual keyboard & screen-reader check.

---

## Phase 4 — Legal, Pre-Paid Launch & Future Android App
*Estimated effort: Ongoing / external*

1. Populate legal operator identity, address, Grievance Officer/DPO contact, retention schedule, and `VITE_SUPPORT_EMAIL` (`RC-026`) reviewed by counsel.
2. Execute processor DPAs and verify zero-training settings on all enabled AI providers.
3. Run staged payment end-to-end test (capture, duplicate webhook, refund revocation, localized currencies) before toggling `livePaymentsEnabled = true`.
4. When the native Android repository is attached, perform a full **OWASP MASVS / MASTG** audit (Keystore, exported components, deep links, WebView, network security config, Play Billing verification `501` implementation, Play Data Safety form).
