# ResumeCraft AI — Performance, Scalability & Cost Audit

> **Measurement Baseline Date:** December 27, 2026 (`npm run build`, Vite `v8.4.6` / rolldown, `npm run verify` simulated load).  
> **Post-Remediation Update (`RC-018`):** Excluded lazy `react-pdf.browser-*.js`, `pdf-*.js`, and `lib-*.js` chunks from initial precache and moved them to `runtimeCaching`. Initial PWA precache dropped from **64 entries / 4,339.21 KiB** to **61 entries / 2,373.04 KiB (-1,966.17 KiB / -45.3%)**.

---

## 1. Measured Production Build & Bundle Sizes

Total build time: **1.33s** baseline / **1.37s** post-remediation (`2,682` modules transformed).  
Baseline PWA precache: **64 entries / 4,339.21 KiB (~4.34 MiB)** → Post-remediation: **61 entries / 2,373.04 KiB (~2.32 MiB)**.

### Largest Emitted Chunks

| Asset | Raw Size | Gzip Size | Notes |
|---|---:|---:|---|
| `pdf.worker.min-*.mjs` | `1,271.91 kB` | N/A | Lazy `pdfjs-dist` worker (`.mjs`, excluded from SW precache) |
| `react-pdf.browser-*.js` | `1,262.88 kB` | `465.10 kB` | Lazy PDF export (`@react-pdf/renderer`), **currently precached** |
| `pdf-*.js` | `443.91 kB` | `133.28 kB` | Lazy PDF import (`pdfjs-dist`), **currently precached** |
| `vendor-firebase-firestore-*.js` | `419.75 kB` | `123.09 kB` | Firestore SDK |
| `lib-*.js` | `306.55 kB` | `94.16 kB` | Heavy doc parser (`mammoth` / `docx`), **currently precached** |
| `dist-*.js` | `263.61 kB` | `78.21 kB` | Shared dependency chunk |
| `vendor-react-*.js` | `205.59 kB` | `64.56 kB` | React 19 + React DOM |
| `index-*.js` | `164.33 kB` | `47.01 kB` | Main app shell |
| `vendor-motion-*.js` | `124.09 kB` | `40.42 kB` | `motion` animations |
| `vendor-firebase-auth-*.js` | `118.37 kB` | `35.10 kB` | Firebase Auth SDK |
| `index-*.css` | `77.32 kB` | `14.22 kB` | Tailwind CSS v4 |
| `BuilderPage-*.js` | `81.15 kB` | `18.91 kB` | Builder route chunk |

### Optimization Opportunities
1. **Trim PWA precache (`RC-018`):** Add `globIgnores: ['**/react-pdf.browser-*.js', '**/pdf-*.js', '**/lib-*.js']` in `vite.config.ts` and cache them at runtime on first export/import (`CacheFirst` / `StaleWhileRevalidate`). Expected initial precache reduction: **~2.0+ MiB (~46%+)**.
2. **Audit `vendor-motion`:** Verify `LazyMotion` with `domAnimation` is used if full feature bundle isn't required.
3. **Font loading:** Keep `Fraunces`, `Plus Jakarta Sans`, and `IBM Plex Mono` preconnected; 14 resume fonts already load lazily via `ensureResumeFontsLoaded()`.
4. **Image optimization:** Confirm `public/favicon.ico` (259 KB in git history) is trimmed or compressed for faster tab icon loading.

---

## 2. Simulated Local Load Test Baseline (`npm run verify`)

Executed against Express `createApiApp()` with `AI_SIMULATE_LOAD_TEST=1` (8ms simulated upstream delay; **not** a live network/LLM benchmark):

| Stage | Concurrency | Result | Elapsed | Throughput | Avg / p95 / Max |
|---|---:|---|---:|---:|---|
| Stage 1 | 50 | 50/50 OK | 14 ms | ~3,571 req/s | 13 ms / 13 ms / 13 ms |
| Stage 2 | 100 | 100/100 OK | 10 ms | ~10,000 req/s | 9 ms / 10 ms / 10 ms |
| Stage 3 | 200 | 200/200 OK | 11 ms | ~18,182 req/s | 10 ms / 11 ms / 11 ms |
| HTTP Burst | 150 | 150/150 OK | 176 ms | ~852 req/s | Full Express stack |
| ReDoS / CPU Guard | 140 KB input + 100 KB JD | Pass | 13 ms | <250 ms threshold | No catastrophic backtracking |

> **Important:** Real production latency is dominated by upstream AI providers (1–15s), Firestore/Supabase network RTT (20–300ms), and serverless cold starts. Use **k6** against a dedicated staging environment before launching high-traffic campaigns.

---

## 3. Scalability & Architecture Bottlenecks

| Bottleneck | Location | Impact | Recommendation |
|---|---|---|---|
| **Single-node memory/JSON store** | `server/platformStore.ts`, `rateBuckets`, `guestDailyUsage` (`RC-014`) | State diverges across horizontal instances / serverless cold starts | Move rate limits to Redis/Upstash or Cloudflare WAF/KV; move wallets/payments/audit logs to Supabase Postgres |
| **Unbounded in-memory `payments` & `users` maps** | `server/platformStore.ts` | Memory grows linearly on long-running Express nodes | Persist in Postgres with paginated admin queries |
| **Supabase `feedback_tickets` admin cap** | `server/supportStore.ts:46` (`limit=80`) | Only newest 80 tickets visible in Admin UI | Add cursor pagination + status filter |
| **Firestore deletion batch span** | Client deletion flow | Many versions/resumes require multiple sequential client batches | Consider server-side Cloud Function/Admin SDK deletion job at scale |
| **AI cache scoping** | `server/aiGateway.ts` (`RC-003`) | Scoping cache to `callerKey` reduces cross-user hit rate slightly | Expected trade-off for privacy; keep 12h TTL for same-user retries |

---

## 4. Cost Control Audit (₹0 Free-Tier Mode)

- **Strengths:** `AI_DAILY_QUOTA_GUEST` (3), `AI_DAILY_QUOTA_FREE` (20), `AI_GLOBAL_DAILY_CAP` (1,500), `AI_MAX_CONCURRENT` (25), 12h cache, in-flight deduplication, circuit breaker failover, and lightweight model routing (`LIGHTWEIGHT_ACTIONS`).
- **Risks to Close:**
  - `RC-002`: Turnstile bypass via dummy `Authorization` header allows automated guest AI spend.
  - `RC-003`: Cache hits & concurrent bursts bypass daily quota counters.
  - `RC-004`: Cloudflare Worker `/api/v1/ai` has no daily quota/credit enforcement yet.
  - `RC-018`: 4.34 MiB precache consumes unnecessary CDN egress bandwidth on every new visitor's device.
- **Provider Billing Alerts (Unverified):** Configure hard budget alerts/caps in Google Cloud (Firebase/Gemini), Vercel, Supabase, and Cloudflare dashboards.
