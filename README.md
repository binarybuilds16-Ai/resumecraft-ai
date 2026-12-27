<div align="center">

# ResumeCraft AI

**Build crisp, ATS-friendly resumes in minutes — paste your background, upload a document, scan a photo, or speak in English.**

[![Live Demo](https://img.shields.io/badge/Live%20App-resumecraft--ai--ten.vercel.app-0F6B4F?style=for-the-badge)](https://resumecraft-ai-ten.vercel.app)
[![React](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![PWA](https://img.shields.io/badge/PWA-Ready-0F6B4F?style=for-the-badge)](https://web.dev/progressive-web-apps/)

</div>

---

## Overview

**ResumeCraft AI** is a modern, English-first resume builder and career studio designed for students, freshers, professionals, researchers, and career switchers. Create polished resumes manually or with structured drafting assistance, customize every layout live, check ATS readiness, tailor bullets for target job descriptions, and export in multiple formats — all from a fast, mobile-ready web app.

---

## Key Features

### Multimodal Resume Creation
- **Quick, Custom & Manual Modes** — Start from scratch, pick a layout first, or bring your existing background.
- **Document Import** — Upload **PDF**, **DOCX**, **TXT**, or **ResumeCraft JSON** backups.
- **On-Device OCR Scanning** — Scan printed resumes or phone photos (**JPEG / PNG / WEBP**) and scanned PDFs directly in the browser with automatic image contrast preprocessing and line-break reconstruction.
- **Camera Crop & Voice Dictation** — Capture documents with your camera or dictate career details in English.
- **Public Profile Import** — Pull public project history from **GitHub** or publications and affiliations from **ORCID**.

### Live Split-Pane Builder & Design Studio
- **50 Structured Templates** — 37 core ATS-friendly layouts and 13 portrait templates across classic, modern, concise, academic, and clinical styles.
- **14 Curated Resume Fonts** — Loaded on demand strictly for the resume canvas and exports, keeping the app interface clean and fast.
- **Full Visual Controls** — Accent colors, spacing density, page limits (`1`, `2`, or `Auto`), paper sizes (`A4` / `US Letter`), header & body alignment, heading styling, and portrait shapes.
- **Drag-and-Drop Section Ordering** — Reorder or hide any section effortlessly with undo/redo, autosave, and saved version history snapshots.

### Career Suite & ATS Tools
- **ATS Health Engine** — 10 deterministic checks covering completeness, formatting, contact details, duplicate content, and bullet clarity.
- **Job Description Matcher** — Compare any resume against a target job description to surface matched and missing keywords.
- **Bullet Tailoring & Impact Review** — Refine wording and quantify achievements strictly using facts you provide.
- **Cover Letters & Outreach** — Generate cover letters, follow-up notes, referral requests, and LinkedIn headlines matched to your resume.
- **Mock Interview & Roadmap Studio** — Prepare for role-specific interviews and map next career steps.
- **Application Tracker** — Track saved, applied, interviewing, offer, and rejected roles alongside frozen resume snapshots and CSV export.
- **Offer Comparison Calculator** — Compare total compensation across offers side by side.
- **Shareable Portfolio Sites** — Publish a clean portfolio page with recruiter view and contact visibility toggles.

### Export Parity
Every single one of the **50 templates** exports cleanly to:
- **PDF** — Crisp print-ready vector output
- **DOCX** — Editable Microsoft Word format
- **HTML** — Standalone styled web resume
- **TXT** — Clean ATS plain text
- **JSON** — Full portable backup and restore

### Experience & Accessibility
- **Guest Mode & Cloud Sync** — Start locally with no signup required, or sign in to sync your personal workspace across devices.
- **Light & Dark Themes** — Thoughtfully tuned contrast across desktop and mobile viewports.
- **Installable PWA** — Fast startup with lazy-loaded document engines and runtime caching for offline-friendly editing.
- **Multi-Currency Pricing Display** — Localized display across 10 major currencies (INR, USD, EUR, GBP, CAD, AUD, SGD, AED, JPY, CHF).

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Zustand, React Router 7, Framer Motion, `@dnd-kit`, `lucide-react` |
| **Document & OCR Engines** | `@react-pdf/renderer`, `docx`, `pdfjs-dist`, `mammoth`, `tesseract.js` |
| **API Layer** | Node.js, Express, Zod |
| **Data & Sync** | Client-side local workspace storage + cloud workspace sync |
| **Hosting & PWA** | Vercel, `vite-plugin-pwa` |

---

## Project Structure

```text
resumecraft-ai/
├── src/
│   ├── components/         # Shared UI primitives, brand logo, modals, template grid
│   ├── hooks/              # Localized pricing & utility hooks
│   ├── layouts/            # Public & application chrome layouts
│   ├── modules/
│   │   ├── builder/        # Section forms, design panel, history, export menu
│   │   ├── create/         # Composer, document/PDF/OCR extractor, voice input
│   │   ├── export/         # PDF, DOCX, HTML, TXT, and career doc exporters
│   │   ├── health/         # Deterministic ATS health engine
│   │   ├── match/          # Job description keyword matcher
│   │   └── templates/      # 50 structured templates, font loader, live preview
│   ├── pages/              # Landing, Create, Builder, Dashboard, Career Tools, Portfolio, Settings
│   ├── services/           # Local workspace, cloud sync, and API client
│   ├── shared/             # Shared currency & pricing definitions
│   ├── stores/             # Zustand state management
│   └── types/              # Resume schemas & sample resumes
├── server/                 # Express API handlers & services
├── api/                    # Serverless entry point for Vercel
├── public/                 # Icons, PWA assets, font license notices, metadata
├── vite.config.ts          # Build & PWA configuration
└── vercel.json             # Hosting headers & rewrites
```

---

## Getting Started

### Prerequisites
- **Node.js** `>= 24.12.0`
- **npm**

### Local Development

```bash
# 1. Install dependencies
npm install

# 2. Optional: create a local configuration file for optional integrations
cp .env.example .env

# 3. Start the full-stack development server (API + frontend on http://localhost:3000)
npm run dev
```

> Guest Mode, manual resume creation, all 50 templates, 14 resume fonts, ATS health checks, job matching, OCR scanning, and all local exports work out of the box without any external keys.

### Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start local development server (port `3000`) |
| `npm run build` | Build production frontend & PWA bundle into `dist/` |
| `npm start` | Run the production server |
| `npm run lint` | Run TypeScript typechecking (`tsc --noEmit`) |
| `npm run preview` | Preview the built frontend locally |

---

## Typography & Licensing

- **Interface Typography:** `Fraunces` (display), `Plus Jakarta Sans` (body/UI), `IBM Plex Mono` (tabular metadata)
- **Resume Fonts:** 14 ATS-friendly formatting fonts loaded on demand inside the builder and exports.
- **License Notices:** Third-party Google Fonts notices are published in `public/font-licenses.txt`.

---

<div align="center">

Built with care for clarity, speed, and real-world job applications · [Open ResumeCraft AI](https://resumecraft-ai-ten.vercel.app)

</div>
