# ResumeCraft AI integrations and release decisions

## Connection inventory

The following inventory covers the app tools exposed to this session. Availability here does not establish permission to use an integration in ResumeCraft, provide runtime API keys or grant redistribution rights. Only ResumeCraft metadata was checked. Keep all resume content and other projects' credentials out of unrelated tools.

| Tools | Project use and decision |
| --- | --- |
| GitHub, Cloud Environment, Codex Tasks, Codex Goals, Automations, Pages, Document Control | GitHub matched the private repo and main branch. Cloud hosts local tests. Use tasks, goals and docs for release checklists or scheduled maintenance when requested. No public write or schedule was created. |
| Vercel | The matching project lists the supplied domain, Vite and Node 24. The environment query returned zero project variables and zero hidden production entries. This does not establish what an older build or shared integration used. |
| Supabase | A project named resumecraft-ai exists on a Free organization and was inactive at inspection. Verify ownership and region, restore only with approval, and inspect the existing schema before applying SQL. Do not create a duplicate. |
| Firebase | The directory lists the official plugin as uninstalled. Hosted configuration requires the project owner's authenticated access. The local emulator is independent. |
| Cloudflare, Netlify, Lovable, Sites, MongoDB Atlas | Potential alternate hosting, prototypes, edge controls or storage. Do not add a second live app or redundant user database. The tag-triggered Cloudflare workflow is separate from the Vercel release path. |
| Gmail | Use a dedicated support inbox for reviewed responses. Connecting Gmail here does not enable email delivery from the website. No inbox access or sending was needed. |
| Figma, Canva, Color Designer, Sound, Video Understanding | Design, asset provenance, contrast checks and optional demos. Use synthetic examples and confirm rights before publication. |
| LinkedIn, Indeed, Jooble, Apna Jobs, Internshala | Candidate-facing job research or application links. Any in-app listing sync needs a separate data agreement, API access and consent. |
| CVpop, Resume Builder, Resume.io, ResumeBoost | Evaluate public feature ideas with synthetic examples only. Do not send customer resumes to competing services. |
| SciSpace, Udemy | Optional research and learning resources for career tools. |
| Booking.com, Guest-Ready Score, Travel Vibes, Trip.com, Trip Planner, Tripadvisor, Next Stock, Powerset Research, Spotify, Pets, Hotline, Mental Health Tools, Safety Settings, Plugin Management | No current resume-processing use. Plugin Management was used for discovery only. |

## Free hosting plan

Keep Firebase Auth and Firestore for existing workspaces. Use the Vercel Express API to handle support, refund and privacy requests. Store only the ticket data in Supabase Postgres. No second login, public bucket or resume replication is needed.

Supabase currently allows two free projects across eligible organizations. Budget 500 MB database space per project, 5 GB uncached and 5 GB cached egress. A low-activity project may be paused after seven days. Plan a monitored email fallback and monitor usage. A free database cannot guarantee continuous ticket intake. See [billing](https://supabase.com/docs/guides/platform/billing-on-supabase), [database size](https://supabase.com/docs/guides/platform/database-size), [egress](https://supabase.com/docs/guides/storage/serving/bandwidth) and [pausing](https://supabase.com/docs/guides/platform/free-project-pausing).

1. After approval, restore the matching project. Check existing tables, policies and grants. The standalone supabase/support-only.sql is intended for an empty dedicated database. Do not run it blindly over a full platform install. It removes direct client access to the tickets table. The full migrations are a separate rollout.
2. On Vercel set SUPABASE_URL and a newly issued server-only SUPABASE_SUPPORT_SECRET_KEY. This name isolates code paths. The key itself has broad database privileges, so keep it server-side and dedicated to this project. Leave the general service key blank for support-only mode. Do not expose secret values in a VITE_ variable, chat or logs.
3. Set VITE_SUPPORT_EMAIL to an approved monitored inbox. Verify a synthetic ticket ID from a fresh server instance, its status update, and the offline message. Admin overview lists the newest 80 records. Older records remain in the database.
4. Confirm the owner and intended database of the Firebase project before enabling cloud writes. The exported fallback uses a named Firestore database. Setting VITE_FIREBASE_PROJECT_ID alone changes the default target to (default). Explicitly set VITE_FIREBASE_DATABASE_ID and all matching web configuration values, plus the same FIREBASE_PROJECT_ID for token verification. Confirm authorized domains, Google and email sign-in, minimum password length, rules, API restrictions and billing limits in the console. Never substitute another app's settings.
5. Run npm run check:release with the intended variables injected. It checks presence and consistency without revealing values. It does not validate credentials or authorize deployment. Configure exact APP_URL and admin secrets before release.

## Reproduce isolated checks

Run from the repo with Node 24 and Java 21. Test tooling is placed in the ignored project cache.

```sh
npm ci
npm install --prefix .cache/integration --ignore-scripts firebase-tools@14.27.0 @electric-sql/pglite@0.3.16
npm run verify:support
FIREBASE_EMULATORS_PATH="$PWD/.cache/firebase" XDG_CONFIG_HOME="$PWD/.cache/config" CI=true .cache/integration/node_modules/.bin/firebase emulators:exec --config firebase.test.json --only auth,firestore --project demo-resumecraft 'node scripts/verify-firebase.mjs'
npm run lint
npm run lint:rules
npm run build
npm run verify
```

The PostgreSQL test uses real local SQL and a simulated REST transport. The Firebase test uses local Auth and Firestore with the repository rules. It guards its demo project and loopback ports, creates a synthetic user, saves a resume with 51 versions, exports it, deletes the account and checks for remaining records. Hosted limits, production identity, actual mail delivery and deployment variables need separate checks.

## Assets and policies

The 12 Google Fonts families loaded by the site and exports have SIL Open Font License 1.1 notices in public/font-licenses.txt with upstream links. Calibri, Trebuchet MS, Georgia, Times New Roman and Garamond are system font references. No matching font binaries are tracked. Do not redistribute proprietary binaries without rights. The watermark uses rendering code, BrandLogo.tsx uses SVG geometry and the tracked public files include favicons, touch and PWA icons. No ownership paperwork was supplied. Keep artwork source files and permission records. AI Studio reference images under docs are outside the production bundle and should remain unpublished.

Use ResumeCraft AI as the product name. Keep checkout disabled by default. Handle refund enquiries individually, preserve mandatory rights and do not advertise a fixed deadline until approved. The business operator, country, required address, monitored inbox, tax treatment, cancellation and refund terms still need owner confirmation before accepting payment.
