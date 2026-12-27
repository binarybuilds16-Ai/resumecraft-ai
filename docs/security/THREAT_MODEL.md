# ResumeCraft AI — Threat Model (STRIDE)

> **Scope:** Web SPA, Guest Vault, Express/Vercel API, Cloudflare Workers Mirror, Firebase Auth/Firestore, Target Supabase PostgreSQL, AI Gateway, Billing, Public Portfolios, and Planned Android Client.

---

## 1. System Architecture & Trust Boundaries

```mermaid
flowchart LR
  subgraph Client["Untrusted Client Boundary"]
    Browser["Web Browser / PWA"]
    GuestVault["localStorage AES-256-GCM + IndexedDB Key"]
    Android["Planned Android App (not in repo)"]
  end

  subgraph Edge["Hosting & Edge Boundary"]
    Vercel["Vercel SPA + api/index.ts (Express)"]
    CFWorker["Cloudflare Worker (mirror, not primary)"]
  end

  subgraph Data["Data & Identity Boundary"]
    Firebase["Firebase Auth + Firestore (firestore.rules)"]
    Supabase["Supabase Postgres (support / target SQL)"]
  end

  subgraph External["Third-Party Providers"]
    AI["Gemini / Groq / OpenRouter / CF AI"]
    Razorpay["Razorpay API & Webhooks"]
    Turnstile["Cloudflare Turnstile"]
    Importers["GitHub / ORCID Public APIs"]
  end

  Browser --> GuestVault
  Browser --> Firebase
  Browser --> Vercel
  Android -.-> CFWorker
  Vercel --> Firebase
  Vercel --> Supabase
  Vercel --> AI
  Vercel --> Razorpay
  Vercel --> Turnstile
  Vercel --> Importers
  Razorpay -->|"HMAC-SHA256 Webhook"| Vercel
  CFWorker -.-> Supabase
  CFWorker -.-> AI
```

---

## 2. Crown-Jewel Assets

| Asset | Confidentiality | Integrity | Availability |
|---|---|---|---|
| User resumes, PII (name, email, phone, career history) | High | High | High |
| Authentication tokens & Admin MFA sessions | Critical | Critical | High |
| Provider API keys (`GEMINI_API_KEY`, `RAZORPAY_*`, `SUPABASE_*`) | Critical | Critical | High |
| Billing ledger, credit wallet balances & Pro entitlements | High | Critical | High |
| Public portfolio snapshots (`/p/:slug`) | Low (public by choice) | High | Medium |
| AI quota budgets & daily spend caps | Medium | High | High |

---

## 3. Threat Actors

1. **Unauthenticated internet attacker / bot:** Scrapes endpoints, abuses guest AI quotas, bypasses Turnstile, probes `/api/v1/admin/*`, enumerates portfolio slugs.
2. **Malicious authenticated user (low-privilege):** Attempts horizontal access (IDOR), privilege escalation to admin, Pro/watermark bypass, refund abuse, prompt injection, credit manipulation.
3. **Compromised third-party / upstream dependency:** Malicious npm package, compromised GitHub Action tag, or rogue AI output.
4. **Accidental operator misconfiguration:** Weak/missing env secrets, unverified Firebase key restrictions, stale `wrangler.toml` defaults, or applying unhardened SQL migrations.

---

## 4. STRIDE Threat Analysis

| Category | Key Threat Scenario | Current Control | Gap / Finding |
|---|---|---|---|
| **Spoofing** | Forged JWT or unverified email token used against API/DB | Firebase RS256 verification + `email_verified` in Express & Firestore rules | Worker HS256 & `server/security.ts` `iss` gaps (`RC-004`, `RC-008`); Supabase signup trigger (`RC-001`) |
| **Tampering** | Client alters resume price, plan, watermark, or frozen application | Server-authoritative pricing, Razorpay HMAC, Firestore field allowlists & `frozenResume` immutability | Refund webhook doesn't revoke entitlements (`RC-005`); payment capture not re-verified upstream (`RC-007`) |
| **Repudiation** | Admin changes flags/pricing/credits without audit trail | `platformStore.recordAudit()` records actor, action, target, IP hash | In-memory/JSON audit logs ephemeral on serverless (`RC-014`); needs persistent Supabase `audit_logs` |
| **Info Disclosure** | Cross-user resume/AI leakage or secret exposure | Owner-filtered Firestore rules, `redactForLog()`, `localVault.ts` AES-256-GCM | Global AI cache omits `callerKey` (`RC-003`); Gemini key in Worker URL (`RC-011`); plaintext offer calculator (`RC-021`); portfolio `showEmail` rule gap (`RC-017`) |
| **Denial of Service** | Bot floods `/api/v1/ai` to exhaust AI budget/free tier | Per-IP rate limits, `AI_GLOBAL_DAILY_CAP`, `AI_MAX_CONCURRENT`, payload size limits | Turnstile bypassed by dummy `Authorization` header (`RC-002`); per-instance memory rate limits (`RC-014`); AI quota race (`RC-003`) |
| **Elevation of Privilege** | Non-admin accesses `/api/v1/admin/*` or gains `role='admin'` | `ADMIN_EMAILS` allowlist + RFC 6238 TOTP MFA step-up session | Hardcoded email trigger in `001_initial_schema.sql` (`RC-001`); TOTP replay window (`RC-009`); signing key fallback (`RC-006`) |

---

## 5. AI-Specific Abuse Cases (OWASP LLM Top 10)

- **Prompt Injection (`LLM01`):** Candidate pastes adversarial instructions inside resume/JD text attempting to override JSON schema or leak system prompt. *Mitigation:* `sanitizePromptInput()` strips `<user_content>`/`<system_instructions>` tags and strict Zod schema parsing rejects non-conforming JSON. *Residual risk:* Semantic prompt injection can still degrade output quality or fabricate facts on actions without strict grounding fallback (`RC-010`).
- **Sensitive Information Disclosure (`LLM02`):** Global AI cache (`RC-003`) can return cached output across users.
- **Unbounded Consumption (`LLM04`):** Dummy `Authorization` header skips Turnstile (`RC-002`), concurrent requests race the quota check (`RC-003`), and serverless cold starts reset in-memory counters (`RC-014`).
- **Misinformation / Hallucination (`LLM09`):** Numeric grounding check reverts unsupported numbers on bullet actions, but does not warn/revert on 4 larger actions (`RC-010`).
- **Improper Output Handling (`LLM05`):** All AI outputs are rendered as React text nodes or escaped via `escapeHtml()` in HTML exports — no raw HTML execution sinks exist.

---

## 6. Key Residual Assumptions

- Hosted Firebase App Check is **not** currently integrated; API key restrictions in Google Cloud Console must be verified by the project owner.
- Native Android threat modeling (Keystore, ProGuard/R8, certificate pinning, exported intents, WebView) cannot be completed until the Kotlin/Compose repository is attached.
