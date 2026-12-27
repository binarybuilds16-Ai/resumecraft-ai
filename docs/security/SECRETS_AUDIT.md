# ResumeCraft AI — Secrets & Credential Exposure Audit

> **Policy:** No complete secret values, tokens, keys, or personal email addresses are reproduced in this report. All references are redacted.

---

## 1. Scan Scope & Methodology

1. **Automated pattern scan:** Executed `node scripts/check-secrets.mjs` against all **232 unique Git objects** reachable from local refs, root environment variable names, and the freshly built production **`dist/`** bundle.
2. **Tracked sensitive filename check:** `git ls-files` filtered for `.env*`, `*secret*`, `*key*`, `*cred*`, `*.jks`, `*.keystore`, `*.pem`, `*.p12`, `*.sqlite`, `*.db`, `*.backup`, `*.dump`, `*.map`.
3. **Manual code review:** Inspected `server/security.ts`, `server/billingService.ts`, `server/supportStore.ts`, `workers/api/src/index.ts`, `workers/api/wrangler.toml`, `src/services/firebase.ts`, `vite.config.ts`, and `.github/workflows/*.yml`.
4. **Source map check:** Confirmed `vite.config.ts` does not enable production source maps (`build.sourcemap` unset, defaults to `false`). No `.map` files exist in git or `dist/`.
5. **Android APK/artifact check:** Not applicable — no Android project or compiled APKs exist in this repository.

---

## 2. Automated Scan Results (Redacted)

| Location | Commit / Artifact | Pattern Class | Classification | Action |
|---|---|---|---|---|
| `firebase-applet-config.json` | `3e57d21a` (HEAD) | `googleClientOrKey` | **Public Client Config** (Firebase Web API Key — intentionally bundled in browser JS by design) | Restrict HTTP referrers & allowed APIs in GCP Console; migrate off exported AI Studio project (`aerobic-spider-5c43l`) |
| `dist/assets/Primitives-CcUkUE8G.js` | Built `dist/` | `googleClientOrKey` | **Same Public Firebase Web Config** compiled from fallback JSON | Same as above |
| `scripts/verify-production.ts` | `939fbf07`, `3e57d21a` | `assignment` | **False Positive / Test Fixture** (randomized in `3e57d21a`; historical commit `939fbf07` had fixed test strings) | No live credential; verify test strings were never reused anywhere |

### Confirmed Absent in Repository & Build
- No `.env` file tracked or present locally (only `.env.example`).
- No `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `CLOUDFLARE_AI_API_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SUPPORT_SECRET_KEY`, `SUPABASE_JWT_SECRET`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `TURNSTILE_SECRET_KEY`, or `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`.
- No RSA/EC private keys (`-----BEGIN ... PRIVATE KEY`), Android keystores (`.jks`), or service account JSON files.

---

## 3. Additional Secret Hygiene Findings

| Finding | Location | Severity | Details |
|---|---|---|---|
| Hardcoded operator email in `[vars]` | `workers/api/wrangler.toml:9` | Medium (`RC-013`) | `ADMIN_EMAILS = "b***@gmail.com"` committed in plaintext config; move to `wrangler secret put ADMIN_EMAILS`. |
| Hardcoded operator email in SQL trigger | `supabase/migrations/001_initial_schema.sql:254` | High (`RC-001`) | Grants `role = 'admin'` on matching email at signup; remove completely. |
| API key passed in URL query string | `workers/api/src/index.ts:364` | Medium (`RC-011`) | Gemini key sent via `?key=...` instead of `x-goog-api-key` header. |
| Secret reuse / fallback coupling | `server/security.ts:313–323` | Medium (`RC-006`) | `ADMIN_SESSION_SECRET` falls back to `RAZORPAY_KEY_SECRET` or `GEMINI_API_KEY`. |
| Webhook secret fallback coupling | `server/billingService.ts:18`, `workers/api/src/index.ts:1179` | Medium (`RC-007`) | `RAZORPAY_WEBHOOK_SECRET` falls back to `RAZORPAY_KEY_SECRET`. |
| Browser storage review | `src/` | Low (`RC-021`, `RC-022`, `RC-023`) | Guest workspace is encrypted (AES-256-GCM + non-extractable IndexedDB key). Offer calculator uses plaintext `localStorage`; composer draft and `X-Admin-Session` use plaintext `sessionStorage`. |

---

## 4. Rotation & Revocation Recommendations

- **Immediate revocation required:** None confirmed from repository contents.
- **Recommended preventative hygiene:**
  1. In Google Cloud Console for project `aerobic-spider-5c43l` (or your replacement Firebase project), verify the browser API key is restricted to authorized HTTPS origins and only required Firebase APIs.
  2. Never place private credentials in any `VITE_*` variable (`scripts/check-release.mjs` enforces this check).
  3. Generate independent, cryptographically random secrets (≥32 bytes) for `ADMIN_SESSION_SECRET`, `ADMIN_TOTP_SECRET`, `SUPABASE_JWT_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`.
  4. Add **Gitleaks** (or TruffleHog) to GitHub Actions CI as a full-history secret check to complement the regex grep in `ci.yml`.
- **Historical exposure limitation:** Removing a secret from current files never erases git history, external forks, or CI logs. Re-scan any external mirrors or deployment logs separately if any credential was ever pasted into them.
