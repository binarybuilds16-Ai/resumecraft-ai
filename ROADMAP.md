# ResumeCraft AI — Prioritized Roadmap

## Phase 1 — Stabilize Local & Independent Ownership (Immediate, ₹0)
1. **Owner-controlled environment setup**: Configure local `.env` with a free-tier `GEMINI_API_KEY` (and optional `GROQ_API_KEY`) to test live AI drafting, bullet tailoring, and OCR Vision.
2. **Migrate off AI Studio Firebase project**: Provision an owner-controlled Firebase project (or skip directly to Supabase Auth + PostgreSQL) so `firebase-applet-config.json` no longer points at `aerobic-spider-5c43l`.
3. **Complete ESLint coverage**: Currently `eslint.config.mjs` only lints `firestore.rules`. Add TypeScript/React lint rules (`eslint-plugin-react-hooks`, `typescript-eslint`) incrementally without breaking builds.
4. **Automated UI & E2E smoke tests**: Add Playwright smoke tests covering `/`, `/create` (manual + paste), `/app/resumes/:id` editing, template switching, PDF/DOCX export, and mobile navigation.

## Phase 2 — Production Cutover on Free Tiers (Short Term, ₹0/mo)
1. **Supabase cutover**:
   - Create free Supabase project and run additive migrations `001`–`003`.
   - Build a unified client data adapter switching between Firestore and Supabase when `VITE_SUPABASE_URL` is set.
   - Add public portfolio RLS policy / endpoint and `applications` / `claims` / `portfolios` tables if replacing Firestore completely.
2. **Cloudflare Worker parity (`workers/api`)**:
   - Align GitHub & ORCID importer response schema with `server/profileImporters.ts`.
   - Wire Razorpay webhook fulfillment (`payment.captured`, `refund.processed`) to Supabase `adjust_ai_credits_atomic` RPC and subscription table.
   - Replace in-memory edge rate limiter with Cloudflare KV/Durable Object (optional when traffic grows).
   - Set exact `ALLOWED_ORIGINS` for production domain and Cloudflare Pages URL.
3. **Admin MFA hardening**: Set persistent `ADMIN_TOTP_SECRET` and `ADMIN_SESSION_SECRET` in production secrets and enroll Authenticator app.
4. **Razorpay Test Mode E2E**: Add `rzp_test_...` keys and verify full checkout → HMAC verify → webhook → Pro unlock → watermark-free export flow.

## Phase 3 — Growth & Reliability (Medium Term)
1. **Remove legacy/duplicate deployment targets**: Decide between Cloudflare Workers + Pages (recommended ₹0 stack) vs Vercel (`api/` + `vercel.json`) and remove unused mirror to prevent drift.
2. **Accessibility & mobile polish**: Audit keyboard focus traps in builder dialogs, contrast ratios across all 14 resume fonts, and bottom tab bar clearance on small Android viewports.
3. **Observability**: Add privacy-safe error aggregation & structured alerting without logging resume PII.
4. **Go-Live Monetization**: After KYC & testing, enable `livePaymentsEnabled` and (once approved) `adsEnabled`.

## Phase 4 — Scale & Native Android App (Long Term)
1. Initialize separate Kotlin + Jetpack Compose Android project targeting `/api/v1/*` per `docs/ANDROID_API_CONTRACT.md`.
2. Implement server-side Google Play Developer API receipt exchange (`verifyGooglePlayReceipt` currently returns `501`).
3. Upgrade Supabase/Cloudflare tiers only when Pro revenue covers infrastructure costs.
