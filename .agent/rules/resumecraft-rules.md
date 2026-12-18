---
description: ResumeCraft AI workspace invariants, security rules, and ₹0 budget guardrails
---

# ResumeCraft AI Workspace Rules

- Follow all rules in root `AGENTS.md` and module structure in `CODEBASE_GUIDE.md`.
- **Preserve product decisions**: 50 resume templates, 14 resume fonts, Quick/Custom/Manual build modes, multimodal input, ATS Health, Job Match, Free (`₹0`) vs Pro Monthly (`₹499`), watermark/credit logic, Application Tracker, Portfolio Studio, Admin Console, English-only copy, and existing branding (`#0F6B4F`, `Fraunces` / `Plus Jakarta Sans` / `IBM Plex Mono`).
- **Keep AI Studio independence**: Never re-introduce `aistudio-build` headers, static session-signing fallbacks, or hard dependencies on AI Studio runtime globals.
- **Security first**: Enforce strict CORS origins, Zod validation, prompt sanitization, SSRF/XSS URL checks, server-side entitlement checks, and UUID guards when syncing to Supabase PostgreSQL.
- **Zero-cost default**: Keep `adsEnabled = false` and `livePaymentsEnabled = false` unless explicitly instructed by the owner. Never commit `.env` or secret files.
- **Verify honestly**: Always run `npm run lint`, `npm run build`, and `npm run verify` (when applicable) and report exact outcomes.
