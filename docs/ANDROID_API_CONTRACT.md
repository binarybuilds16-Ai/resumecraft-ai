# ResumeCraft AI — Shared Backend API Contract (Web & Native Android)

Base URL (Production): `https://api.resumecraft.ai/api/v1`  
Base URL (Local Dev): `http://localhost:3000/api/v1`

This versioned contract is shared by the React Web App and the separate **Native Android (Kotlin + Jetpack Compose)** application (`com.binarybuilds.resumecraftai`).

---

## 1. Authentication & Security Headers

- **Bearer Token**: Send `Authorization: Bearer <Supabase_JWT_or_Firebase_ID_Token>` on authenticated calls.
- **Bot Protection (Guest AI)**: Send `X-Turnstile-Token: <token>` when `featureFlags.turnstileRequired === true`.
- **Content-Type**: `application/json`.
- **Client Device Tag**: Include `device: "android"` when invoking sync RPC `save_resume_with_revision`.

---

## 2. Public Remote Configuration & Force-Update Check

### `GET /api/v1/meta/config`
Called at Android app launch (cached locally for 5 minutes with offline fallback).

```json
{
  "ok": true,
  "config": {
    "version": {
      "webVersion": "2.0.0",
      "androidMinVersionCode": 1,
      "androidLatestVersionCode": 1,
      "androidMinVersionName": "1.0.0",
      "androidLatestVersionName": "1.0.0",
      "forceUpdateMessage": "A newer version of ResumeCraft AI is available.",
      "releaseNotes": "..."
    },
    "maintenance": {
      "enabled": false,
      "message": "...",
      "allowManualEditing": true
    },
    "featureFlags": {
      "aiEnabled": true,
      "multimodalImportEnabled": true,
      "voiceInputEnabled": true,
      "ocrEnabled": true,
      "googlePlayBillingEnabled": false,
      "adsEnabled": false
    },
    "templateTiers": { "minimal": "free" },
    "pricingPacks": [],
    "quotas": { "guestDailyLimit": 3, "freeDailyLimit": 20, "proDailyLimit": 100 }
  }
}
```

**Android App Behavior**:
- If `BuildConfig.VERSION_CODE < version.androidMinVersionCode`, display a blocking Play Store update dialog with `forceUpdateMessage`.
- If `BuildConfig.VERSION_CODE < version.androidLatestVersionCode`, display a non-blocking update banner.
- If `maintenance.enabled === true`, display a top banner while keeping Room/local manual resume editing enabled.

---

## 3. Multi-Provider AI Gateway

### `GET /api/v1/ai/quota`
Returns daily/monthly usage, active plan, and AI credit wallet balance.

### `POST /api/v1/ai`
```json
{
  "action": "improveBullet | shortenBullet | fixGrammar | writeSummary | buildResumeDraft | matchJob | ocrDocumentImage",
  "text": "Candidate text...",
  "context": { "role": "Software Engineer" },
  "useCreditIfQuotaExceeded": true,
  "idempotencyKey": "android_req_uuid"
}
```
- Uses server-side provider failover (`Gemini → Groq → OpenRouter → Cloudflare AI`).
- Deducts 1 credit atomically **only** if daily quota is exhausted and `creditsBalance > 0`. Automatically refunds if upstream fails.

---

## 4. Wallet, Subscriptions & Google Play Billing

### `GET /api/v1/wallet`
Returns `{ ok, plan, adFree, wallet: { balance, lifetimePurchased, lifetimeSpent, ledger } }`.

### `POST /api/v1/billing/google-play/verify`
Called by the Android app immediately after Google Play Billing Library `BillingClient.launchBillingFlow` succeeds:
```json
{
  "productId": "resumecraft_pro_monthly",
  "purchaseToken": "<play_purchase_token>",
  "packageName": "com.binarybuilds.resumecraftai"
}
```
- Server verifies receipt with Google Play Developer API, grants Pro/Ad-Free or credits atomically via `adjust_ai_credits_atomic`, and returns synced entitlements.
- Never grant Pro or credits solely on client-side Play Billing callbacks.

### `POST /api/v1/billing/restore`
Synchronizes cross-platform purchases (web Razorpay + Android Play Billing) onto the signed-in account.

---

## 5. Offline-First Sync & Conflict Resolution (Kotlin / Room)

1. Store resumes locally in **Room** with columns `id`, `revision`, `dirty`, `updatedAt`.
2. On sync, call Supabase RPC `save_resume_with_revision(p_resume_id, p_expected_revision, ..., p_device = 'android')`.
3. If `conflict === true`, fetch the server version and prompt the user to keep local copy, keep server copy, or duplicate as a new resume — preventing silent data loss across Web and Android.

---

## 6. AdMob Policy Readiness (Android)

- Gate AdMob initialization behind `featureFlags.adsEnabled === true && !wallet.adFree && plan !== 'pro'`.
- Place banner ads strictly on non-editing screens (Dashboard list footer or Templates catalog). Never place ads inside resume forms, PDF preview, or export dialogs.
