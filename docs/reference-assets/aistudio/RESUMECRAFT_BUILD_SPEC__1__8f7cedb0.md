# ResumeCraft AI — Build Spec (Basics)

Version 1.0 · December 2026
Use: place this file in the repo as `docs/BUILD_SPEC.md`. Tell the coding agent: *"Read docs/BUILD_SPEC.md fully. Build ONE milestone at a time from Section 17. Stop after each milestone and wait for my review."*

---

## 1. What we are building

**ResumeCraft AI** is an AI career-identity and resume platform. The user builds one verified career profile (the "Career Brain"), then generates tailored, ATS-safe resumes from it.

**Tagline:** Create Recruiter-Ready, ATS-Optimized Resumes with AI.
**Positioning:** Your career, understood once. Every application, tailored.

**Primary users:** students, freshers and early-career professionals. Specialist tracks later: Clinical Research, Regulatory Affairs, Software.

**The landing page is already designed** (reference: https://claude.ai/artifact/7RjjEPw5dBw7eHeXQhHcqs). Recreate it faithfully as the public home route, then build the app behind it.

### Non-negotiable product rules
1. AI may reword and organise user-provided facts. It must **never invent** employers, dates, metrics, skills or qualifications.
2. Anything AI infers is shown as a **suggestion** the user accepts or rejects.
3. Every AI edit is **reversible**; original text is always kept.
4. **No fake ATS score.** Show transparent, itemised "Resume Health" checks.
5. Exports must contain **real selectable text**.
6. Never call the AI model from the browser. All AI goes through a backend function.

---

## 2. Scope of this build ("basics")

### In scope
- Public site: landing, pricing section, legal pages, 404
- Auth: email/password, Google sign-in, password reset, guest mode (limited)
- Dashboard: create, rename, duplicate, delete, favourite resumes
- Resume builder: sections, live preview, autosave, undo/redo, drag-reorder
- 3 ATS-safe templates + template engine (tokens)
- Export: PDF (text-based), DOCX, print
- Resume Health check (rule-based, no AI needed)
- Basic import: PDF, DOCX, TXT with a review screen
- Basic AI actions via backend: improve bullet, write summary, fix grammar
- Basic job-description match (keyword-based first, AI-assisted second)
- Settings: profile, data export, delete account
- Basic Career Brain: list/edit/confirm "claims" extracted from imports

### Out of scope (later)
Voice, mock interviews, portfolio website generator, application tracker, LinkedIn/GitHub/URL import, recruiter portal, native apps, payments (use a placeholder "Upgrade" screen).

---

## 3. Tech stack and decisions

| Area | Choice | Note |
|---|---|---|
| Frontend | React 18, TypeScript (strict), Vite | |
| Styling | Tailwind CSS + shadcn/ui | Tokens in Section 5 |
| Animation | Framer Motion | Subtle only |
| State | Zustand | Small stores per module |
| Forms | React Hook Form + Zod | One schema per section |
| Routing | React Router v6 | Lazy-loaded routes |
| Backend | Firebase Auth, Firestore, Storage | |
| AI gateway | Firebase Cloud Functions (Node/TS) | Holds the Gemini key; enforces quota |
| AI model | Google Gemini (Flash tier) behind an `AIProvider` interface | Swappable |
| Parsing | pdfjs-dist, mammoth | Run in a Web Worker |
| OCR | tesseract.js | Later milestone; Web Worker only |
| PDF export | `@react-pdf/renderer` | **Not** jsPDF + html2canvas (image-based, fails ATS) |
| DOCX export | `docx` | |
| Drag & drop | dnd-kit | |
| Testing | Vitest, React Testing Library, Playwright (smoke) | |

**Rendering rule:** the on-screen preview and the PDF must come from the *same* template definition so they match. Build templates as data (tokens + section order) rendered by one component set.

---

## 4. Environment and setup

```
.env.local (never commit)
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_APP_ID=

functions/.env (server only)
GEMINI_API_KEY=
AI_DAILY_QUOTA_FREE=20
AI_DAILY_QUOTA_GUEST=3
```

Scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `emulators` (Firebase emulator suite for Auth, Firestore, Functions, Storage). Develop against emulators first.

---

## 5. Design system

**Look:** minimal, premium, calm. Ivory canvas, ink text, one emerald accent. Serif display headings, clean sans body. Lots of whitespace. Inspired by Linear, Notion, Stripe.

### 5.1 Tokens (CSS variables)

```css
:root {
  --bg: #FAFAF7;            /* page */
  --surface: #FFFFFF;       /* cards */
  --ink: #14161A;           /* text, primary button */
  --ink-hover: #2A2E36;
  --muted: #565B66;         /* secondary text (passes 4.5:1 on --bg) */
  --line: #E7E7E1;          /* borders */
  --line-strong: #CFD0C8;
  --accent: #0F6B4F;        /* emerald */
  --accent-soft: #E3F1EA;
  --accent-ink: #0B5A41;
  --warn-soft: #FBEFD5;
  --warn-ink: #7A4A00;
  --neutral-soft: #ECECE6;
  --neutral-ink: #3E424B;
  --danger: #B42318;
  --danger-soft: #FDECEA;
  --dark-bg: #14161A;
  --dark-surface: #1D2027;
  --dark-line: #2C3039;
  --dark-muted: #B9BCC4;
  --radius-card: 20px;
  --radius-pill: 999px;
  --radius-input: 12px;
}
```

Dark mode: map `--bg` → `#0E1013`, `--surface` → `--dark-surface`, `--ink` → `#F4F4EF`, `--line` → `--dark-line`, `--muted` → `--dark-muted`. Respect `prefers-color-scheme` and offer a toggle in Settings.

### 5.2 Typography
- Display / headings: **Fraunces** (weights 400–500), tight tracking (`-0.02em` to `-0.03em`)
- UI / body: **Inter** (400, 500, 600)
- Scale: 13 (eyebrow/caption), 15 (small), 16 (body), 18 (lead), 22, 32, 44, 68 (hero, `clamp`)
- Eyebrow labels: 13px, uppercase, 0.08em tracking, accent colour, weight 600

### 5.3 Core components (build once, reuse)
Button (primary ink pill, secondary outline pill, ghost, danger; min height 44–48px), Input, Textarea, Select, Checkbox, Switch, Card, Pill/Badge (green = confirmed/pass, amber = suggested/review, neutral = needs input), Tabs, Dialog, Drawer, Dropdown menu, Tooltip, Toast, Skeleton, EmptyState, ConfirmDialog, CommandPalette, ProgressBar, Stepper.

### 5.4 Rules
- Touch targets ≥ 44px. Visible focus ring (2px accent, 2px offset).
- No emoji as icons. Use `lucide-react` icons.
- No gradients washes or heavy shadows. Borders over shadows.
- Every page needs: loading skeleton, empty state, error state.
- Motion: 150–250ms ease-out; respect `prefers-reduced-motion`.
- WCAG 2.2 AA minimum.

---

## 6. Site map and routes

### Public
| Route | Page |
|---|---|
| `/` | Landing page (already designed) |
| `/pricing` | Pricing (same content as landing section, standalone) |
| `/templates` | Template gallery (3 templates, preview only) |
| `/login`, `/signup`, `/reset-password` | Auth |
| `/privacy`, `/terms`, `/contact` | Legal and contact |
| `*` | 404 |

### App (auth required; guests get limited access)
| Route | Page |
|---|---|
| `/app` | Dashboard |
| `/app/resumes/:id` | Builder (editor + live preview) |
| `/app/resumes/:id/health` | Resume Health report |
| `/app/resumes/:id/match` | Job description match |
| `/app/import` | Import wizard |
| `/app/brain` | Career Brain (claims list) |
| `/app/settings` | Account, appearance, data export, delete account |
| `/app/upgrade` | Placeholder upgrade screen |

Layout: persistent left sidebar on desktop (My Career, Create, Optimize, Settings), bottom tab bar or drawer on mobile. Top bar with search/command palette trigger and user menu.

---

## 7. Page specifications

### 7.1 Landing page
Sections in order: nav, hero (headline, sub, two CTAs, sample Career Brain preview + mock resume), audience strip, problem (3 cards), how it works (4 numbered steps), features (6 cards), "AI never invents" dark section (4 principles), Resume Health (sample checklist), templates (3 previews), pricing (Free and Pro with `[PRICE]` placeholders), FAQ (native `<details>`), final CTA, footer. CTAs go to `/signup`. Use SSR-friendly static content and proper meta tags, Open Graph tags and a sitemap for SEO.

### 7.2 Auth
- Email/password, Google, password reset, "Continue as guest".
- Zod validation, inline errors, password show/hide.
- Guest: one resume stored locally, export allowed, AI limited to the guest quota; prompt to sign up to save to cloud.
- Redirect unauthenticated users from `/app/*` to `/login` and return them after login.

### 7.3 Dashboard
- Grid of resume cards: thumbnail preview, title, template, last edited, favourite star, menu (rename, duplicate, delete).
- Primary actions: **New resume**, **Import resume**.
- Empty state with a clear first action. Search and sort (recent, name).
- Resume count shown against plan limits if any.

### 7.4 Builder (core screen)
Layout: left = section list + form, centre/right = live preview. On mobile: tabs "Edit" and "Preview".

Sections: Personal info, Summary, Experience, Education, Projects, Skills, Certifications, Achievements, Languages, Publications, Research, Internships, References, Custom.

Behaviour:
- Add, remove, drag-reorder sections and items; show/hide a section.
- Autosave (debounced ~800ms) with visible "Saved" status; works offline and syncs later.
- Undo/redo (Cmd/Ctrl+Z, Shift+Cmd/Ctrl+Z).
- Template picker and design controls: font, font size, accent colour, spacing, page limit (1 page, 2 pages, auto).
- Per-bullet AI actions: **Improve**, **Shorten**, **Fix grammar**. Result appears as a suggestion with Accept / Reject / Revert.
- Version history: snapshot on export and manual "Save version"; restore any version.
- Export menu: PDF, DOCX, Print.

### 7.5 Import wizard
1. Upload (PDF, DOCX, TXT; max 10 MB; validated type and size).
2. Parsing progress (Web Worker).
3. **Review screen:** side-by-side "What we found" vs "What will be saved". Each extracted item can be edited, accepted or removed. Low-confidence items are flagged amber.
4. Create resume and/or save claims to Career Brain.

Never save extracted data without the review step.

### 7.6 Resume Health
Rule-based checklist with Pass / Review / Fix status and a plain-language explanation and one-click fix where safe. Checks:
- Text is selectable and parsable
- Standard section headings used
- Contact details complete (name, email, phone, location)
- Consistent date formats; no overlapping or reversed dates
- Resume length vs page limit
- Bullets start with action verbs; list weak verbs found
- Repeated words and long sentences (readability)
- Section order sensible for the user's goal (fresher: education before experience)
- Empty sections or placeholder text left in

No single "ATS score". Show counts (e.g. "6 passed, 2 to review").

### 7.7 Job description match
- Paste job description text.
- Extract keywords and requirements; compare to resume content.
- Output: match percentage with a visible explanation of how it is calculated, matched keywords, missing keywords, suggested summary tweak.
- Missing keywords the user does not genuinely have are shown as **gaps**, never inserted automatically.
- "Create tailored version" duplicates the resume and applies only accepted suggestions.

### 7.8 Career Brain (basic)
List of claims grouped by type (role, education, project, skill, achievement, certification). Each shows source, confidence badge, status (confirmed / suggested / needs input). Actions: edit, confirm, delete, "use in resume".

### 7.9 Settings
Profile (name, email), appearance (light/dark/system), data export (JSON), delete account (confirm dialog; deletes Firestore and Storage data), AI usage today (used / limit).

---

## 8. Data models (TypeScript + Zod)

```ts
type Origin = 'user_stated' | 'extracted' | 'ai_suggested';
type Confidence = 'high' | 'medium' | 'low';
type ClaimStatus = 'unverified' | 'confirmed';

interface Claim {
  id: string;
  type: 'role' | 'education' | 'project' | 'skill' | 'achievement'
      | 'certification' | 'publication' | 'language' | 'other';
  data: Record<string, unknown>;      // structured fields per type
  sourceId?: string;                  // link to a Source
  sourceSnippet?: string;             // exact passage it came from
  origin: Origin;
  confidence: Confidence;
  status: ClaimStatus;
  linkedClaimIds: string[];
  createdAt: number; updatedAt: number;
}

interface Source {
  id: string; fileName: string; mimeType: string; storagePath: string;
  textHash: string; uploadedAt: number;
}

interface Resume {
  id: string; title: string; favourite: boolean;
  templateId: 'minimal' | 'fresher' | 'clinical';
  design: { font: string; fontSize: number; accent: string; spacing: 'compact'|'normal'|'relaxed'; pageLimit: 1 | 2 | 'auto' };
  sectionOrder: string[];
  hiddenSections: string[];
  content: ResumeContent;             // see below
  jobDescriptionId?: string;
  createdAt: number; updatedAt: number;
}

interface ResumeContent {
  personal: { fullName: string; email: string; phone?: string; location?: string; links: {label: string; url: string}[] };
  summary?: string;
  experience: { id: string; role: string; org: string; start: string; end?: string; current?: boolean; bullets: Bullet[] }[];
  education: { id: string; degree: string; school: string; start?: string; end?: string; grade?: string; bullets: Bullet[] }[];
  projects: { id: string; name: string; link?: string; bullets: Bullet[] }[];
  skills: { id: string; group: string; items: string[] }[];
  certifications: { id: string; name: string; issuer?: string; date?: string }[];
  custom: { id: string; title: string; bullets: Bullet[] }[];
  // achievements, languages, publications, research, internships, references follow the same pattern
}

interface Bullet {
  id: string; text: string;
  original?: string;                  // kept so any AI edit is reversible
  sourceClaimId?: string;
  aiEdited?: boolean;
}

interface ResumeVersion { id: string; label: string; snapshot: Resume; createdAt: number }
```

Firestore layout:
```
users/{uid}                       profile, settings, aiUsage {date, count}
users/{uid}/resumes/{resumeId}
users/{uid}/resumes/{resumeId}/versions/{versionId}
users/{uid}/claims/{claimId}
users/{uid}/sources/{sourceId}
users/{uid}/jobs/{jobId}          pasted job descriptions + match results
```

---

## 9. Security basics

**Firestore rules (starter):**
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

**Storage rules (starter):**
```
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /users/{uid}/{allPaths=**} {
      allow read: if request.auth != null && request.auth.uid == uid;
      allow write: if request.auth != null && request.auth.uid == uid
        && request.resource.size < 10 * 1024 * 1024
        && request.resource.contentType.matches('application/pdf|application/vnd.openxmlformats-officedocument.wordprocessingml.document|text/plain|image/.*');
    }
  }
}
```

Also: validate all input with Zod on client and in functions; sanitise any HTML; rate-limit AI by user per day; never log document contents; secrets only in functions config; show a consent notice before a document is sent to AI; add privacy and terms pages before launch.

---

## 10. AI gateway basics

**Function:** `aiAction` (HTTPS callable, auth required, guests allowed with a smaller quota).

Flow: verify auth → check daily quota → check cache (hash of input + action) → call `AIProvider` → validate JSON with Zod (retry once) → run guardrail → store cache → increment usage → return.

**Actions (v1):** `improveBullet`, `shortenBullet`, `fixGrammar`, `writeSummary`, `extractClaims` (from parsed text), `matchJob` (keyword analysis assist).

**Contract example:**
```ts
// request
{ action: 'improveBullet', text: string, context?: { role?: string; org?: string } }
// response
{ ok: true, result: { text: string }, usage: { used: number, limit: number } }
// error
{ ok: false, code: 'QUOTA_EXCEEDED' | 'INVALID_INPUT' | 'AI_FAILED', message: string }
```

**Prompt rules (put in every system prompt):**
- Use only facts present in the input. Do not add numbers, tools, employers, dates or outcomes.
- If a number or outcome would improve the line, return a `questions` array asking the user for it instead of guessing.
- Return strict JSON only.

**Guardrail step:** after generation, extract all numbers, dates and capitalised organisation names from the output and confirm each appears in the input. If not, discard and retry once, then return the original text with a message.

**Client behaviour:** debounce, cancel in-flight requests, show loading state, never auto-apply AI output; always present Accept / Reject.

---

## 11. Export basics

- **PDF:** `@react-pdf/renderer`, embedded fonts (Inter, Fraunces or ATS-safe fallbacks), real text, correct page breaks, A4 and Letter option.
- **DOCX:** `docx` library; use proper heading and list styles, not images or tables for layout.
- **Print:** print stylesheet matching the preview.
- **Tests:** export a sample resume; extract text with a PDF text extractor and assert that name, email and section headings are present; compare page count to the page limit.
- Save a version snapshot on each export.

### Templates (v1)
1. **Minimal** — single column, small caps headings, neutral
2. **Fresher** — education first, skills and projects emphasised, subtle accent
3. **Clinical Research** — certifications and regulatory/clinical skills prominent, strong rule under name

All single-column, standard headings, no icons or text inside images.

---

## 12. Folder structure

```
src/
├── app/                 # providers, router, theme
├── layouts/             # PublicLayout, AppLayout
├── routes/              # route definitions, guards
├── pages/               # thin page components
├── modules/
│   ├── auth/
│   ├── builder/         # sections, forms, preview, design controls
│   ├── templates/       # template definitions + renderers
│   ├── import/          # parsers, workers, review screen
│   ├── brain/           # claims UI + services
│   ├── health/          # rule engine + report UI
│   ├── match/           # job description match
│   ├── export/          # pdf, docx, print
│   ├── ai/              # client for aiAction, hooks
│   └── settings/
├── components/ui/       # shadcn components
├── components/          # shared components
├── hooks/
├── stores/
├── services/            # firebase, storage, analytics
├── utils/
├── workers/             # parsing and OCR workers
├── assets/
└── types/
functions/
├── src/ai/              # provider interface, prompts, guardrail, quota
└── src/index.ts
```

---

## 13. State, errors and quality bar

- Zustand stores: `useAuthStore`, `useResumeStore` (with history for undo/redo), `useUiStore`.
- Optimistic UI for rename, favourite, duplicate; roll back on error.
- All async actions show loading and failure toasts with a retry where possible.
- Empty states always include one clear action.
- Strict TypeScript, no `any`, ESLint + Prettier, no console warnings.
- Keyboard shortcuts: `Cmd/Ctrl+K` command palette, `Cmd/Ctrl+S` save version, `Cmd/Ctrl+Z` / `Shift+Z` undo/redo, `Cmd/Ctrl+P` print.
- Lazy-load heavy modules (PDF renderer, OCR, parsers). Targets: LCP < 2.5s on landing, INP < 200ms in builder.

---

## 14. Copy and tone

Plain, warm, confident. No hype, no invented statistics, no fake testimonials. Use "we show you the source" rather than "AI-powered magic". Placeholders `[PRICE]` and `[LIMIT]` stay until decided.

---

## 15. Analytics and legal (basic)

- Privacy-friendly analytics (events: signup, resume_created, import_completed, export_pdf, export_docx, ai_action_accepted, ai_action_rejected).
- Cookie/consent banner only if non-essential tracking is used.
- Privacy policy, terms, and a data deletion path are required before public launch. Consider India's DPDP Act and GDPR.

---

## 16. Definition of done (every milestone)

- Works on mobile (375px) and desktop (1440px)
- Keyboard accessible; no contrast failures
- Loading, empty and error states present
- No TypeScript errors, lint errors or console warnings
- Basic tests pass; manual test notes written in the PR/summary
- Uses design tokens only (no hard-coded colours)

---

## 17. Build order (give the agent ONE milestone at a time)

**M0 — Foundation**
Vite + React + TS strict, Tailwind, shadcn, tokens from Section 5, fonts, router, layouts, Firebase init with emulators, lint/test setup, folder structure.
*Done when:* app runs, theme toggles, empty routes render inside correct layouts.

**M1 — Public site**
Landing page (Section 7.1), `/pricing`, `/templates` (static previews), legal pages, 404, SEO meta.
*Done when:* landing matches the reference design and is responsive.

**M2 — Auth and guards**
Email/password, Google, reset, guest mode, route guards, user doc creation.
*Done when:* a new user can sign up, log in, log out, reset password, and is redirected correctly.

**M3 — Dashboard**
Resume CRUD, favourites, search/sort, empty state, Firestore rules applied.
*Done when:* user can create, rename, duplicate, delete and reopen resumes; data persists.

**M4 — Builder core**
Section forms with Zod, live preview with the Minimal template, autosave, undo/redo, drag-reorder, show/hide sections.
*Done when:* a complete resume can be built and edits appear instantly in preview.

**M5 — Templates and export**
Template engine, Fresher and Clinical Research templates, design controls, PDF + DOCX + print, text-extraction tests.
*Done when:* exported PDF text is selectable and matches the preview; DOCX opens cleanly.

**M6 — Resume Health**
Rule engine, report page, one-click safe fixes.
*Done when:* a flawed sample resume shows the expected failing checks.

**M7 — AI gateway and bullet actions**
Cloud Function, provider interface, quota, caching, guardrail, builder actions with Accept/Reject/Revert.
*Done when:* AI never adds unsupported numbers in tests; quota errors handled gracefully.

**M8 — Import and Career Brain (basic)**
Upload, worker parsing, `extractClaims`, review screen, claims list and "use in resume".
*Done when:* an old resume can be imported, reviewed and turned into a new resume with sources attached.

**M9 — Job match and tailoring**
Paste JD, keyword extraction, match explanation, gaps, "create tailored version".
*Done when:* two different JDs produce two different tailored versions from one resume.

**M10 — Settings, polish, launch checklist**
Settings page, data export/delete, command palette, version history UI, performance pass, accessibility audit, Lighthouse on landing, analytics events, legal pages final.

---

## 18. How to prompt the agent for each milestone

Use this template:

```
Read docs/BUILD_SPEC.md. Implement milestone M<N> only.
Follow Sections 5 (design), 8 (data models), 13 (quality bar) and 16 (definition of done).
Do not start the next milestone. When finished, list: files created, how to test it, and anything you were unsure about.
```

After each milestone: run the app, test on mobile width, then approve before moving on.

---

## 19. Later roadmap (do not build now)

Conversational AI interview, achievement discovery, recruiter simulation, Resume Truth Checker, skill evidence map, cover letter and LinkedIn branding studio, portfolio website generator, application tracker with frozen resume lockers, career gap analyzer, mock interviews, LinkedIn/GitHub/ORCID imports, international resume adapter, PWA, payments.
