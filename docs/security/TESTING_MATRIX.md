# ResumeCraft AI — Testing, Fault & Edge-Case Matrix

---

## 1. Automated Verification Executed (December 27, 2026)

| Suite / Command | Result | Exact Evidence |
|---|---|---|
| `npm ci --no-audit --no-fund` | **PASS** (w/ warnings) | 761 packages installed; `EBADENGINE` (`@firebase/*` expects Node `>=24.12.0`, VM is `v22.23.5`); 4 install scripts blocked |
| `npm run lint` (`tsc --noEmit`) | **PASS** | Exit code 0, zero TypeScript errors |
| `npm run lint:rules` (`eslint firestore.rules`) | **PASS** | Exit code 0, zero Firestore rule lint errors |
| `npm run build` (`vite build`) | **PASS** | Built in 1.33s; 2,682 modules; PWA precache 64 entries (4,339.21 KiB) |
| `node scripts/check-secrets.mjs` | **PASS** (expected public refs) | 232 Git objects + `dist/` checked; only public Firebase config and test fixture flagged |
| `npm audit` | **4 Moderate** | `glob` & `minimatch` via `vite-plugin-pwa` / `workbox-build` |
| `npm run verify` (`tsx scripts/verify-production.ts`) | **PASS (20/20)** | All 20 automated checks passed (50/50 export parity, HTTP security PoCs, failover, wallet concurrency, ReDoS 13ms, 24 AI fuzz, 30 formatting fuzz, 10 currencies) |
| `npm run verify:support` | **NOT RUN (Missing local dep)** | Failed with `ERR_MODULE_NOT_FOUND` for `.cache/integration/node_modules/@electric-sql/pglite/dist/index.js` (isolated cache not installed in this VM) |
| Firebase Emulator (`scripts/verify-firebase.mjs`) | **NOT RUN** | Requires `.cache/integration` `firebase-tools` + Java 21 emulator run |
| `workers/api` typecheck (`tsc --noEmit`) | **NOT RUN** | `workers/api/node_modules` not installed and no lockfile committed (`RC-025`) |
| Playwright E2E / axe-core / Lighthouse | **NOT RUN** | Not executed in this audit pass |

---

## 2. Systematic Fault & Edge-Case Testing Matrix

| Scenario / Fault | Risk Area | Current Status | Required Test / Acceptance Criteria |
|---|---|---|---|
| Dummy `Authorization: Bearer invalid` with `turnstileRequired=true` | AI Abuse (`RC-002`) | **Fails (Gap)** | Must return `403 TURNSTILE_FAILED` |
| Two users send identical AI prompt | Privacy (`RC-003`) | **Fails (Gap)** | User B must NOT receive User A's cached response |
| 10 concurrent AI requests from guest (limit 3) | Quota Race (`RC-003`) | **Untested / Vulnerable** | Exactly 3 succeed, 7 return `429 QUOTA_EXCEEDED` |
| Razorpay `refund.processed` after `payment.captured` | Billing (`RC-005`) | **Fails (Gap)** | Must revoke `pro`, `adFree`, and unspent credits idempotently |
| Duplicate `payment.captured` webhook replay | Billing | Covered (Express) | Second delivery must return `200` with zero duplicate credits |
| Same TOTP code submitted twice in 30s window | Admin MFA (`RC-009`) | **Fails (Gap)** | Second attempt must be rejected |
| Supabase signup with former hardcoded admin email | Privilege Escalation (`RC-001`) | **Fails (Gap)** | Must insert `role = 'user'`; `is_admin()` returns `false` |
| Unverified Supabase email token on `/api/v1/wallet` | Auth (`RC-004`, `RC-008`) | Express: PASS / Worker: **FAIL** | Both must return `401` |
| Network drop mid-account deletion | Partial Transaction | Documented Limitation | UI warns of interrupted deletion; verify reconciliation script |
| Multiple browser tabs editing Guest Workspace | Stale State / Overwrite | Needs E2E test | Detect `storage` event or warn before overwriting newer revision |
| Corrupted / unreadable `localStorage` vault JSON | Data Loss | Covered (`localVault.ts`) | Throws error instead of silently wiping workspace |
| Restricted storage / private mode (IndexedDB blocked) | Persistence | Covered (Memory fallback) | Warns user to export before closing tab |
| Floating-point / zero-decimal currency rounding (JPY vs USD/INR) | Billing | Covered (`verify-production.ts`) | Verify minor units exact (`JPY 1200` = `1200`, `INR 499` = `49900`) |
| Oversized PDF / DOCX / malformed ZIP bomb | Client DoS | Partial (`fileParser.ts` 15MB) | Add page count limit + decompression cap test |
| Expired Firebase ID token during long edit session | Auth Expiry | Needs E2E test | Silent token refresh or prompt re-auth without losing unsaved edits |
| Repeated double-click on Create/Submit/Pay buttons | Duplicate Records | Needs E2E test | Disable submit while pending + enforce idempotency keys |
| Unknown `GET /api/v1/does-not-exist` in prod | Monitoring (`RC-027`) | **Fails (returns 200 HTML)** | Must return `404` JSON |
| AI provider outage / timeout | Resilience | Covered (`verify-production.ts`) | Fails over Gemini → Groq → OpenRouter → CF AI; manual edit works |

---

## 3. WCAG 2.2 AA Accessibility Matrix

| Criterion | Area | Status | Next Check |
|---|---|---|---|
| 1.1.1 Non-text Content | Images & icons | Partial (alt present) | Verify all decorative SVGs use `aria-hidden="true"` |
| 1.4.3 Contrast (Minimum) | Light & Dark theme | Partial (accent/danger improved) | Run automated `axe-core` across all routes in both themes |
| 2.1.1 Keyboard / 2.1.2 No Trap | Nav, menus, dialogs | Partial (Escape & focus return added) | Verify `@dnd-kit` drag-and-drop keyboard reordering |
| 2.4.7 Focus Visible / 2.4.11 Focus Not Obscured | Sticky header + builder | Implemented | Verify sticky chrome never obscures focused form input |
| 2.5.8 Target Size (24×24 CSS px) | Mobile 390px controls | Needs automated check | Audit icon buttons in builder toolbar & header |
| 2.3.3 / `prefers-reduced-motion` | `motion` animations | Needs verification | Confirm `MotionConfig reducedMotion="user"` wraps app |
| 3.3.1 / 3.3.3 Error Identification | Auth, Contact, Builder forms | Partial | Verify `aria-live="polite"` / `role="alert"` announcements |
| 3.3.8 Accessible Authentication | Login / Signup / MFA | Pass (standard email/Google/pasteable TOTP) | Ensure TOTP input allows paste and autocomplete |
| 4.1.2 Name, Role, Value | Custom toggles/tabs/dropdowns | Needs `axe-core` pass | Check TemplatePickerGrid filters & AdminDashboard tabs |

---

## 4. Security Standards Coverage Mapping

- **OWASP Top 10 (2021):** A01–A10 reviewed (gaps tracked in `VULNERABILITY_REGISTER.md`).
- **OWASP API Security Top 10 (2023):** API1–API10 reviewed; top actions are API2 (`RC-004`, `RC-008`), API4 (`RC-002`, `RC-003`, `RC-014`), API5 (`RC-001`), API6 (`RC-005`, `RC-007`).
- **OWASP ASVS v4.0 (Level 2 target):** Strong baseline on V1, V4, V5, V8, V12; remediate V2 (TOTP replay), V3 (session revocation), V7 (central logging), V14 (CSP & CI).
- **OWASP LLM Top 10:** LLM01, LLM02, LLM04, LLM05, LLM06, LLM09 reviewed.
- **OWASP MASVS / MASTG:** Deferred until native Android Kotlin/Compose repository is attached.
