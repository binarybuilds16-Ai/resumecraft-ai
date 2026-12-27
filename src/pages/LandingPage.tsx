import React, { Suspense, lazy, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Camera,
  Check,
  Cloud,
  FileCheck2,
  FileDown,
  History,
  Mic,
  PenLine,
  ScanText,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  AnimatedBar,
  InteractiveTiltCard,
  MOTION_EASE,
  Reveal,
  StaggerGroup,
  StaggerItem,
} from '../components/motion/MotionPrimitives';

import { ScaledResumeThumbnail } from '../components/ScaledResumePreview';
import { Button, Card, StatusChip } from '../components/ui/Primitives';
import { useLocalizedPricing } from '../hooks/useLocalizedPricing';
import {
  ALL_TEMPLATE_IDS,
  FEATURED_LANDING_TEMPLATE_IDS,
  isProTemplate,
  TEMPLATE_DEFINITIONS,
} from '../modules/templates/templateConfig';
import { createSampleResume, TemplateId } from '../types/resume';

const ResumeFlowShowcase = lazy(() => import('../components/motion/ResumeFlowShowcase'));

const AUDIENCE_TRACKS = [
  'Students & Freshers',
  'Early-Career Professionals',
  'Clinical Research & Pharma',
  'Regulatory Affairs',
  'Software Engineering',
  'Data & Product Analytics',
  'Biotech & Life Sciences',
  'Finance & Consulting',
  'Academic & Research CVs',
];

const HERO_PREVIEW_TABS: { id: TemplateId; label: string }[] = [
  { id: 'fresher', label: 'Fresher' },
  { id: 'minimal', label: 'Minimal' },
  { id: 'portrait-modern', label: 'With Photo' },
];

interface CompanyMark {
  name: string;
  render: () => React.ReactNode;
}

const TARGET_COMPANIES: CompanyMark[] = [
  {
    name: 'Google',
    render: () => (
      <span className="flex items-center gap-2 text-[19px] font-semibold tracking-[-0.02em]">
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12.2 10.2v3.7h5.2c-.2 1.3-1.5 3.7-5.2 3.7-3.1 0-5.7-2.6-5.7-5.8S9.1 6 12.2 6c1.8 0 3 .8 3.7 1.4l2.5-2.4C16.8 3.5 14.7 2.5 12.2 2.5 6.9 2.5 2.7 6.8 2.7 12s4.2 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6h-8.9z" />
        </svg>
        <span>Google</span>
      </span>
    ),
  },
  {
    name: 'Stripe',
    render: () => <span className="text-[22px] font-bold tracking-[-0.04em]">stripe</span>,
  },
  {
    name: 'Pfizer',
    render: () => (
      <span className="flex items-center gap-2 text-[20px] font-bold tracking-[-0.02em]">
        <svg
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          aria-hidden="true"
        >
          <ellipse cx="12" cy="12" rx="9" ry="5.5" transform="rotate(-24 12 12)" />
          <path d="M8.5 15.5L15.5 8.5" strokeLinecap="round" />
        </svg>
        <span>Pfizer</span>
      </span>
    ),
  },
  {
    name: 'Deloitte',
    render: () => (
      <span className="text-[20px] font-bold tracking-[-0.02em]">
        Deloitte<span className="text-[var(--accent)]">.</span>
      </span>
    ),
  },
  {
    name: 'Novartis',
    render: () => (
      <span className="flex items-center gap-1.5 text-[18px] font-semibold tracking-[0.06em] uppercase">
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
        </svg>
        <span>Novartis</span>
      </span>
    ),
  },
  {
    name: 'Spotify',
    render: () => (
      <span className="flex items-center gap-2 text-[19px] font-bold tracking-[-0.02em]">
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.6 14.4a.75.75 0 0 1-1 .25c-2.8-1.7-6.3-2.1-10.5-1.15a.75.75 0 1 1-.33-1.46c4.6-1.05 8.5-.6 11.6 1.32a.75.75 0 0 1 .23 1.04zm1.2-2.7a.94.94 0 0 1-1.3.3c-3.2-1.97-8.1-2.54-11.9-1.38a.94.94 0 0 1-.55-1.8c4.34-1.32 9.7-.68 13.45 1.6a.94.94 0 0 1 .3 1.28zm.1-2.8C14.1 8.6 7.8 8.4 4.1 9.52a1.12 1.12 0 1 1-.65-2.14c4.2-1.28 11.2-1.03 15.6 1.58a1.12 1.12 0 1 1-1.15 1.94z" />
        </svg>
        <span>Spotify</span>
      </span>
    ),
  },
  {
    name: 'Siemens',
    render: () => (
      <span className="text-[18px] font-bold tracking-[0.14em] uppercase">SIEMENS</span>
    ),
  },
  {
    name: 'Roche',
    render: () => (
      <span className="inline-flex items-center rounded-md border border-current px-2.5 py-0.5 text-[17px] font-bold tracking-[-0.01em]">
        Roche
      </span>
    ),
  },
  {
    name: 'Atlassian',
    render: () => (
      <span className="flex items-center gap-1.5 text-[18px] font-bold tracking-[0.04em] uppercase">
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M7.6 11.4c-.4-.5-1.1-.4-1.4.2L2.1 20c-.2.5.1 1 .7 1h5.8c.4 0 .8-.2 1-.6 1.2-2.5.5-6.4-2-9zM11.6 3.5c-1.5 2.4-1.6 5.6-.3 8.5l3.9 8.4c.2.4.6.6 1 .6h5.7c.6 0 .9-.5.7-1L13.1 3.5c-.3-.6-1.1-.6-1.5 0z" />
        </svg>
        <span>Atlassian</span>
      </span>
    ),
  },
  {
    name: 'GSK',
    render: () => (
      <span className="text-[20px] font-extrabold tracking-[0.08em] uppercase">GSK</span>
    ),
  },
];

const HeroPreviewCard = React.memo(() => {
  const [heroTemplateId, setHeroTemplateId] = useState<TemplateId>('fresher');
  const reduced = useReducedMotion();

  const heroSamples = useMemo(() => {
    const map: Record<string, ReturnType<typeof createSampleResume>> = {};
    for (const tab of HERO_PREVIEW_TABS) {
      map[tab.id] = createSampleResume('preview', tab.id);
    }
    return map;
  }, []);

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay: 0.08, ease: MOTION_EASE }}
      className="min-w-0 lg:col-span-6"
    >
      <InteractiveTiltCard maxTilt={4}>
        <Card glass className="overflow-hidden p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--muted)]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink)]">
              <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
              Paste or Upload
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ScanText className="h-3.5 w-3.5 text-[var(--accent)]" />
              OCR Scan
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mic className="h-3.5 w-3.5 text-[var(--accent)]" />
              Voice
            </span>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-0.5 text-[11px]">
            {HERO_PREVIEW_TABS.map((tab) => {
              const active = heroTemplateId === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHeroTemplateId(tab.id)}
                  className={`relative cursor-pointer rounded-lg px-2.5 py-1 font-medium transition-colors ${
                    active
                      ? 'text-[var(--ink)]'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="hero-preview-tab"
                      transition={{ duration: 0.2, ease: MOTION_EASE }}
                      className="absolute inset-0 rounded-lg bg-[var(--surface)] shadow-2xs"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <motion.div
          key={heroTemplateId}
          initial={reduced ? false : { opacity: 0.72, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: MOTION_EASE }}
          className="mt-3.5"
        >
          <ScaledResumeThumbnail
            resume={heroSamples[heroTemplateId]}
            paddingPx={12}
            hoverZoom={false}
            className="h-[320px] rounded-2xl border border-[var(--line)] bg-[var(--surface-subtle)] sm:h-[360px]"
          />
        </motion.div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
          <span>
            Showing <strong className="text-[var(--ink)]">{TEMPLATE_DEFINITIONS[heroTemplateId].name}</strong> · Selectable-text PDF &amp; DOCX
          </span>
          <Link
            to={`/create?template=${heroTemplateId}`}
            className="group inline-flex items-center gap-1 font-medium text-[var(--accent-ink)] hover:underline"
          >
            <span>Use this layout</span>
            <span className="rc-icon-nudge inline-block" aria-hidden="true">→</span>
          </Link>
        </div>
        </Card>
      </InteractiveTiltCard>
    </motion.div>
  );
});
HeroPreviewCard.displayName = 'HeroPreviewCard';

const FeaturedTemplatesSection = React.memo(({ onSelectTemplate }: { onSelectTemplate: (tid: TemplateId) => void }) => {
  const featuredSamples = useMemo(() => {
    const map: Record<string, ReturnType<typeof createSampleResume>> = {};
    for (const tid of FEATURED_LANDING_TEMPLATE_IDS) {
      map[tid] = createSampleResume('preview', tid);
    }
    return map;
  }, []);

  return (
    <section className="cv-section border-y border-[var(--line)] bg-[var(--surface)] py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-[13px] font-semibold tracking-[0.08em] text-[var(--accent)] uppercase">
              Explore Resume Templates
            </p>
            <h2 className="mt-3 font-display text-3xl font-normal tracking-[-0.02em] text-[var(--ink)] sm:text-4xl">
              {ALL_TEMPLATE_IDS.length} recruiter-tested layouts — minimal, modern, executive,
              academic, and photo-ready.
            </h2>
          </div>
          <Link
            to="/templates"
            className="nav-link-hover group inline-flex items-center gap-1 text-sm font-medium text-[var(--accent)]"
          >
            <span>View All Templates</span>
            <span className="rc-icon-nudge inline-block" aria-hidden="true">→</span>
          </Link>
        </Reveal>

        <StaggerGroup className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURED_LANDING_TEMPLATE_IDS.map((tid) => {
            const def = TEMPLATE_DEFINITIONS[tid];
            return (
              <StaggerItem key={tid}>
                <Card interactive className="group flex h-full flex-col overflow-hidden">
                  <ScaledResumeThumbnail
                    resume={featuredSamples[tid]}
                    paddingPx={12}
                    className="h-64 border-b border-[var(--line)] bg-[var(--surface-subtle)]"
                  />
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                        <span>
                          {def.category} · {isProTemplate(tid) ? 'Pro' : 'Free'}
                        </span>
                        {def.hasPhoto && (
                          <span className="inline-flex items-center gap-1 text-[var(--accent-ink)]">
                            <Camera className="h-3 w-3" />
                            Photo
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 font-display text-xl font-medium text-[var(--ink)]">
                        {def.name}
                      </h3>
                      <p className="mt-1.5 text-sm text-[var(--muted)]">{def.summary}</p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="mt-5 w-full"
                      onClick={() => onSelectTemplate(tid)}
                    >
                      Use {def.name}
                    </Button>
                  </div>
                </Card>
              </StaggerItem>
            );
          })}
        </StaggerGroup>
      </div>
    </section>
  );
});
FeaturedTemplatesSection.displayName = 'FeaturedTemplatesSection';

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { proPriceFormatted, freePriceFormatted } = useLocalizedPricing(499);

  const handleGuestStart = () => {
    navigate('/create');
  };

  return (
    <div>
      {/* 1. Simplified Hero — above-the-fold clarity on both mobile and desktop */}
      <section className="hero-ambient-wash rc-hero-grid relative overflow-x-clip">
        <div className="mx-auto max-w-6xl px-4 pt-10 pb-12 sm:px-6 sm:pt-14 sm:pb-16 lg:pt-18 lg:pb-22">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <StaggerGroup immediate staggerDelay={0.05} className="min-w-0 lg:col-span-6">
              <StaggerItem y={8}>
                <p className="text-[12px] font-semibold tracking-[0.12em] text-[var(--accent)] uppercase sm:text-[13px]">
                  AI-POWERED RESUME BUILDER
                </p>
              </StaggerItem>
              <StaggerItem y={10}>
                <h1 className="mt-3 font-display text-[clamp(2.15rem,4.5vw,3.9rem)] leading-[1.06] font-normal tracking-[-0.03em] text-[var(--ink)]">
                  Your Career. Your Story.
                  <span className="mt-1 block text-[var(--accent-ink)]">
                    Turn Anything Into a Resume.
                  </span>
                </h1>
              </StaggerItem>
              <StaggerItem y={8}>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-[var(--muted)] sm:mt-5 sm:text-lg">
                  Create professional, ATS-friendly resumes in minutes. Paste your career details,
                  upload an existing resume, scan a document or simply speak. ResumeCraft AI takes
                  care of the rest.
                </p>
              </StaggerItem>

              <StaggerItem y={8}>
                <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-8">
                  <Button size="lg" onClick={() => navigate('/create')} className="group">
                    <span>Start Building Free</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </Button>
                  <Button size="lg" variant="secondary" onClick={handleGuestStart}>
                    Try as Guest
                  </Button>
                </div>
              </StaggerItem>

              <StaggerItem y={6}>
                <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--muted)] sm:mt-6">
                  <span>No invented achievements</span>
                  <span aria-hidden="true">·</span>
                  <span>Professional templates</span>
                  <span aria-hidden="true">·</span>
                  <span>Editable resumes</span>
                  <span aria-hidden="true">·</span>
                  <span>PDF and Word exports</span>
                </div>
              </StaggerItem>
            </StaggerGroup>

            {/* Right Visual: Clean Live Resume Output Preview */}
            <HeroPreviewCard />
          </div>
        </div>
      </section>

      {/* 2. Audience Strip — smooth horizontal marquee */}
      <section className="border-y border-[var(--line)] bg-[var(--surface)] py-5">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 sm:flex-row sm:items-center sm:gap-6 sm:px-6">
          <span className="shrink-0 text-sm font-semibold text-[var(--ink)]">
            Built specifically for
          </span>
          <div className="rc-marquee-wrap min-w-0 flex-1" aria-label="Target career tracks">
            <div
              className="rc-marquee-track items-center text-sm text-[var(--muted)]"
              style={{ '--marquee-duration': '32s' } as React.CSSProperties}
            >
              {[0, 1].map((dupIdx) => (
                <div
                  key={dupIdx}
                  aria-hidden={dupIdx === 1}
                  className="flex shrink-0 items-center"
                >
                  {AUDIENCE_TRACKS.map((track) => (
                    <span
                      key={`${dupIdx}-${track}`}
                      className="inline-flex items-center whitespace-nowrap"
                    >
                      <span className="px-4 font-medium transition-colors duration-150 hover:text-[var(--ink)]">
                        {track}
                      </span>
                      <span aria-hidden="true" className="text-[var(--accent)]/60">
                        ·
                      </span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. How It Works — 3 Simple Steps */}
      <section id="how-it-works" className="cv-section mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <Reveal className="max-w-2xl">
          <p className="text-[13px] font-semibold tracking-[0.08em] text-[var(--accent)] uppercase">
            How It Works
          </p>
          <h2 className="mt-3 font-display text-3xl font-normal tracking-[-0.02em] text-[var(--ink)] sm:text-4xl">
            From raw career details to a clean, ATS-ready resume in three steps.
          </h2>
        </Reveal>

        <StaggerGroup className="mt-12 grid gap-8 md:grid-cols-3">
          {[
            {
              num: '01',
              title: 'Add Your Information',
              body: 'Paste your career history, upload an existing PDF, Word, or text resume, scan a printed page with English OCR, or speak your background aloud.',
            },
            {
              num: '02',
              title: 'Build Your Resume',
              body: 'Use Quick Build to organize everything automatically into professional English, pick a template and tailor to a job description, or build manually from scratch.',
            },
            {
              num: '03',
              title: 'Customize and Download',
              body: 'Edit every section live, adjust typography, alignment, and photo layout, check transparent ATS health, and export cleanly to PDF, Word, Plain Text, or HTML.',
            },
          ].map((step) => (
            <StaggerItem key={step.num}>
              <div className="group border-t border-[var(--line-strong)] pt-5 transition-colors duration-200 hover:border-[var(--accent)]">
                <div className="font-mono text-sm font-medium text-[var(--accent)]">{step.num}</div>
                <h3 className="mt-3 font-display text-xl font-medium text-[var(--ink)]">
                  {step.title}
                </h3>
                <p className="mt-2.5 text-[15px] leading-relaxed text-[var(--muted)]">
                  {step.body}
                </p>
              </div>
            </StaggerItem>
          ))}
        </StaggerGroup>

        <Reveal className="mt-10" delay={0.04}>
          <Suspense
            fallback={
              <div
                className="rc-skeleton h-[260px] w-full rounded-3xl border border-[var(--line)] bg-[var(--surface)]"
                aria-hidden="true"
              />
            }
          >
            <ResumeFlowShowcase />
          </Suspense>
        </Reveal>
      </section>

      {/* 4. Explore Resume Templates — Live Preview Showcase */}
      <FeaturedTemplatesSection
        onSelectTemplate={(tid) => navigate(`/create?template=${tid}`)}
      />

      {/* 5. Powerful Resume Features (8 Real Implemented Features) */}
      <section className="cv-section mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <Reveal className="max-w-2xl">
          <p className="text-[13px] font-semibold tracking-[0.08em] text-[var(--accent)] uppercase">
            Powerful Resume Features
          </p>
          <h2 className="mt-3 font-display text-3xl font-normal tracking-[-0.02em] text-[var(--ink)] sm:text-4xl">
            Everything you need to build, refine, and export honest resumes.
          </h2>
        </Reveal>

        <StaggerGroup className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Sparkles,
              title: 'AI resume creation',
              body: 'Turn raw notes, old resumes, or spoken career history into clean, professional English without invented facts.',
            },
            {
              icon: ScanText,
              title: 'Smart document extraction',
              body: 'Upload PDF, Word, or TXT files, capture pages with your camera, or scan images with built-in English OCR.',
            },
            {
              icon: SlidersHorizontal,
              title: 'Professional formatting',
              body: 'Control fonts, font size, bold, italic, underline headings, alignment, spacing, and profile photo framing.',
            },
            {
              icon: PenLine,
              title: 'Live resume editing',
              body: 'Click directly on sections, reorder blocks, and watch your formatted resume update side by side in real time.',
            },
            {
              icon: FileCheck2,
              title: 'ATS analysis',
              body: 'Check ten concrete Resume Health rules and honest Job Match keyword coverage before you apply.',
            },
            {
              icon: Cloud,
              title: 'Cloud drafts',
              body: 'Autosave every edit in your workspace and migrate local guest drafts automatically when you sign in.',
            },
            {
              icon: History,
              title: 'Resume version history',
              body: 'Undo/redo effortlessly and restore saved snapshots created automatically as you edit or export.',
            },
            {
              icon: FileDown,
              title: 'Multiple export formats',
              body: 'Download aligned, selectable-text PDF, Word (.docx), Plain Text (.txt), HTML, and portable JSON backups.',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <StaggerItem key={feat.title}>
                <Card interactive className="group h-full p-5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)] transition-transform duration-200 group-hover:scale-105">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-medium text-[var(--ink)]">
                    {feat.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{feat.body}</p>
                </Card>
              </StaggerItem>
            );
          })}
        </StaggerGroup>
      </section>

      {/* 6. Grounded AI Guardrail Section — harmonized with overall site light/dark theme */}
      <section className="cv-section border-y border-[var(--line)] bg-[var(--surface)] py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            <Reveal className="lg:col-span-6">
              <p className="text-[13px] font-semibold tracking-[0.08em] text-[var(--accent)] uppercase">
                Our non-negotiable guardrail
              </p>
              <h2 className="mt-3 font-display text-3xl font-normal tracking-[-0.02em] text-[var(--ink)] sm:text-4xl">
                Review AI suggestions for accuracy before exporting.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-[var(--muted)]">
                Every rewrite passes through a server-side verification check. If a number or
                outcome would make a bullet stronger, ResumeCraft asks you for it instead of
                guessing.
              </p>

              <StaggerGroup className="mt-8 grid gap-4 sm:grid-cols-2">
                {[
                  {
                    title: '1. Facts come from you',
                    body: 'No invented employers, dates, tools, or metrics—ever.',
                  },
                  {
                    title: '2. Suggestions, not silent edits',
                    body: 'You explicitly Accept or Reject every single AI proposal.',
                  },
                  {
                    title: '3. One-click revert',
                    body: 'Your original text stays attached to every edited bullet.',
                  },
                  {
                    title: '4. Explicit AI consent',
                    body: 'Documents are never sent to AI until you consent.',
                  },
                ].map((p) => (
                  <StaggerItem key={p.title}>
                    <div className="card-interactive h-full rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4">
                      <div className="text-sm font-semibold text-[var(--ink)]">{p.title}</div>
                      <p className="mt-1.5 text-sm text-[var(--muted)]">{p.body}</p>
                    </div>
                  </StaggerItem>
                ))}
              </StaggerGroup>
            </Reveal>

            <Reveal delay={0.1} className="lg:col-span-6">
              <Card glass className="p-6">
                <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                  <span>Grounded bullet rewrite example</span>
                  <span className="font-mono font-medium text-[var(--accent)]">
                    0 invented numbers
                  </span>
                </div>

                <div className="mt-5 space-y-4">
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
                    <div className="text-xs font-medium text-[var(--muted)]">
                      Your original input
                    </div>
                    <p className="mt-1.5 text-sm text-[var(--ink)]">
                      &ldquo;Responsible for helping organize lab bookings for students in the
                      department.&rdquo;
                    </p>
                  </div>

                  <div className="rounded-xl border border-[var(--accent)]/35 bg-[var(--accent-soft)]/65 p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-ink)]">
                      <ShieldCheck className="h-4 w-4" />
                      <span>Suggested wording (fact-checked)</span>
                    </div>
                    <p className="mt-1.5 text-sm text-[var(--ink)]">
                      &ldquo;Organized department lab booking schedules to streamline student
                      equipment access.&rdquo;
                    </p>
                  </div>

                  <div className="rounded-xl border border-[var(--warn-ink)]/25 bg-[var(--warn-soft)]/70 p-4">
                    <div className="text-xs font-semibold text-[var(--warn-ink)]">
                      Follow-up question (instead of guessing)
                    </div>
                    <p className="mt-1.5 text-sm text-[var(--ink)]">
                      &ldquo;Roughly how many students used the schedule or how much coordinator
                      time did it save? Add a verified number if you know it.&rdquo;
                    </p>
                  </div>
                </div>
              </Card>
            </Reveal>
          </div>
        </div>
      </section>

      {/* 7. Transparent Resume Health */}
      <section className="cv-section mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <Reveal className="lg:col-span-5">
            <p className="text-[13px] font-semibold tracking-[0.08em] text-[var(--accent)] uppercase">
              No fake ATS score
            </p>
            <h2 className="mt-3 font-display text-3xl font-normal tracking-[-0.02em] text-[var(--ink)] sm:text-4xl">
              Transparent Resume Health you can actually act on.
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-[var(--muted)]">
              Applicant tracking systems do not share a secret universal percentage. Instead of
              inventing a vanity number, ResumeCraft checks the ten concrete fundamentals
              recruiters and parsers care about—and offers safe one-click fixes.
            </p>
          </Reveal>

          <Reveal delay={0.08} className="lg:col-span-7">
            <Card className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-4">
                <div>
                  <div className="text-sm font-semibold text-[var(--ink)]">
                    Resume Health Summary
                  </div>
                  <div className="mt-0.5 font-mono text-xs text-[var(--muted)]">
                    8 passed · 2 to review · 0 critical fixes
                  </div>
                </div>
                <span className="text-xs text-[var(--muted)]">Rule-based · Instant</span>
              </div>

              <div className="mt-4">
                <AnimatedBar percent={80} label="Sample Resume Health checks passed" />
              </div>

              <div className="mt-4 divide-y divide-[var(--line)]">
                {[
                  {
                    title: 'Selectable, ATS-parsable layout',
                    detail: 'Clean structure with embedded text and standard headings.',
                    tone: 'pass' as const,
                    label: 'Pass',
                  },
                  {
                    title: 'Contact details complete',
                    detail: 'Name, email, phone, and city are present and formatted cleanly.',
                    tone: 'pass' as const,
                    label: 'Pass',
                  },
                  {
                    title: 'Bullets open with strong action verbs',
                    detail: '2 bullets start with "Responsible for". Reword with concrete verbs.',
                    tone: 'review' as const,
                    label: 'Review',
                  },
                  {
                    title: 'Consistent & logical date ranges',
                    detail: 'Mixed "May 2025" and "07/2025" styles detected across sections.',
                    tone: 'review' as const,
                    label: 'Review',
                  },
                ].map((row) => (
                  <div
                    key={row.title}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5 transition-colors hover:bg-[var(--surface-subtle)]/40"
                  >
                    <div>
                      <div className="text-sm font-medium text-[var(--ink)]">{row.title}</div>
                      <div className="text-xs text-[var(--muted)]">{row.detail}</div>
                    </div>
                    <StatusChip tone={row.tone} label={row.label} />
                  </div>
                ))}
              </div>
            </Card>
          </Reveal>
        </div>
      </section>

      {/* 8. Pricing */}
      <section
        id="pricing"
        className="cv-section border-t border-[var(--line)] bg-[var(--surface)] py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="text-[13px] font-semibold tracking-[0.08em] text-[var(--accent)] uppercase">
              Simple Pricing
            </p>
            <h2 className="mt-3 font-display text-3xl font-normal tracking-[-0.02em] text-[var(--ink)] sm:text-4xl">
              Start free. Upgrade when you&apos;re ready.
            </h2>
            <p className="mt-3 text-base text-[var(--muted)]">
              Build and export ATS-ready resumes for free, or unlock the full executive career suite with Pro.
            </p>
          </Reveal>

          <StaggerGroup className="mx-auto mt-10 grid max-w-4xl gap-6 md:grid-cols-2">
            <StaggerItem>
              <Card interactive className="flex h-full flex-col justify-between p-7">
                <div>
                  <div className="text-sm font-medium text-[var(--muted)]">
                    For students &amp; job seekers
                  </div>
                  <h3 className="mt-1 font-display text-2xl font-medium text-[var(--ink)]">Free</h3>
                  <div className="mt-4 flex items-baseline gap-1.5">
                    <span className="font-display text-4xl text-[var(--ink)] tabular-nums">
                      {freePriceFormatted}
                    </span>
                    <span className="text-sm text-[var(--muted)]">/ month</span>
                  </div>
                  <ul className="mt-6 space-y-3 text-sm text-[var(--muted)]">
                    {[
                      '36 core resume templates + 14 ATS fonts & full editor controls',
                      'Branded PDF, restricted Word (.docx), Plain Text & HTML exports',
                      'Paste, upload, English OCR scan, camera capture & voice resume creation',
                      '10-rule Resume Health, Job Match, cloud drafts & version history',
                      'Daily AI limits vary by plan and availability',
                    ].map((line) => (
                      <li key={line} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Button variant="secondary" className="mt-8 w-full" onClick={() => navigate('/create')}>
                  Start Building Free
                </Button>
              </Card>
            </StaggerItem>

            <StaggerItem>
              <Card
                interactive
                glass
                className="relative flex h-full flex-col justify-between border-[#0F766E] p-7 ring-1 ring-[#0F766E]/15"
              >
                <span className="absolute top-6 right-6 rounded-full bg-[#0F766E] px-3 py-1 text-[11px] font-semibold tracking-[0.04em] text-white uppercase">
                  Most Popular
                </span>
                <div>
                  <div className="text-sm font-medium text-[#0F766E]">
                    Complete career growth suite
                  </div>
                  <h3 className="mt-1 font-display text-2xl font-medium text-[var(--ink)]">Pro</h3>
                  <div className="mt-4 flex items-baseline gap-1.5">
                    <span className="font-display text-4xl text-[var(--ink)] tabular-nums">
                      {proPriceFormatted}
                    </span>
                    <span className="text-sm text-[var(--muted)]">/ month</span>
                  </div>
                  <div className="mt-6 text-xs font-semibold tracking-[0.04em] text-[var(--ink)] uppercase">
                    Everything in Free, plus:
                  </div>
                  <ul className="mt-3.5 space-y-3 text-sm text-[var(--muted)]">
                    {[
                      'Watermark-free PDF, Word (.docx), HTML & Plain Text downloads',
                      'Editable unlocked Word (.docx) files with zero editing restrictions',
                      'All 50 layouts — unlocks 14 exclusive Executive & Portrait Pro templates',
                      '1-Click Batch JD Bullet Tailoring with side-by-side original diffs',
                      'Matched PDF Cover Letters, Referral DMs & Hiring Manager Cold Emails',
                      'Salary & Offer Negotiation Playbook (counter-offer emails & call scripts)',
                      'Higher AI limits when available, Mock Interviews, Portfolio Site & ad-free workspace',
                    ].map((line) => (
                      <li key={line} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Button
                  variant="accent"
                  className="mt-8 w-full"
                  onClick={() => navigate('/app/upgrade')}
                >
                  Upgrade to Pro — {proPriceFormatted}/mo
                </Button>
              </Card>
            </StaggerItem>
          </StaggerGroup>

          <p className="mt-8 text-center text-xs text-[var(--muted)]">
            Review the total before paying. <a className="underline" href="/refunds">Refund policy</a>
          </p>
        </div>
      </section>

      {/* 9. FAQ */}
      <section className="cv-section border-t border-[var(--line)] bg-[var(--bg)] py-20">
        <Reveal className="mx-auto max-w-3xl px-4 sm:px-6">
          <p className="text-[13px] font-semibold tracking-[0.08em] text-[var(--accent)] uppercase">
            Questions
          </p>
          <h2 className="mt-3 font-display text-3xl font-normal tracking-[-0.02em] text-[var(--ink)]">
            Plain answers about how ResumeCraft works.
          </h2>

          <div className="mt-8 divide-y divide-[var(--line)] border-y border-[var(--line)]">
            {[
              {
                q: 'Will exported PDFs actually pass applicant tracking systems?',
                a: 'Yes. We render PDFs directly as structured, selectable text using the same template layout shown in your preview—never rasterized canvas screenshots—and also export clean Word DOCX, Plain Text, and HTML files.',
              },
              {
                q: 'How do you stop AI from making up achievements or metrics?',
                a: 'Every AI request runs on our backend gateway with strict JSON validation and a grounded-numbers guardrail. Any number not present in your input is rejected, and you can edit or revert every line in the builder.',
              },
              {
                q: 'Can I start building without creating an account?',
                a: 'Yes. Click Start Building Free or Try as Guest to create, edit, and export your resume right away with zero login barrier. When you decide to sign up, your local guest drafts automatically sync to your cloud account.',
              },
              {
                q: 'What happens to my personal data and uploaded resumes?',
                a: 'Your resumes belong strictly to your account. We ask for explicit consent before sending text to AI, do not train models on your resumes, and provide full JSON export and permanent account deletion in Settings.',
              },
            ].map((item) => (
              <details key={item.q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-medium text-[var(--ink)] transition-colors hover:text-[var(--accent)]">
                  <span>{item.q}</span>
                  <span className="font-mono text-lg text-[var(--muted)] transition-transform duration-200 group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="rc-accordion-body mt-3 text-[15px] leading-relaxed text-[var(--muted)]">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </Reveal>
      </section>

      {/* 10. Companies Marquee — continuous horizontal rotation above Final CTA */}
      <section className="cv-section border-t border-[var(--line)] bg-[var(--surface)] pt-16 pb-4">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal className="text-center">
            <p className="text-sm font-medium text-[var(--muted)] sm:text-base">
              Built for candidates targeting roles at
            </p>
          </Reveal>

          <div className="rc-marquee-wrap mt-8 py-3" aria-label="Target hiring companies">
            <div
              className="rc-marquee-track items-center"
              style={{ '--marquee-duration': '36s' } as React.CSSProperties}
            >
              {[0, 1].map((dupIdx) => (
                <div
                  key={dupIdx}
                  aria-hidden={dupIdx === 1}
                  className="flex shrink-0 items-center gap-12 pr-12 sm:gap-16 sm:pr-16"
                >
                  {TARGET_COMPANIES.map((company) => (
                    <div
                      key={`${dupIdx}-${company.name}`}
                      title={company.name}
                      className="flex shrink-0 select-none items-center text-[var(--muted)] opacity-70 transition-all duration-200 hover:text-[var(--ink)] hover:opacity-100"
                    >
                      {company.render()}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 11. Final CTA */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <Reveal>
          <Card
            glass
            className="flex flex-col items-start justify-between gap-6 p-8 sm:p-12 md:flex-row md:items-center"
          >
            <div className="max-w-xl">
              <h2 className="font-display text-3xl font-normal tracking-[-0.02em] text-[var(--ink)] sm:text-4xl">
                Your Next Opportunity Starts Here.
              </h2>
              <p className="mt-2.5 text-base text-[var(--muted)]">
                Paste your details, upload an old resume, scan a document, or speak in English —
                and export a polished, ATS-friendly resume in minutes.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button size="lg" onClick={() => navigate('/create')} className="group">
                <span>Start Building Free</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </Button>
              <Button size="lg" variant="secondary" onClick={handleGuestStart}>
                Try as Guest
              </Button>
            </div>
          </Card>
        </Reveal>
      </section>
    </div>
  );
};
