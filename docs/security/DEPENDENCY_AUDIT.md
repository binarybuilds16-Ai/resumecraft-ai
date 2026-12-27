# ResumeCraft AI — Dependency & Supply-Chain Audit

> **Audit Date:** December 27, 2026  
> **Installed Graph:** 761 npm packages (`npm ci --no-audit --no-fund`)  
> **SBOM Tool Note:** CycloneDX / OSV-Scanner / Trivy were not preinstalled in this VM; dependency data below is sourced directly from `package.json`, `package-lock.json`, `workers/api/package.json`, `npm ci`, and `npm audit`.

---

## 1. Vulnerability Findings (`npm audit`)

Total reported: **4 moderate severity vulnerabilities** (0 critical, 0 high, 0 low).

| Package | Vulnerable Range | Severity | Advisories | Dependency Path | Fix Status |
|---|---|---|---|---|---|
| `glob` | `9.0.0 – 13.0.7` | Moderate | `GHSA-3g3m-2fjr-6pw4` (AbortSignal cancellation bypass allows post-timeout filesystem traversal) | `vite-plugin-pwa@2.0.0` → `workbox-build >=7.4.0` → `glob@11.1.0` | `npm audit fix --force` proposes **downgrading** `vite-plugin-pwa` to `1.1.0` (breaking change — **do not run blindly**) |
| `minimatch` | `7.0.0 – 11.0.7` | Moderate | `GHSA-g3hv-75wg-m249` (DoS via globparts amplification), `GHSA-c859-jr93-m5j4` (`minimatch.escape()` mismatch) | `vite-plugin-pwa` → `workbox-build` → `glob` → `minimatch` | Track upstream `workbox-build` / `vite-plugin-pwa` patch |

**Risk Assessment:** Both packages are **build-time PWA tooling** dependencies (not executed inside the browser runtime or Express API request path). Risk is low in production, moderate in untrusted build environments.

---

## 2. Engine, Deprecation & Install-Script Warnings

| Category | Observation | Impact / Action |
|---|---|---|
| **Node Engine Mismatch (`RC-024`)** | `package.json` specifies `"node": ">=22.18.0"`, while `@firebase/*` v13+ packages declare `"node": ">=24.12.0"` (CI runs Node 24; this VM ran Node `v22.23.5`). | Update `engines.node` to `>=24.12.0` to prevent subtle runtime incompatibilities. |
| **Deprecated Transitive Packages** | `node-domexception@1.0.0`, `glob@11.1.0` | Monitor upstream dependency refreshes. |
| **Blocked Lifecycle Scripts** | npm blocked 4 postinstall scripts (`@firebase/util@1.15.4`, `esbuild@0.28.2`, `protobufjs@7.6.6`, `tesseract.js@7.0.0`). | `npm run lint` and `npm run build` still succeeded cleanly. Review scripts before explicitly allowlisting in CI if needed. |
| **Cutting-Edge Versions** | `typescript ^7.0.2`, `vite ^8.3.0`, `@google/genai ^3.9.0`, `firebase ^13.5.0`, `eslint ^10.16.0`, `zod ^4.6.7` | Keep careful peer-compatibility testing during upgrades; note scoped override `@rolldown/plugin-babel` → `@babel/plugin-transform-runtime ^7.29.0`. |

---

## 3. Lockfiles & Separate Sub-Projects (`RC-025`)

- **Dual root lockfiles:** Both `package-lock.json` and `bun.lock` are committed at repo root, while CI uses `npm ci`. Remove or explicitly synchronize `bun.lock` to prevent supply-chain drift.
- **Missing Worker lockfile:** `workers/api/package.json` (`@cloudflare/workers-types`, `typescript`, `wrangler`) has **no** committed `package-lock.json`, and CI never installs or typechecks `workers/api/`. Add a lockfile and CI job if Cloudflare Workers remains a target.

---

## 4. Direct Dependency Inventory (SBOM Summary)

### Runtime (`dependencies`)
- **UI & State:** `react`, `react-dom`, `react-router-dom`, `zustand`, `motion`, `lucide-react`, `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`
- **Backend / Validation:** `express`, `zod`, `dotenv`, `@google/genai`
- **Identity & Data:** `firebase`
- **Documents & OCR:** `@react-pdf/renderer`, `docx`, `mammoth`, `pdfjs-dist`, `tesseract.js`
- **Build/Lint packages misplaced in `dependencies`:** `@tailwindcss/vite`, `@vitejs/plugin-react`, `vite`, `eslint`, `@firebase/eslint-plugin-security-rules` (consider moving these to `devDependencies` so production-only installs stay lean and smaller).

### Development (`devDependencies`)
- `@types/express`, `@types/node`, `@types/react`, `@types/react-dom`, `tailwindcss`, `tsx`, `typescript`, `vite-plugin-pwa`

---

## 5. CI/CD Action Supply-Chain Risks (`RC-016`)

| Workflow | Current Reference | Issue |
|---|---|---|
| `ci.yml` | `actions/checkout@v4`, `actions/setup-node@v4`, `npm audit --audit-level=high \|\| true` | Mutable tags, missing `permissions:`, audit failure silently ignored |
| `deploy-staging.yml` | `actions/checkout@v4`, `actions/setup-node@v4`, `cloudflare/wrangler-action@v3` | Mutable tags, missing `permissions:` |
| `deploy-production.yml` | Same + `supabase/setup-cli@v1` with `version: latest` | Mutable tags, unpinned CLI version, skips `lint:rules`/`verify`/secret scan |
| `android-release.yml` | `actions/checkout@v4`, `actions/setup-java@v4`, `r0adkll/upload-google-play@v1` | Mutable tags, missing `permissions:`, keystore secret interpolated in shell `echo` (pass via env var instead) |

---

## 6. Software & Font License Notes

- **Font licenses:** `public/font-licenses.txt` includes SIL Open Font License 1.1 notices and upstream links for Google Fonts loaded by the app. System fallback fonts (`Calibri`, `Trebuchet MS`, `Georgia`, `Times New Roman`, `Garamond`) are referenced by name only; no proprietary font binaries are bundled in the repo.
- **Icons:** `lucide-react` uses ISC license.
- **Custom artwork:** Verify ownership/provenance records for logos, icons, and watermark artwork (`public/icon.svg`, `public/pwa-*.png`, `public/favicon.ico`).
- **Automated license audit:** Run `npx license-checker --summary` or generate a CycloneDX SBOM (`npx @cyclonedx/cyclonedx-npm --output-file sbom.json`) in CI before commercial launch.
