# ResumeCraft AI — Production Infrastructure & Deployment Guide

Maintained by **Binary Builds** (`binarybuilds16@gmail.com`).  
Target architecture: **Cloudflare Pages** (frontend) + **Cloudflare Workers** (API) + **Supabase** (PostgreSQL, Auth, Storage) + **GitHub Actions** (CI/CD) + shared `/api/v1/*` backend for **Web & Native Android (Kotlin + Jetpack Compose)**.

---

## 1. Monthly Operating Cost Estimate (Initial ₹0 Launch Plan)

| Service | Tier | Free Allowance (Verify Latest Vendor Terms) | Est. Monthly Cost | When to Upgrade |
|---|---|---|---|---|
| **Cloudflare Pages** | Free | Unlimited static bandwidth, 500 builds/mo, global CDN | **₹0** | Only if >500 deploys/mo |
| **Cloudflare Workers** | Free | 100,000 requests/day, 10ms CPU/req | **₹0** | Paid $5/mo at >100k API reqs/day |
| **Cloudflare Workers AI** | Free | 10,000 Neurons/day included | **₹0** | Pay-as-you-go if fallback traffic grows |
| **Cloudflare Turnstile** | Free | Unlimited bot challenges | **₹0** | Free |
| **Supabase (DB + Auth + Storage)** | Free | 500 MB PostgreSQL, 50,000 MAU Auth, 1 GB Storage, 5 GB egress | **₹0** | Pro ($25/mo) near 400 MB DB or >50k MAU |
| **Google Gemini API (Primary)** | Free Tier | Free RPM/RPD caps (varies by model) | **₹0** | Paid billing only after revenue covers AI |
| **Groq / OpenRouter (Fallbacks)** | Free Tier | Rate-limited free tokens/requests per day | **₹0** | Optional paid tiers later |
| **GitHub Actions** | Free | 2,000 CI/CD minutes/mo (private), unlimited (public) | **₹0** | Rarely exceeded |
| **Razorpay** | Test Mode | Unlimited test transactions (no charges) | **₹0** | ~2% per live domestic txn when enabled |
| **Total Initial Launch Cost** | **Free** | **Supports 100–200 concurrent users with local OCR/exports & AI caps** | **₹0 / month** | Scale upgrades funded by Pro & Credits |

---

## 2. Local Development Setup

1. Clone your repository and install dependencies:
   ```bash
   bun install
   ```
2. Copy `.env.example` to `.env` and fill in at minimum `GEMINI_API_KEY`:
   ```bash
   cp .env.example .env
   ```
3. Start the full-stack dev server on port 3000:
   ```bash
   npm run dev
   ```
4. Verify TypeScript and production build:
   ```bash
   npm run lint
   npm run build
   ```
5. Run the automated production verification & 160-concurrent-user load test (uses simulated AI mode — spends ₹0):
   ```bash
   npx tsx scripts/verify-production.ts
   ```

---

## 3. Supabase Database, Auth & Storage Setup

1. Create a free project at [supabase.com](https://supabase.com).
2. In **SQL Editor** (or via `supabase db push`), run migrations in exact numerical order:
   - `supabase/migrations/001_initial_schema.sql` — tables, foreign keys, indexes, and automatic profile/wallet trigger.
   - `supabase/migrations/002_rls_and_storage.sql` — Row Level Security policies on all 17 tables + private `resume-documents` and `profile-photos` buckets.
   - `supabase/migrations/003_credit_wallet_rpcs.sql` — row-locked transactional `adjust_ai_credits_atomic` and optimistic-concurrency `save_resume_with_revision`.
3. In **Authentication → Providers**, enable:
   - **Email / Password** (turn ON **Confirm email**).
   - **Google OAuth** (add redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`).
4. Copy from **Project Settings → API**:
   - `Project URL` → `SUPABASE_URL` & `VITE_SUPABASE_URL`
   - `anon public key` → `VITE_SUPABASE_ANON_KEY`
   - `service_role key` → `SUPABASE_SERVICE_ROLE_KEY` (**SERVER/WORKER SECRET ONLY — NEVER put in frontend**)
   - `JWT Secret` → `SUPABASE_JWT_SECRET` (**SERVER/WORKER SECRET ONLY**)

---

## 4. Cloudflare Pages (Frontend) & Cloudflare Workers (API)

### Frontend (Cloudflare Pages)
1. Connect your GitHub repository to **Cloudflare Pages** (project name: `resumecraft-ai`).
2. Build command: `npm run build` · Build output directory: `dist`.
3. `public/_headers` automatically applies HSTS, `X-Frame-Options: DENY`, `nosniff`, and 1-year immutable caching for `/assets/*`.
4. `public/_redirects` handles SPA client-side routing (`/* /index.html 200`).
5. Add **public-only** build env vars in Cloudflare Pages: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_TURNSTILE_SITE_KEY`.

### Backend API (Cloudflare Workers)
1. Install Wrangler and deploy from `workers/api`:
   ```bash
   cd workers/api
   npx wrangler login
   npx wrangler secret put GEMINI_API_KEY
   npx wrangler secret put GROQ_API_KEY
   npx wrangler secret put OPENROUTER_API_KEY
   npx wrangler secret put SUPABASE_URL
   npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
   npx wrangler secret put SUPABASE_JWT_SECRET
   npx wrangler secret put TURNSTILE_SECRET_KEY
   npx wrangler secret put RAZORPAY_KEY_ID
   npx wrangler secret put RAZORPAY_KEY_SECRET
   npx wrangler secret put RAZORPAY_WEBHOOK_SECRET
   npx wrangler deploy
   ```
2. Route `api.yourdomain.com/*` (or `yourdomain.com/api/*`) to the `resumecraft-api` Worker.

---

## 5. Multi-Provider AI Gateway & Cost Safety

- **Priority order**: `Gemini (Primary)` → `Groq` → `OpenRouter` → `Cloudflare Workers AI`.
- **Smart model routing**: Simple edits (`fixGrammar`, `shortenBullet`) use lightweight `gemini-3.5-flash-lite` with minimal thinking; full generation (`buildResumeDraft`, `matchJob`, `ocrDocumentImage`) uses `gemini-4-hydrogen`.
- **Resilience**: Per-provider circuit breaker (trips open for 60s after 3 consecutive failures), request timeouts, bounded retries, SHA-256 12-hour response caching, in-flight request deduplication, concurrency cap (`maxConcurrentAi = 25`), and global daily cap (`globalDailyCap = 1500`).
- **Manual fallback**: Even if all AI providers are paused or exhausted, manual resume creation, editing, 50 templates, rule-based ATS checks, and PDF/DOCX/TXT/HTML exports remain 100% functional.

---

## 6. Admin Control Panel & MFA Setup (`/app/admin`)

1. Sign in with `binarybuilds16@gmail.com` (or any email listed in `ADMIN_EMAILS`).
2. Navigate to `/app/admin` (visible in the sidebar only for authorized admin email).
3. **Production TOTP MFA**: Generate a Base32 secret (20 random bytes), add it to Google Authenticator/Authy, and set `ADMIN_TOTP_SECRET` in server secrets.
4. All admin actions require both a cryptographically verified Bearer JWT **and** a short-lived signed `X-Admin-Session` token minted after 6-digit TOTP verification, and every mutation is logged in the immutable Audit Log.

---

## 7. Monetization: Razorpay (Test → Live) & AdSense

### Razorpay Test Mode (Safe Default)
1. Create a Razorpay account and switch to **Test Mode**.
2. Set `RAZORPAY_KEY_ID` (`rzp_test_...`), `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in server secrets.
3. Point Razorpay webhook to `POST /api/v1/billing/razorpay/webhook` for `payment.captured` and `refund.processed`.
4. Keep `livePaymentsEnabled = false` in Admin Panel until KYC is verified and you are ready to switch to `rzp_live_...` keys.

### Google AdSense (Disabled by Default)
1. Ads are completely disabled (`adsEnabled = false`) and render nothing by default.
2. Once approved by AdSense, open `/app/admin` → **Flags, Ads & Maint.**, paste your `ca-pub-...` Publisher ID and non-intrusive slot IDs, and toggle **Enable Google AdSense**.
3. Pro / Ad-Free accounts automatically hide all `AdSlot` components. Ads are never placed inside the resume editor, forms, or export dialogs.

---

## 8. GitHub CI/CD, Semantic Versioning & Rollback

### Required GitHub Repository Secrets
- `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`
- `STAGING_SUPABASE_URL`, `STAGING_SUPABASE_ANON_KEY`, `STAGING_TURNSTILE_SITE_KEY`
- `PROD_SUPABASE_URL`, `PROD_SUPABASE_ANON_KEY`, `PROD_TURNSTILE_SITE_KEY`, `SUPABASE_DB_URL`
- (When Android app is attached) `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`

### Release Flow
- Push to `staging` → runs `ci.yml` + `deploy-staging.yml`.
- Tag a semantic release `git tag v2.0.1 && git push origin v2.0.1` → triggers `deploy-production.yml`.

### Emergency Rollback Runbook
1. **Frontend rollback (<30s)**: Cloudflare Pages Dashboard → **Deployments** → select previous healthy deployment → **Rollback to this deployment**.
2. **API Worker rollback (<30s)**: `npx wrangler rollback` inside `workers/api`.
3. **Database safety**: Migrations are strictly additive (no destructive `DROP TABLE` in CI). Restore point-in-time or daily logical backup from Supabase Dashboard if needed.
4. **Incident kill-switch (<5s)**: Open `/app/admin` → toggle `aiEnabled = false` or enable **Maintenance Mode** (manual editing stays live).
