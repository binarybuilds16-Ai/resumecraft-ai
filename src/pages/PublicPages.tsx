import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Camera, Check, CheckCircle2, Mail } from 'lucide-react';
import { AdSlot } from '../components/AdSlot';
import { MOTION_EASE, StaggerGroup, StaggerItem } from '../components/motion/MotionPrimitives';
import { ResponsiveResumeSheet } from '../components/ScaledResumePreview';
import { TemplatePickerGrid } from '../components/TemplatePickerGrid';
import { Button, Card, Input, Textarea } from '../components/ui/Primitives';
import { useLocalizedPricing } from '../hooks/useLocalizedPricing';
import { ALL_TEMPLATE_IDS, TEMPLATE_DEFINITIONS } from '../modules/templates/templateConfig';
import { submitUserFeedback } from '../services/platformClient';
import { createSampleResume, TemplateId } from '../types/resume';

export const PricingPage: React.FC = () => {
  const navigate = useNavigate();
  const { proPriceFormatted, freePriceFormatted } = useLocalizedPricing(499);

  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-[13px] font-semibold tracking-[0.08em] text-[var(--accent)] uppercase">
          Pricing
        </p>
        <h1 className="mt-3 font-display text-4xl font-normal tracking-[-0.02em] text-[var(--ink)] sm:text-[42px]">
          Start free. Upgrade when you&apos;re ready.
        </h1>
        <p className="mt-4 text-base text-[var(--muted)]">
          Build and export ATS-ready resumes for free, or unlock the full executive career suite with Pro.
        </p>
      </div>

      <StaggerGroup immediate className="mt-12 grid gap-6 md:grid-cols-2">
        <StaggerItem>
          <Card interactive className="flex h-full flex-col justify-between p-8">
            <div>
              <div className="text-sm text-[var(--muted)]">Students, freshers &amp; job seekers</div>
              <h2 className="mt-1 font-display text-2xl font-medium text-[var(--ink)]">Free</h2>
              <div className="mt-4 flex items-baseline gap-1.5">
                <span className="font-display text-4xl text-[var(--ink)] tabular-nums">
                  {freePriceFormatted}
                </span>
                <span className="text-sm text-[var(--muted)]">/ month forever</span>
              </div>
              <ul className="mt-6 space-y-3 text-sm text-[var(--muted)]">
                {[
                  '36 core templates (Minimal, Fresher, Academic, Technical & Photo) + 14 ATS fonts',
                  'Aligned PDF, Word (.docx), Plain Text & HTML exports (with subtle bottom-right logo)',
                  'Full editor formatting suite, cloud drafts & auto-saved version history',
                  'Paste, upload, English OCR camera scan & voice resume creation',
                  '10-rule Resume Health check, Job Match scoring & 20 AI actions/day',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Button variant="secondary" className="mt-8 w-full" onClick={() => navigate('/create')}>
              Start building free
            </Button>
          </Card>
        </StaggerItem>

        <StaggerItem>
          <Card
            interactive
            glass
            className="relative flex h-full flex-col justify-between border-[#0F766E] p-8 ring-1 ring-[#0F766E]/15"
          >
            <span className="absolute top-6 right-6 rounded-full bg-[#0F766E] px-3 py-1 text-[11px] font-semibold tracking-[0.04em] text-white uppercase">
              Most Popular
            </span>
            <div>
              <div className="text-sm font-medium text-[#0F766E]">Complete career growth suite</div>
              <h2 className="mt-1 font-display text-2xl font-medium text-[var(--ink)]">Pro</h2>
              <div className="mt-4 flex items-baseline gap-2">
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
                  'Editable unlocked Word (.docx) files with zero document restrictions',
                  'All 50 layouts — unlocks all 14 exclusive Executive & Portrait Pro templates',
                  '1-Click Batch JD Bullet Tailoring with side-by-side original diffs',
                  'Matched PDF Cover Letters, Referral DMs & Hiring Manager Cold Emails',
                  'Salary & Offer Negotiation Playbook (counter-offer emails & call scripts)',
                  '5x daily AI quota (100/day), Mock Interviews, Portfolio Site & ad-free workspace',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Button variant="accent" className="mt-8 w-full" onClick={() => navigate('/app/upgrade')}>
              Upgrade to Pro — {proPriceFormatted}/mo
            </Button>
          </Card>
        </StaggerItem>
      </StaggerGroup>

      <p className="mt-8 text-center text-xs text-[var(--muted)]">
        Cancel anytime · Instant watermark-free downloads · Secure payments
      </p>
    </div>
  );
};

export const TemplatesGalleryPage: React.FC = () => {
  const navigate = useNavigate();
  const [selected, setSelected] = useState<TemplateId>('fresher');
  const activeSample = useMemo(() => createSampleResume('gallery', selected), [selected]);
  const activeDef = TEMPLATE_DEFINITIONS[selected] || TEMPLATE_DEFINITIONS.fresher;

  const handleUseTemplate = () => {
    navigate(`/create?template=${selected}`);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
      <div className="max-w-2xl">
        <p className="text-[13px] font-semibold tracking-[0.08em] text-[var(--accent)] uppercase">
          Template Gallery · {ALL_TEMPLATE_IDS.length} Designs
        </p>
        <h1 className="mt-3 font-display text-4xl font-normal tracking-[-0.02em] text-[var(--ink)]">
          50 structured templates — from minimal one-pagers to photo &amp; sidebar layouts.
        </h1>
        <p className="mt-3 text-base text-[var(--muted)]">
          Every template shares one unified layout engine, so your PDF, Word (.docx), Plain Text (.txt), and HTML exports stay cleanly aligned with zero scattered text.
        </p>
      </div>

      {/* Fast Searchable & Categorized 50-Template Picker */}
      <div className="mt-8 rounded-[20px] border border-[var(--line)] bg-[var(--surface)] p-5">
        <TemplatePickerGrid
          selectedId={selected}
          onSelect={(tid) => setSelected(tid)}
          maxHeightClass="max-h-[340px]"
        />
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <Card glass className="sticky top-24 p-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-[0.06em] text-[var(--accent)] uppercase">
                {activeDef.category}
              </span>
              {activeDef.hasPhoto && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent-ink)]">
                  <Camera className="h-3 w-3" />
                  Photo layout
                </span>
              )}
            </div>
            <h2 className="mt-2 font-display text-2xl font-medium text-[var(--ink)]">
              {activeDef.name}
            </h2>
            <p className="mt-1 text-xs font-medium text-[var(--muted)]">{activeDef.audience}</p>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--muted)]">{activeDef.summary}</p>

            <div className="mt-5 space-y-1.5 border-t border-[var(--line)] pt-4 text-xs text-[var(--muted)]">
              <div>Layout family: <strong className="text-[var(--ink)]">{activeDef.layout}</strong></div>
              <div>Default font: <strong className="text-[var(--ink)]">{activeDef.defaultFont}</strong></div>
              <div>Header alignment: <strong className="text-[var(--ink)]">{activeDef.headerAlign}</strong></div>
              <div>Exports: <strong className="text-[var(--ink)]">PDF · Word (.docx) · Plain Text (.txt)</strong></div>
            </div>

            <Button className="mt-6 w-full" onClick={handleUseTemplate}>
              Start with {activeDef.name}
            </Button>
          </Card>
        </div>

        <div className="preview-contain rounded-[20px] border border-[var(--line)] bg-[var(--surface-subtle)] p-4 sm:p-6 lg:col-span-8">
          <motion.div
            key={selected}
            initial={{ opacity: 0.4, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: MOTION_EASE }}
          >
            <ResponsiveResumeSheet resume={activeSample} showWatermark={false} />
          </motion.div>
        </div>
      </div>

      <AdSlot placement="templates" className="mt-12" />
    </div>
  );
};

export const PrivacyPage: React.FC = () => (
  <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
    <p className="text-[13px] font-semibold tracking-[0.08em] text-[var(--accent)] uppercase">Legal</p>
    <h1 className="mt-2 font-display text-4xl font-normal text-[var(--ink)]">Privacy Policy</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">Last updated: December 2026</p>

    <div className="mt-8 space-y-6 text-[15px] leading-relaxed text-[var(--muted)]">
      <section>
        <h2 className="font-display text-xl font-medium text-[var(--ink)]">1. Data we store</h2>
        <p className="mt-2">
          When you create an account, we store your profile details, resumes, career history records, version snapshots, and job match analyses strictly inside your private user partition. Guest Mode keeps data exclusively in your local browser storage.
        </p>
      </section>
      <section>
        <h2 className="font-display text-xl font-medium text-[var(--ink)]">2. AI processing & consent</h2>
        <p className="mt-2">
          We ask for your explicit consent before sending resume snippets or uploaded document text to our server-side Gemini AI gateway. Document contents are never logged to persistent server logs or used to train public models.
        </p>
      </section>
      <section>
        <h2 className="font-display text-xl font-medium text-[var(--ink)]">3. Your rights (DPDP Act & GDPR)</h2>
        <p className="mt-2">
          You can export a complete JSON archive of your account or permanently delete your account and all associated resumes and claims at any time from Settings.
        </p>
      </section>
    </div>
  </article>
);

export const TermsPage: React.FC = () => (
  <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
    <p className="text-[13px] font-semibold tracking-[0.08em] text-[var(--accent)] uppercase">Legal</p>
    <h1 className="mt-2 font-display text-4xl font-normal text-[var(--ink)]">Terms of Service</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">Last updated: December 2026</p>

    <div className="mt-8 space-y-6 text-[15px] leading-relaxed text-[var(--muted)]">
      <section>
        <h2 className="font-display text-xl font-medium text-[var(--ink)]">1. Accuracy responsibility</h2>
        <p className="mt-2">
          ResumeCraft AI is designed to avoid inventing facts and always shows suggestions for your review. You remain responsible for reviewing and confirming every detail on your final exported resume before submitting applications.
        </p>
      </section>
      <section>
        <h2 className="font-display text-xl font-medium text-[var(--ink)]">2. Fair use & quotas</h2>
        <p className="mt-2">
          AI actions are subject to daily fair-use quotas per account or guest session to keep the platform reliable for everyone.
        </p>
      </section>
      <section>
        <h2 className="font-display text-xl font-medium text-[var(--ink)]">3. Ownership of content</h2>
        <p className="mt-2">
          You retain 100% ownership of all text, resumes, and career records you create or upload.
        </p>
      </section>
    </div>
  </article>
);

export const ContactPage: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sentTicketId, setSentTicketId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanMessage = message.trim();
    if (!cleanName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanMessage.length < 10) {
      setError('Please enter your name, a valid email address, and a short message (at least 10 characters).');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const res = await submitUserFeedback({
        category: 'general',
        subject: 'Website contact inquiry',
        message: cleanMessage,
        contactEmail: cleanEmail,
        contactName: cleanName,
      });
      if (!res.ok) {
        setError(res.message || 'Could not send your message right now. Please try again shortly.');
        return;
      }
      setSentTicketId(res.ticketId || 'recorded');
    } catch {
      setError('Network error while sending message. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <p className="text-[13px] font-semibold tracking-[0.08em] text-[var(--accent)] uppercase">
        Contact
      </p>
      <h1 className="mt-2 font-display text-4xl font-normal text-[var(--ink)]">Get in touch</h1>
      <p className="mt-3 text-base text-[var(--muted)]">
        Questions about templates, privacy requests, or campus access? Send us a note.
      </p>

      <Card className="mt-8 p-6 sm:p-8">
        {sentTicketId ? (
          <div className="py-6 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-[var(--accent)]" />
            <h2 className="mt-4 font-display text-2xl font-medium text-[var(--ink)]">Message recorded</h2>
            <p className="mt-2 text-sm text-[var(--muted)]">
              Thanks, {name}. We’ll respond to {email} as soon as possible.
            </p>
            {sentTicketId !== 'recorded' && (
              <p className="mt-1.5 font-mono text-xs text-[var(--muted)]">
                Reference: {sentTicketId}
              </p>
            )}
            <Button
              variant="secondary"
              className="mt-6"
              onClick={() => {
                setSentTicketId(null);
                setMessage('');
              }}
            >
              Send another note
            </Button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[var(--ink)]" htmlFor="c-name">
                Full name
              </label>
              <Input id="c-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[var(--ink)]" htmlFor="c-email">
                Email
              </label>
              <Input
                id="c-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[var(--ink)]" htmlFor="c-msg">
                Message
              </label>
              <Textarea
                id="c-msg"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="How can we help?"
              />
            </div>
            {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
            <Button type="submit" disabled={submitting}>
              <Mail className="h-4 w-4" />
              {submitting ? 'Sending...' : 'Send message'}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
};

export const NotFoundPage: React.FC = () => (
  <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-24 text-center">
    <div className="font-mono text-sm font-medium text-[var(--accent)]">404</div>
    <h1 className="mt-2 font-display text-4xl font-normal text-[var(--ink)]">Page not found</h1>
    <p className="mt-3 text-base text-[var(--muted)]">
      The link you followed doesn’t match any page on ResumeCraft AI.
    </p>
    <div className="mt-8 flex gap-3">
      <Link to="/">
        <Button>Back to home</Button>
      </Link>
      <Link to="/app">
        <Button variant="secondary">Go to dashboard</Button>
      </Link>
    </div>
  </div>
);
