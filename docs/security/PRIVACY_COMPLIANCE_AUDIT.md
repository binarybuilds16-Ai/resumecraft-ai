# ResumeCraft AI — Privacy, Legal & Regulatory Readiness Audit

> **Disclaimer:** This is a technical privacy and readiness review, **not** legal advice. Confirm all applicable obligations, policies, operator disclosures, tax rules, and retention periods with qualified legal counsel in your target jurisdictions before public commercial launch.

---

## 1. Applicable Frameworks (Based on Product & Markets)

ResumeCraft AI targets **India** (primary base, `₹499/mo` INR pricing) and **global users** (10 currencies: INR, USD, EUR, GBP, CAD, AUD, SGD, AED, JPY, CHF), processing **personal data** (names, emails, phones, employment/education history, photos, job applications, support messages).

| Framework / Law | Applicability | Key Requirements to Confirm |
|---|---|---|
| **India DPDP Act 2023 & Rules** | **High** (India operator/users) | Clear notice, free/informed/unambiguous consent, withdrawal mechanism, Grievance Officer contact, breach notification, children (<18) verifiable parental consent (currently adult-only self-attestation), right to erasure/correction. |
| **EU GDPR / UK GDPR** | **High** (EUR/GBP pricing offered) | Lawful basis, Article 13/14 notices, processor DPAs, cross-border SCCs (US/global AI & cloud providers), DSR workflows (access/erasure/portability), cookie consent before non-essential telemetry. |
| **US State Privacy (CCPA/CPRA etc.)** | **Moderate** (USD pricing offered) | "Do Not Sell/Share" posture (ads currently off), deletion/access rights, clear notice at collection. |
| **Consumer Protection & E-Commerce Rules** | **High** (if paid plans enabled) | Operator identity/address, transparent total price/taxes/auto-renewal terms, clear refund/cancellation terms, no dark patterns. |
| **PCI DSS** | **Low (Delegated)** | Handled by Razorpay / Google Play Billing hosted checkout (never collect raw card numbers). |

---

## 2. 19-Point Privacy & Legal Readiness Checklist

| # | Requirement | Status | Evidence / Notes |
|---|---|---|---|
| 1 | Privacy policy | **Partial** | Present at `/privacy` (`src/pages/Policies.tsx`). Missing legal operator name, address, Grievance Officer/DPO contact, exact retention schedules, and finalized vendor region list (`RC-026`). |
| 2 | Terms and conditions | **Partial** | Present at `/terms`. Missing legal entity, governing law/jurisdiction, and dispute resolution details (`RC-026`). |
| 3 | Refund and cancellation policy | **Partial** | Present at `/refunds`. Appropriately avoids promising unapproved fixed deadlines; owner must finalize refund/cancellation window before enabling live payments. |
| 4 | Cookie policy | **Implemented** | Present at `/cookies`, accurately describes essential storage, optional usage counts, and external services. |
| 5 | Cookie consent & preference mgmt | **Implemented** | `CookieChoices` in `src/components/PrivacyControls.tsx`; optional telemetry requires opt-in and can be revoked at `/cookies`. |
| 6 | Unnecessary personal data collection | **Minor Gap** | UI removed `contactName` from support form, but API schema still accepts it (`RC-028`). `PortfolioStudioPage.tsx:51` defaults `showEmail` to `true` instead of `false` (`RC-017`). |
| 7 | Third-party SDKs and trackers | **Good (Minimal)** | No ad/analytics trackers active (`adsEnabled = false`). External requests: Firebase, Google Fonts, optional AI providers, GitHub/ORCID imports, Turnstile, Razorpay (when configured). |
| 8 | Dark patterns | **Pass** | No forced continuity, fake countdowns, or hidden unsubscribe traps found in reviewed pages. |
| 9 | Hidden charges | **Pass (Sandbox)** | 10-currency pricing derived server-side; live payments disabled (`livePaymentsEnabled = false`). Confirm GST/VAT/tax disclosure in staging checkout before launch. |
| 10 | Fake reviews / testimonials | **Pass** | No testimonial block present on `LandingPage`. |
| 11 | Unsupported / misleading claims | **Pass (Reviewed)** | Previously softened absolute claims per `docs/SECURITY_AND_PRIVACY.md`. Re-review any new marketing copy before launch. |
| 12 | Accessibility alt text | **Needs Ongoing Check** | Existing images include `alt` attributes per prior review; verify any newly added assets. |
| 13 | Colour contrast | **Partial** | Dark accent/danger buttons improved; full WCAG 2.2 AA contrast audit across all 50 templates & pages not yet automated (`TESTING_MATRIX.md`). |
| 14 | Keyboard navigation | **Partial** | Skip links, focus indicators, Escape handling, and dialog focus management implemented; full NVDA/VoiceOver/TalkBack audit pending. |
| 15 | Accurate business & contact details | **Pending Owner Input** | `VITE_SUPPORT_EMAIL` unset locally; no legal entity/address/Grievance Officer supplied (`RC-026`). |
| 16 | Children's privacy & parental consent | **Interim Only** | Adult-only (18+) self-attestation in `sessionStorage` (`rc_adult_v1`). Does **not** constitute age verification or verifiable parental consent. Keep reporting/removal easy via `/contact?request=deletion`. |
| 17 | Marketing email unsubscribe | **N/A (No Marketing Mail)** | Only transactional Firebase auth emails exist. Before adding marketing emails, implement opt-in, one-click unsubscribe, and suppression lists. |
| 18 | Font, image, icon & software licensing | **Partial** | `public/font-licenses.txt` covers 12 Google Fonts (SIL OFL 1.1); Lucide is ISC. Verify written ownership/provenance for custom brand artwork & watermark assets. |
| 19 | Personal data deletion request | **Implemented (w/ Caveat)** | Self-service deletion in Settings + `/contact?request=deletion`. Deletion spans multiple Firestore batches and Auth (network failure can leave partial records; support tickets/billing/backups handled separately). |

---

## 3. Personal Data Inventory & Processing Purposes

| Data Category | Examples | Storage | Purpose | Retention / Deletion |
|---|---|---|---|---|
| Account Identity | Email, UID, display name | Firebase Auth & Firestore `/users/{uid}` | Authentication, sync | Until account deletion |
| Resume & Career Content | Work history, education, skills, photos, claims, applications | Firestore `/users/{uid}/*` or Guest `localVault` (AES-256-GCM) | Resume builder & exports | Until user deletes resume/account or clears browser storage |
| Offer Negotiation Inputs | Current/target comp, competing offer | Plaintext `localStorage` (`RC-021`) | Local calculator | Until user clears browser storage |
| AI Prompts & Attachments | Draft text, JD text, scanned images | Transmitted to AI providers; cached 12h in server memory (`RC-003`) | AI drafting/OCR/matching | Memory cache TTL 12h; external provider policies vary |
| Public Portfolios | Published resume snapshot | Firestore `/portfolios/{slug}` | Public recruiter link | While `published == true` (copies may persist externally) |
| Support Tickets | Email, category, subject, message | Supabase `feedback_tickets` (when configured) | Support/refund/privacy requests | Define retention schedule (`RC-026`) |
| Payment Records | Order ID, payment ID, amount, currency | `.runtime-state/` (dev) / Supabase (target) | Fulfillment & accounting | Statutory tax/accounting period (confirm with counsel) |
| Security & Operational Logs | Hashed IP, action, status, error code | `platformStore` (PII-redacted) | Abuse prevention, debugging | Define log retention schedule |

---

## 4. Cross-Border Data Transfers & Sub-Processors

When enabled, data may cross international borders depending on provider regions:
- **Google LLC** (Firebase Auth, Firestore, Google Fonts, Gemini API)
- **Groq / OpenRouter / Cloudflare** (AI fallbacks, Turnstile, optional Workers/Pages hosting)
- **Vercel Inc.** (Active SPA & Express API hosting)
- **Supabase Inc.** (Optional support ticket & target SQL database)
- **Razorpay** (Payments — India/global)
- **GitHub / ORCID** (User-initiated public profile import)
- **Browser Speech API vendor** (User-initiated voice dictation)

**Legal Action Required:** Execute/accept Data Processing Agreements (DPAs) and verify zero-training/retention settings on every AI provider API tier before processing live user resumes.
