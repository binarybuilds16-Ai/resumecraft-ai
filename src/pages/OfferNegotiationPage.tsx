import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Check,
  Copy,
  Crown,
  Download,
  Loader2,
  Lock,
  MessageSquareText,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Button, Card, Input, Select, Textarea } from '../components/ui/Primitives';
import { AiConsentDialog } from '../modules/ai/AiConsentDialog';
import { invokeAiAction } from '../modules/ai/aiClient';
import { triggerDownload } from '../modules/export/exportHelpers';
import { useAuthStore } from '../stores/useAuthStore';
import { useResumeStore } from '../stores/useResumeStore';
import { useUiStore } from '../stores/useUiStore';
import { Resume } from '../types/resume';

interface OfferInputs {
  label: string;
  base: number;
  bonusPct: number;
  annualEquity: number;
  signingBonus: number;
  benefitsValue: number;
}

type OfferCurrency = 'INR' | 'USD' | 'EUR' | 'GBP' | 'CAD' | 'AUD' | 'SGD' | 'AED';

interface SavedOfferCalcState {
  currency: OfferCurrency;
  offerA: OfferInputs;
  offerB: OfferInputs;
}

interface NegotiatePlaybookResult {
  positionSummary: string;
  leveragePoints: string[];
  counterOfferEmail: string;
  recruiterCallScript: string;
  objections: Array<{ objection: string; rebuttal: string }>;
  nonSalaryPerks: string[];
}

const STORAGE_KEY = 'rc_offer_calc_v1';

const CURRENCY_LOCALE: Record<OfferCurrency, string> = {
  INR: 'en-IN',
  USD: 'en-US',
  EUR: 'de-DE',
  GBP: 'en-GB',
  CAD: 'en-CA',
  AUD: 'en-AU',
  SGD: 'en-SG',
  AED: 'en-AE',
};

const CURRENCY_BASELINE_MULTIPLIER: Record<OfferCurrency, number> = {
  INR: 1,
  USD: 0.085,
  EUR: 0.078,
  GBP: 0.068,
  CAD: 0.115,
  AUD: 0.125,
  SGD: 0.11,
  AED: 0.31,
};

function roundNice(val: number): number {
  if (val >= 100000) return Math.round(val / 10000) * 10000;
  if (val >= 10000) return Math.round(val / 1000) * 1000;
  return Math.round(val / 500) * 500;
}

function makeBaselineForCurrency(currency: OfferCurrency): SavedOfferCalcState {
  const m = CURRENCY_BASELINE_MULTIPLIER[currency] ?? 1;
  return {
    currency,
    offerA: {
      label: 'Initial Offer (Offer A)',
      base: roundNice(1400000 * m),
      bonusPct: 10,
      annualEquity: roundNice(200000 * m),
      signingBonus: roundNice(100000 * m),
      benefitsValue: roundNice(50000 * m),
    },
    offerB: {
      label: 'Target / Competing Offer (Offer B)',
      base: roundNice(1650000 * m),
      bonusPct: 12,
      annualEquity: roundNice(300000 * m),
      signingBonus: roundNice(150000 * m),
      benefitsValue: roundNice(60000 * m),
    },
  };
}

const DEFAULT_STATE: SavedOfferCalcState = makeBaselineForCurrency('INR');

function formatCurrency(amount: number, currency: OfferCurrency): string {
  try {
    return new Intl.NumberFormat(CURRENCY_LOCALE[currency] || 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(Math.round(amount));
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString()}`;
  }
}

function computeCompBreakdown(offer: OfferInputs) {
  const base = Math.max(0, Number(offer.base) || 0);
  const bonusPct = Math.max(0, Math.min(200, Number(offer.bonusPct) || 0));
  const annualBonus = Math.round((base * bonusPct) / 100);
  const equity = Math.max(0, Number(offer.annualEquity) || 0);
  const signing = Math.max(0, Number(offer.signingBonus) || 0);
  const benefits = Math.max(0, Number(offer.benefitsValue) || 0);

  const steadyAnnual = base + annualBonus + equity + benefits;
  const yearOneTotal = steadyAnnual + signing;
  return { base, annualBonus, equity, signing, benefits, steadyAnnual, yearOneTotal };
}

function serializeResumeHighlights(resume: Resume | null): string {
  if (!resume) {
    return 'Early-career candidate focused on clean execution, measurable delivery, and cross-functional teamwork.';
  }
  const lines: string[] = [];
  if (resume.content.personal.headline) lines.push(`Headline: ${resume.content.personal.headline}`);
  if (resume.content.summary) lines.push(`Summary: ${resume.content.summary}`);
  for (const exp of [...resume.content.experience, ...resume.content.internships].slice(0, 4)) {
    lines.push(`${exp.role} at ${exp.org}: ${(exp.bullets || []).slice(0, 3).map((b) => b.text).join(' | ')}`);
  }
  for (const proj of resume.content.projects.slice(0, 3)) {
    lines.push(`Project ${proj.name}: ${(proj.bullets || []).slice(0, 2).map((b) => b.text).join(' | ')}`);
  }
  return lines.join('\n').slice(0, 6000) || 'Verified resume experience provided in builder.';
}

export const OfferNegotiationPage: React.FC = () => {
  const navigate = useNavigate();
  const { profile, plan, isGuest, getStorageContext, updateAccountProfile } = useAuthStore();
  const { resumes, loadResumes } = useResumeStore();
  const { addToast, aiQuota } = useUiStore();
  const isPro = !isGuest && plan === 'pro';

  const ownerStorageKey = `${STORAGE_KEY}_${getStorageContext()?.uid || 'anon'}`;

  const [calc, setCalc] = useState<SavedOfferCalcState>(() => {
    try {
      const scopedKey = `${STORAGE_KEY}_${useAuthStore.getState().getStorageContext()?.uid || 'anon'}`;
      const raw = localStorage.getItem(scopedKey);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedOfferCalcState;
        if (parsed?.offerA && parsed?.offerB && parsed?.currency) return parsed;
      }
    } catch {
      // ignore invalid stored state
    }
    return DEFAULT_STATE;
  });

  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [company, setCompany] = useState('');
  const [location, setLocation] = useState('');
  const [targetAsk, setTargetAsk] = useState('');
  const [competingNotes, setCompetingNotes] = useState('');

  const [busy, setBusy] = useState(false);
  const [playbook, setPlaybook] = useState<NegotiatePlaybookResult | null>(null);
  const [activeTab, setActiveTab] = useState<'email' | 'script' | 'objections'>('email');
  const [editableEmail, setEditableEmail] = useState('');
  const [copied, setCopied] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);

  useEffect(() => {
    const ctx = getStorageContext();
    if (ctx && resumes.length === 0) {
      void loadResumes(ctx);
    }
  }, [getStorageContext, loadResumes, resumes.length]);

  useEffect(() => {
    if (!selectedResumeId && resumes.length > 0) {
      setSelectedResumeId(resumes[0].id);
    }
  }, [resumes, selectedResumeId]);

  useEffect(() => {
    try {
      localStorage.setItem(ownerStorageKey, JSON.stringify(calc));
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore quota error
    }
  }, [calc, ownerStorageKey]);

  const activeResume = useMemo(
    () => resumes.find((r) => r.id === selectedResumeId) || resumes[0] || null,
    [resumes, selectedResumeId]
  );

  const compA = useMemo(() => computeCompBreakdown(calc.offerA), [calc.offerA]);
  const compB = useMemo(() => computeCompBreakdown(calc.offerB), [calc.offerB]);
  const year1Delta = compB.yearOneTotal - compA.yearOneTotal;
  const steadyDelta = compB.steadyAnnual - compA.steadyAnnual;

  const updateOfferField = (
    which: 'offerA' | 'offerB',
    field: keyof OfferInputs,
    value: string | number
  ) => {
    setCalc((prev) => ({
      ...prev,
      [which]: {
        ...prev[which],
        [field]: field === 'label' ? String(value) : Math.max(0, Number(value) || 0),
      },
    }));
  };

  const handleGeneratePlaybook = async () => {
    if (!profile?.aiConsent) {
      setConsentOpen(true);
      return;
    }

    setBusy(true);
    try {
      const offerSummary = `${calc.offerA.label}: Base ${formatCurrency(compA.base, calc.currency)}, Year-1 Total ${formatCurrency(compA.yearOneTotal, calc.currency)}, Steady Annual ${formatCurrency(compA.steadyAnnual, calc.currency)}`;
      const askSummary =
        targetAsk.trim() ||
        `Target Year-1 Total ${formatCurrency(compB.yearOneTotal, calc.currency)} (Base ${formatCurrency(compB.base, calc.currency)})`;

      const res = await invokeAiAction<NegotiatePlaybookResult>({
        action: 'negotiateOffer',
        text: serializeResumeHighlights(activeResume),
        context: {
          role: roleTitle.trim() || activeResume?.content.personal.headline || 'Target Role',
          company: company.trim() || calc.offerA.label || 'Employer',
          location: location.trim() || activeResume?.content.personal.location || undefined,
          currentOfferSummary: offerSummary,
          targetComp: askSummary,
          competingOffer: competingNotes.trim() || undefined,
        },
        cancelKey: 'negotiate_offer',
      });

      if (!res.ok || !res.result) {
        addToast({
          title: 'Could not generate negotiation playbook',
          description: res.message || 'Please retry shortly.',
          variant: 'error',
        });
        return;
      }

      setPlaybook(res.result);
      setEditableEmail(res.result.counterOfferEmail);
      addToast({ title: 'Negotiation playbook ready', variant: 'success' });
    } finally {
      setBusy(false);
    }
  };

  const handleCopyEmail = async () => {
    if (!editableEmail || !isPro) return;
    try {
      await navigator.clipboard.writeText(editableEmail);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      addToast({ title: 'Counter-offer email copied', variant: 'success' });
    } catch {
      addToast({ title: 'Copy manually from the editor box', variant: 'warning' });
    }
  };

  const handleDownloadPlaybook = () => {
    if (!playbook || !isPro) return;
    const text = [
      `OFFER NEGOTIATION PLAYBOOK — ${roleTitle || 'Target Role'}`,
      company ? `Company: ${company}` : '',
      '',
      'POSITION SUMMARY',
      playbook.positionSummary,
      '',
      'VERIFIED LEVERAGE POINTS',
      ...playbook.leveragePoints.map((p) => `- ${p}`),
      '',
      'COUNTER-OFFER EMAIL',
      editableEmail,
      '',
      'RECRUITER CALL SCRIPT',
      playbook.recruiterCallScript,
      '',
      'OBJECTION REBUTTALS',
      ...playbook.objections.flatMap((o) => [`Objection: ${o.objection}`, `Rebuttal: ${o.rebuttal}`, '']),
      'NON-SALARY LEVERS',
      ...playbook.nonSalaryPerks.map((p) => `- ${p}`),
    ]
      .filter((line, idx, arr) => line !== '' || arr[idx - 1] !== '')
      .join('\n');

    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    triggerDownload(blob, 'offer_negotiation_playbook.txt');
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <AiConsentDialog
        open={consentOpen}
        onClose={() => setConsentOpen(false)}
        onConsent={async () => {
          await updateAccountProfile({ aiConsent: true });
          setConsentOpen(false);
          void handleGeneratePlaybook();
        }}
      />

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.06em] text-[var(--accent)] uppercase">
            Growth · Compensation &amp; Offers
          </p>
          <h1 className="mt-1 font-display text-3xl font-normal text-[var(--ink)]">
            Salary &amp; Offer Negotiation Studio
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Compare competing offers side by side and generate grounded counter-offer scripts anchored in your real resume impact.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {aiQuota && (
            <span className="font-mono text-xs text-[var(--muted)] tabular-nums">
              AI today: {aiQuota.used}/{aiQuota.limit}
            </span>
          )}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setCalc((p) => makeBaselineForCurrency(p.currency));
              addToast({ title: 'Calculator reset to baseline values', variant: 'default' });
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset numbers
          </Button>
        </div>
      </div>

      {/* Total Compensation & Offer Comparison Calculator */}
      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-4">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="font-display text-xl font-medium text-[var(--ink)]">
              Side-by-Side Total Compensation Calculator
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="offer-currency" className="text-xs text-[var(--muted)]">
              Currency
            </label>
            <Select
              id="offer-currency"
              value={calc.currency}
              onChange={(e) => {
                const nextCurr = e.target.value as OfferCurrency;
                setCalc((prev) => {
                  const prevBase = makeBaselineForCurrency(prev.currency);
                  const unchanged =
                    prev.offerA.base === prevBase.offerA.base &&
                    prev.offerB.base === prevBase.offerB.base;
                  return unchanged ? makeBaselineForCurrency(nextCurr) : { ...prev, currency: nextCurr };
                });
              }}
              className="w-28"
            >
              {(['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD', 'AED'] as OfferCurrency[]).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {/* Net Difference Strip */}
        <div className="mt-5 grid gap-4 border-b border-[var(--line)] pb-5 sm:grid-cols-3">
          <div>
            <div className="text-xs text-[var(--muted)]">Offer A Year-1 Total</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[var(--ink)] tabular-nums">
              {formatCurrency(compA.yearOneTotal, calc.currency)}
            </div>
            <div className="mt-0.5 font-mono text-xs text-[var(--muted)] tabular-nums">
              Steady annual: {formatCurrency(compA.steadyAnnual, calc.currency)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--muted)]">Offer B / Target Year-1 Total</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[var(--ink)] tabular-nums">
              {formatCurrency(compB.yearOneTotal, calc.currency)}
            </div>
            <div className="mt-0.5 font-mono text-xs text-[var(--muted)] tabular-nums">
              Steady annual: {formatCurrency(compB.steadyAnnual, calc.currency)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--muted)]">Net Difference (Offer B vs A)</div>
            <div
              className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                year1Delta >= 0 ? 'text-[var(--accent-ink)]' : 'text-[var(--danger)]'
              }`}
            >
              {year1Delta >= 0 ? '+' : ''}
              {formatCurrency(year1Delta, calc.currency)}
            </div>
            <div className="mt-0.5 font-mono text-xs text-[var(--muted)] tabular-nums">
              Steady delta: {steadyDelta >= 0 ? '+' : ''}
              {formatCurrency(steadyDelta, calc.currency)} / yr
            </div>
          </div>
        </div>

        {/* Side-by-Side Offer Inputs */}
        <div className="mt-5 grid gap-6 md:grid-cols-2">
          {(['offerA', 'offerB'] as const).map((key, idx) => {
            const data = calc[key];
            const breakdown = idx === 0 ? compA : compB;
            return (
              <div
                key={key}
                className="space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <Input
                    value={data.label}
                    onChange={(e) => updateOfferField(key, 'label', e.target.value)}
                    aria-label={`Offer ${idx === 0 ? 'A' : 'B'} label`}
                    className="font-medium"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-[var(--muted)]">Annual Base Salary</label>
                    <Input
                      type="number"
                      min={0}
                      value={data.base}
                      onChange={(e) => updateOfferField(key, 'base', e.target.value)}
                      className="font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--muted)]">
                      Target Bonus % ({formatCurrency(breakdown.annualBonus, calc.currency)})
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={200}
                      value={data.bonusPct}
                      onChange={(e) => updateOfferField(key, 'bonusPct', e.target.value)}
                      className="font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--muted)]">Annualized Equity / RSUs</label>
                    <Input
                      type="number"
                      min={0}
                      value={data.annualEquity}
                      onChange={(e) => updateOfferField(key, 'annualEquity', e.target.value)}
                      className="font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--muted)]">Year-1 Signing Bonus</label>
                    <Input
                      type="number"
                      min={0}
                      value={data.signingBonus}
                      onChange={(e) => updateOfferField(key, 'signingBonus', e.target.value)}
                      className="font-mono tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs text-[var(--muted)]">
                      Annual Relocation / Stipend / Benefits Value
                    </label>
                    <Input
                      type="number"
                      min={0}
                      value={data.benefitsValue}
                      onChange={(e) => updateOfferField(key, 'benefitsValue', e.target.value)}
                      className="font-mono tabular-nums"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* AI Negotiation Playbook */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="space-y-4 p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-medium text-[var(--ink)]">
              Counter-Offer Playbook
            </h2>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E]">
              <Crown className="h-3.5 w-3.5" />
              Pro Suite
            </span>
          </div>
          <p className="text-xs text-[var(--muted)]">
            Grounds every counter-offer email and recruiter call script strictly in your resume deliverables and calculator figures—zero invented benchmarks.
          </p>

          {resumes.length > 0 && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]" htmlFor="neg-resume">
                Source resume (for verified leverage points)
              </label>
              <Select
                id="neg-resume"
                value={activeResume?.id || ''}
                onChange={(e) => setSelectedResumeId(e.target.value)}
              >
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-[var(--muted)]">Target Role</label>
              <Input
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="e.g. Product Engineer"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--muted)]">Company</label>
              <Input
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. FinMetric"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-[var(--muted)]">Location</label>
              <Input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Bengaluru / Remote"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--muted)]">Custom Target Ask</label>
              <Input
                value={targetAsk}
                onChange={(e) => setTargetAsk(e.target.value)}
                placeholder={`Default: ${formatCurrency(compB.yearOneTotal, calc.currency)}`}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[var(--muted)]">
              Competing offer or notice/relocation notes (optional)
            </label>
            <Textarea
              rows={3}
              value={competingNotes}
              onChange={(e) => setCompetingNotes(e.target.value)}
              placeholder="e.g. Holding another final-stage offer; 30-day notice period; open to joining bonus if base band is capped."
            />
          </div>

          <Button
            className="w-full"
            variant="accent"
            disabled={busy}
            onClick={() => void handleGeneratePlaybook()}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {busy ? 'Building playbook...' : 'Generate Counter-Offer Playbook'}
          </Button>
        </Card>

        <div className="space-y-4 lg:col-span-7">
          {!playbook ? (
            <Card className="p-10 text-center">
              <MessageSquareText className="mx-auto h-8 w-8 text-[var(--accent)]" />
              <h3 className="mt-3 font-display text-xl font-medium text-[var(--ink)]">
                Turn your offer numbers into a clear ask
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-[var(--muted)]">
                Enter Offer A and your target package above, pick a resume, and generate a ready-to-send email, phone script, and objection rebuttals.
              </p>
              <div className="mt-4 text-xs text-[var(--muted)]">
                Includes counter-offer email · Live call script · Band-cap rebuttal scripts
              </div>
            </Card>
          ) : (
            <Card className="space-y-5 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-ink)] uppercase">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Grounded Playbook Ready</span>
                </div>
                <div className="flex items-center gap-2">
                  {isPro ? (
                    <>
                      <Button size="sm" variant="secondary" onClick={() => void handleCopyEmail()}>
                        {copied ? <Check className="h-3.5 w-3.5 text-[var(--accent)]" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied ? 'Copied' : 'Copy email'}
                      </Button>
                      <Button size="sm" variant="secondary" onClick={handleDownloadPlaybook}>
                        <Download className="h-3.5 w-3.5" />
                        Download TXT
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" variant="accent" onClick={() => navigate('/app/upgrade')}>
                      <Crown className="h-3.5 w-3.5" />
                      Unlock Full Kit with Pro
                    </Button>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
                <div className="text-xs font-semibold text-[var(--muted)] uppercase">Positioning Strategy</div>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink)]">{playbook.positionSummary}</p>
              </div>

              <div>
                <div className="text-xs font-semibold text-[var(--muted)] uppercase">Verified Resume Leverage Points</div>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[var(--ink)]">
                  {playbook.leveragePoints.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
              </div>

              {/* Tabs: Email / Call Script / Rebuttals */}
              <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-2">
                {(
                  [
                    { id: 'email', label: 'Counter-Offer Email' },
                    { id: 'script', label: 'Recruiter Call Script' },
                    { id: 'objections', label: `Objection Rebuttals (${playbook.objections.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      activeTab === t.id
                        ? 'bg-[var(--ink)] text-[var(--bg)]'
                        : 'text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {activeTab === 'email' && (
                <div>
                  {isPro ? (
                    <Textarea
                      rows={10}
                      value={editableEmail}
                      onChange={(e) => setEditableEmail(e.target.value)}
                      className="text-sm leading-relaxed"
                    />
                  ) : (
                    <div className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
                      <p className="line-clamp-4 text-sm leading-relaxed text-[var(--ink)]">{editableEmail}</p>
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-3">
                        <span className="flex items-center gap-1.5 text-xs text-[var(--muted)]">
                          <Lock className="h-3.5 w-3.5 text-[#0F766E]" />
                          Upgrade to Pro to unlock full editable templates, one-click Copy, Call Scripts &amp; Rebuttals.
                        </span>
                        <Button size="sm" variant="accent" onClick={() => navigate('/app/upgrade')}>
                          Upgrade to Pro
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'script' && (
                <div>
                  {isPro ? (
                    <pre className="whitespace-pre-wrap rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4 font-sans text-sm leading-relaxed text-[var(--ink)]">
                      {playbook.recruiterCallScript}
                    </pre>
                  ) : (
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-5 text-center">
                      <Lock className="mx-auto h-5 w-5 text-[#0F766E]" />
                      <div className="mt-2 text-sm font-medium text-[var(--ink)]">
                        Recruiter Call Script included in Pro
                      </div>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        Get word-for-word phone talking points tailored to your offer numbers.
                      </p>
                      <Button size="sm" variant="accent" className="mt-3" onClick={() => navigate('/app/upgrade')}>
                        Unlock with Pro
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'objections' && (
                <div className="space-y-3">
                  {isPro ? (
                    playbook.objections.map((obj, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4 text-sm"
                      >
                        <div className="font-semibold text-[var(--ink)]">If they say: &ldquo;{obj.objection}&rdquo;</div>
                        <p className="mt-1.5 text-[var(--muted)]">{obj.rebuttal}</p>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-5 text-center">
                      <Lock className="mx-auto h-5 w-5 text-[#0F766E]" />
                      <div className="mt-2 text-sm font-medium text-[var(--ink)]">
                        Band-cap &amp; timing objection rebuttals included in Pro
                      </div>
                      <Button size="sm" variant="accent" className="mt-3" onClick={() => navigate('/app/upgrade')}>
                        Unlock with Pro
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {playbook.nonSalaryPerks.length > 0 && (
                <div className="border-t border-[var(--line)] pt-4">
                  <div className="text-xs font-semibold text-[var(--muted)] uppercase">
                    Alternative Levers If Base Band Is Fixed
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--ink)]">
                    {playbook.nonSalaryPerks.map((perk, idx) => (
                      <span key={idx}>· {perk}</span>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>

      <div className="text-xs text-[var(--muted)]">
        Have a finalized offer ready to track?{' '}
        <Link to="/app/applications" className="font-medium text-[var(--accent-ink)] hover:underline">
          Log it in your Application Tracker →
        </Link>
      </div>
    </div>
  );
};
