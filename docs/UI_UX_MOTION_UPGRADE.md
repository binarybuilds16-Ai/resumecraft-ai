# ResumeCraft AI — UI/UX, Motion Graphics & Performance Upgrade

Date: 2026-12-27  
Scope: Committed & pushed to `origin/main` (owner approved)  
Operating budget: ₹0 (existing free/open-source stack only)

## 1. Library Evaluation & Selection

| Library | Status | Decision & Rationale |
|---|---|---|
| `motion` (`^12.23.24`) | Already installed | **Kept.** Provides GPU-composited `transform`/`opacity` animations, `whileInView`, `AnimatePresence`, `layoutId`, `useScroll`, `useSpring`, and `MotionConfig reducedMotion="user"`. |
| `lucide-react` (`^0.546.0`) | Already installed | **Kept.** Lightweight tree-shaken SVG icon set. |
| Native CSS + Inline SVG | Built-in | **Used.** Drives `.glass-nav.is-scrolled`, `.glass-app-bar.is-scrolled`, `.rc-hero-grid` dot texture, `.rc-tab-hidden` animation pausing, and the lazy-loaded 2D SVG workflow graphic (`ResumeFlowShowcase`). |
| `gsap` | Not installed | **Skipped.** Redundant alongside `motion`; avoids duplicate animation runtimes. |
| `lenis` | Not installed | **Skipped.** Native scrolling preserves fast mobile touch inertia and nested split-pane scrolling inside `BuilderPage`. |
| `lottie-web` / `rive` | Not installed | **Skipped.** No `.json`/`.riv` assets in repo; inline Motion + SVG renders crisply with zero buffering or asset fetch overhead. |
| `three` / `@react-three/fiber` | Not installed | **Skipped.** Adds ~600 kB+ bundle weight and WebGL overhead on low-powered phones. Replaced in the hero with CSS `perspective: 1100px` + spring `rotateX`/`rotateY` (`InteractiveTiltCard`). |

> **Skill Note:** No `ui-ux-pro-max` skill was present in the local skill catalog; no third-party install script was executed.

## 2. Changes Implemented (Zero Theme / Font Drift)

All locked colors (`--bg`, `--surface`, `--ink`, `--accent: #0F6B4F`), locked website fonts (`Fraunces`, `Plus Jakarta Sans`, `IBM Plex Mono`), `<BrandLogo isStatic />`, 50 resume templates, 14 resume fonts, 13 photo layouts, exports, watermarks, and Free/Pro logic were preserved untouched.

- **`src/index.css`**:
  - Added selective glassmorphism (`backdrop-filter: blur(12px) saturate(1.25)`) to `.glass-nav.is-scrolled` and `.glass-app-bar.is-scrolled`.
  - Added subtle `.rc-hero-grid` dot-grid texture for the landing hero section.
  - Added `html.rc-tab-hidden` rules to pause decorative marquee, skeleton shimmer, and pulse animations when the browser tab is hidden.
- **`src/components/motion/MotionPrimitives.tsx`**:
  - Added `ScrollProgressBar` — 2px GPU `scaleX` scroll indicator pinned at the top viewport edge (`useScroll` + `useSpring`), hidden under `prefers-reduced-motion`.
  - Added `InteractiveTiltCard` — CSS-perspective 3D tilt wrapper (`rotateX`/`rotateY` clamped to ±4°–4.5°), active only on hover-capable desktop pointers with motion enabled; flat static fallback on touch/reduced-motion.
  - Added `TabVisibilityGuard` — toggles `rc-tab-hidden` on `document.documentElement` via `visibilitychange`.
- **`src/components/motion/ResumeFlowShowcase.tsx`** *(new, lazy-loaded)*:
  - Lightweight 2D SVG + Motion interactive diagram illustrating **01 Capture → 02 Structure → 03 Export** with clickable step selector, animated progress beam, pulsing indicator dot, pause-on-hover/focus, tab-hidden check, and `prefers-reduced-motion` support.
- **`src/layouts/PublicLayout.tsx`**:
  - Mounted `<TabVisibilityGuard />` and `<ScrollProgressBar />`.
- **`src/pages/LandingPage.tsx`**:
  - Wrapped `HeroPreviewCard` in `<InteractiveTiltCard maxTilt={4}>`.
  - Applied `.rc-hero-grid` behind the hero section.
  - Mounted lazy-loaded `<ResumeFlowShowcase />` in `<Suspense>` with a skeleton fallback inside `#how-it-works`.

**Isolation Guarantee:** No 3D effects or decorative animations were added inside the resume editor (`BuilderPage`), dashboard, or exported PDF/DOCX/HTML/TXT documents.

## 3. Build & Precache Comparison

| Metric | Baseline (`db0f0a5`) | After Upgrade | Delta |
|---|---|---|---|
| Vite build time | `1.35s` | `1.42s` | `+0.07s` |
| `MotionPrimitives` chunk | — | `4.74 kB` (`2.03 kB` gzip) | new primitives |
| `ResumeFlowShowcase` chunk (lazy) | — | `7.84 kB` (`2.55 kB` gzip) | lazy-loaded |
| PWA precache entries | `61` | `63` | `+2` |
| PWA precache total | `2,376.77 KiB` | `2,397.64 KiB` | `+20.87 KiB` (`+0.88%`) |
| New runtime npm dependencies | `0` | `0` | `0` |

## 4. Verification Results

- `npm run lint` (`tsc --noEmit`): **PASS**
- `npm run lint:rules` (`eslint firestore.rules`): **PASS**
- `npm run build` (`vite build`): **PASS** (`1.42s`)
- `npm run verify` (`tsx scripts/verify-production.ts`): **PASS** (`21/21`)

## 5. Remaining Limitations

- Live Core Web Vitals (LCP/INP/CLS) and 60 FPS frame-timing benchmarks on physical mid-range mobile devices require measurement against the deployed Vercel preview URL after approval to push.
- No Lottie/Rive/WebGL assets were added (intentional to keep bundle lean and avoid buffering).
- No changes were pushed to GitHub or deployed.
