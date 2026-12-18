import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  Loader2,
  Network,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { Button, Card, EmptyState, Input, Select, StatusChip, Textarea } from '../components/ui/Primitives';
import { AiConsentDialog } from '../modules/ai/AiConsentDialog';
import { invokeAiAction } from '../modules/ai/aiClient';
import { buildSkillEvidenceMap, runResumeTruthCheck } from '../modules/growth/truthAndEvidence';
import { serializeResumePlainText } from '../modules/health/healthEngine';
import { listClaims } from '../services/dataService';
import { useAuthStore } from '../stores/useAuthStore';
import { useResumeStore } from '../stores/useResumeStore';
import { useUiStore } from '../stores/useUiStore';
import { Claim, RecruiterPersona } from '../types/resume';

interface RecruiterSimResult {
  personaLabel: string;
  firstImpression: string;
  strengths: string[];
  weaknesses: string[];
  interviewQuestions: string[];
  actionableNextSteps: string[];
}

const PERSONAS: Array<{ id: RecruiterPersona; title: string; subtitle: string }> = [
  {
    id: 'hr',
    title: 'HR / Talent Screener',
    subtitle: '20-second scan clarity, career story, and role alignment',
  },
  {
    id: 'technical',
    title: 'Technical Hiring Manager',
    subtitle: 'Execution depth, verified tools, and ownership in projects',
  },
  {
    id: 'domain',
    title: 'Domain Specialist',
    subtitle: 'Clinical, regulatory, software, or academic terminology & rigor',
  },
];

export const GrowthPage: React.FC = () => {
  const { profile, getStorageContext, updateAccountProfile } = useAuthStore();
  const { resumes, loadResumes } = useResumeStore();
  const { addToast, aiQuota } = useUiStore();

  const [tab, setTab] = useState<'recruiter' | 'truth' | 'evidence'>('recruiter');
  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [claims, setClaims] = useState<Claim[]>([]);

  // Recruiter Simulation state
  const [persona, setPersona] = useState<RecruiterPersona>('hr');
  const [targetRole, setTargetRole] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [simLoading, setSimLoading] = useState(false);
  const [simResult, setSimResult] = useState<RecruiterSimResult | null>(null);

  // Evidence filter
  const [evidenceFilter, setEvidenceFilter] = useState<'all' | 'strong' | 'supported' | 'unbacked'>('all');

  const [consentOpen, setConsentOpen] = useState(false);
  const [pendingSim, setPendingSim] = useState(false);

  useEffect(() => {
    const ctx = getStorageContext();
    if (!ctx) return;
    if (resumes.length === 0) void loadResumes(ctx);
    void listClaims(ctx).then(setClaims).catch(() => {});
  }, [getStorageContext, loadResumes, resumes.length]);

  useEffect(() => {
    if (!selectedResumeId && resumes.length > 0) {
      setSelectedResumeId(resumes[0].id);
    }
  }, [resumes, selectedResumeId]);

  const activeResume = useMemo(
    () => resumes.find((r) => r.id === selectedResumeId) || resumes[0] || null,
    [resumes, selectedResumeId]
  );

  const truthReport = useMemo(() => {
    if (!activeResume) return null;
    return runResumeTruthCheck(activeResume, claims);
  }, [activeResume, claims]);

  const evidenceItems = useMemo(() => {
    if (!activeResume) return [];
    return buildSkillEvidenceMap(activeResume, claims);
  }, [activeResume, claims]);

  const filteredEvidence = useMemo(() => {
    if (evidenceFilter === 'all') return evidenceItems;
    return evidenceItems.filter((item) => item.strength === evidenceFilter);
  }, [evidenceItems, evidenceFilter]);

  const runSimulation = async () => {
    if (!activeResume) return;
    if (!profile?.aiConsent) {
      setPendingSim(true);
      setConsentOpen(true);
      return;
    }

    setSimLoading(true);
    try {
      const res = await invokeAiAction<RecruiterSimResult>({
        action: 'recruiterSimulation',
        text: serializeResumePlainText(activeResume),
        context: {
          persona,
          role: targetRole.trim() || undefined,
          jobDescription: jobDescription.trim() || undefined,
        },
      });
      if (!res.ok || !res.result) {
        addToast({
          title: 'Simulation failed',
          description: res.message || 'Please try again.',
          variant: 'error',
        });
        return;
      }
      setSimResult(res.result);
    } finally {
      setSimLoading(false);
    }
  };

  if (resumes.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <EmptyState
          icon={<UserCheck className="h-6 w-6" />}
          title="Create a resume to unlock Growth & Audits"
          description="Run Recruiter Simulations, cross-check timeline and claim consistency with Resume Truth Checker, and inspect your Skill Evidence Map."
          action={
            <Link to="/app">
              <Button>Go to Resumes</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const strongCount = evidenceItems.filter((e) => e.strength === 'strong').length;
  const supportedCount = evidenceItems.filter((e) => e.strength === 'supported').length;
  const unbackedCount = evidenceItems.filter((e) => e.strength === 'unbacked').length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.06em] text-[var(--accent)] uppercase">
            Growth · Phase 5 Quality & Credibility
          </p>
          <h1 className="mt-1 font-display text-3xl font-normal text-[var(--ink)]">
            Recruiter Review, Truth Check & Skill Evidence
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Stress-test how evaluators read your resume, audit timeline and metric consistency, and verify proof behind every skill.
          </p>
        </div>

        <div className="w-full sm:w-64">
          <label className="mb-1 block text-xs font-medium text-[var(--muted)]" htmlFor="growth-resume">
            Evaluating resume
          </label>
          <Select
            id="growth-resume"
            value={activeResume?.id || ''}
            onChange={(e) => {
              setSelectedResumeId(e.target.value);
              setSimResult(null);
            }}
          >
            {resumes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-[var(--line)] pb-4">
        {[
          { id: 'recruiter' as const, label: 'Recruiter Simulation', icon: UserCheck },
          {
            id: 'truth' as const,
            label: `Resume Truth Checker${truthReport && (truthReport.conflictCount + truthReport.reviewCount) > 0 ? ` (${truthReport.conflictCount + truthReport.reviewCount})` : ''}`,
            icon: ClipboardCheck,
          },
          { id: 'evidence' as const, label: `Skill Evidence Map (${evidenceItems.length})`, icon: Network },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors ${
                active
                  ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]'
                  : 'border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: RECRUITER SIMULATION */}
      {tab === 'recruiter' && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <Card className="space-y-4 p-5 lg:col-span-5">
            <div>
              <div className="text-xs font-medium text-[var(--muted)]">Evaluator persona</div>
              <div className="mt-2 space-y-2">
                {PERSONAS.map((p) => {
                  const active = persona === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPersona(p.id)}
                      className={`w-full rounded-2xl border p-3 text-left transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]/45'
                          : 'border-[var(--line)] bg-[var(--bg)] hover:border-[var(--line-strong)]'
                      }`}
                    >
                      <div className="text-sm font-semibold text-[var(--ink)]">{p.title}</div>
                      <div className="mt-0.5 text-xs text-[var(--muted)]">{p.subtitle}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]" htmlFor="sim-role">
                Target role (optional)
              </label>
              <Input
                id="sim-role"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Junior Clinical Research Associate"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]" htmlFor="sim-jd">
                Job description context (optional)
              </label>
              <Textarea
                id="sim-jd"
                rows={4}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste key responsibilities if you want feedback tailored to a specific opening..."
              />
            </div>

            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--muted)]">
              <strong className="text-[var(--ink)]">Honest evaluation policy:</strong> This simulation highlights concrete strengths, gaps, and likely interview probes—never fake hiring percentages or pass/fail predictions.
            </div>

            <Button className="w-full" variant="accent" disabled={simLoading} onClick={() => void runSimulation()}>
              {simLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {simLoading ? 'Running evaluator review...' : 'Run Recruiter Simulation'}
            </Button>
            {aiQuota && (
              <div className="text-center font-mono text-[11px] text-[var(--muted)]">
                AI quota today: {aiQuota.used}/{aiQuota.limit}
              </div>
            )}
          </Card>

          <div className="space-y-4 lg:col-span-7">
            {simResult ? (
              <>
                <Card className="p-5">
                  <div className="text-xs font-semibold tracking-[0.05em] text-[var(--accent)] uppercase">
                    {simResult.personaLabel}
                  </div>
                  <h2 className="mt-1 font-display text-xl font-medium text-[var(--ink)]">
                    First-impression scan
                  </h2>
                  <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink)]">
                    {simResult.firstImpression}
                  </p>
                </Card>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Card className="p-5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-ink)]">
                      <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" />
                      <span>What stands out</span>
                    </div>
                    <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[var(--ink)]">
                      {simResult.strengths.map((s, i) => (
                        <li key={i}>• {s}</li>
                      ))}
                    </ul>
                  </Card>

                  <Card className="p-5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[var(--warn)]">
                      <AlertTriangle className="h-4 w-4" />
                      <span>Gaps & questions raised</span>
                    </div>
                    <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[var(--ink)]">
                      {simResult.weaknesses.map((w, i) => (
                        <li key={i}>• {w}</li>
                      ))}
                    </ul>
                  </Card>
                </div>

                <Card className="p-5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                    <HelpCircle className="h-4 w-4 text-[var(--accent)]" />
                    <span>Questions this evaluator would likely ask you</span>
                  </div>
                  <ul className="mt-3 space-y-2 text-sm text-[var(--muted)]">
                    {simResult.interviewQuestions.map((q, i) => (
                      <li key={i} className="rounded-xl bg-[var(--bg)] px-3.5 py-2.5 text-[var(--ink)]">
                        {i + 1}. {q}
                      </li>
                    ))}
                  </ul>
                </Card>

                {simResult.actionableNextSteps.length > 0 && (
                  <Card className="p-5">
                    <div className="text-sm font-semibold text-[var(--ink)]">Practical improvements</div>
                    <ul className="mt-2.5 space-y-1.5 text-xs text-[var(--muted)]">
                      {simResult.actionableNextSteps.map((step, i) => (
                        <li key={i}>• {step}</li>
                      ))}
                    </ul>
                  </Card>
                )}
              </>
            ) : (
              <Card className="flex h-full min-h-[360px] flex-col items-center justify-center p-8 text-center">
                <UserCheck className="h-8 w-8 text-[var(--muted)]" />
                <h2 className="mt-3 font-display text-xl font-medium text-[var(--ink)]">
                  See your resume through an evaluator’s eyes
                </h2>
                <p className="mt-2 max-w-md text-sm text-[var(--muted)]">
                  Choose HR, Technical, or Domain Specialist on the left to get candid strengths, blind spots, and realistic interview probes grounded strictly in your resume.
                </p>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: RESUME TRUTH CHECKER */}
      {tab === 'truth' && truthReport && (
        <div className="mt-6 space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="p-4">
              <div className="text-xs text-[var(--muted)]">Clear checks</div>
              <div className="mt-1 font-display text-3xl text-[var(--accent)]">{truthReport.clearCount}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-[var(--muted)]">Items to review</div>
              <div className="mt-1 font-display text-3xl text-[var(--warn)]">{truthReport.reviewCount}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-[var(--muted)]">Date conflicts</div>
              <div className="mt-1 font-display text-3xl text-[var(--danger)]">{truthReport.conflictCount}</div>
            </Card>
          </div>

          <div className="space-y-3">
            {truthReport.findings.map((f) => (
              <Card key={f.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="max-w-2xl">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
                      <h2 className="font-display text-lg font-medium text-[var(--ink)]">{f.title}</h2>
                    </div>
                    <p className="mt-1 text-sm text-[var(--muted)]">{f.explanation}</p>
                  </div>
                  <StatusChip
                    tone={f.severity === 'clear' ? 'pass' : f.severity === 'conflict' ? 'fix' : 'review'}
                    label={f.severity === 'clear' ? 'Clear' : f.severity === 'conflict' ? 'Conflict' : 'Review'}
                  />
                </div>

                {f.items.length > 0 && (
                  <ul className="mt-4 space-y-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5 text-xs text-[var(--ink)]">
                    {f.items.map((item, idx) => (
                      <li key={idx}>• {item}</li>
                    ))}
                  </ul>
                )}
              </Card>
            ))}
          </div>

          <div className="flex flex-wrap gap-3">
            {activeResume && (
              <Link to={`/app/resumes/${activeResume.id}`}>
                <Button variant="secondary">Open in Builder</Button>
              </Link>
            )}
            <Link to="/app/import">
              <Button variant="accent">
                <ShieldCheck className="h-4 w-4" />
                Import &amp; verify records
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* TAB 3: SKILL EVIDENCE MAP */}
      {tab === 'evidence' && (
        <div className="mt-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'all' as const, label: `All (${evidenceItems.length})` },
                { id: 'unbacked' as const, label: `Needs evidence (${unbackedCount})` },
                { id: 'supported' as const, label: `Single source (${supportedCount})` },
                { id: 'strong' as const, label: `Strong evidence (${strongCount})` },
              ].map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setEvidenceFilter(chip.id)}
                  className={`min-h-[38px] rounded-full border px-4 text-xs font-medium transition-colors ${
                    evidenceFilter === chip.id
                      ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]'
                      : 'border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {filteredEvidence.length === 0 ? (
            <Card className="p-8 text-center text-sm text-[var(--muted)]">
              No skills match this filter. Add skills to your resume to map supporting evidence.
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredEvidence.map((item) => (
                <Card key={item.skill} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display text-lg font-medium text-[var(--ink)]">{item.skill}</h3>
                    <StatusChip
                      tone={
                        item.strength === 'strong'
                          ? 'pass'
                          : item.strength === 'supported'
                            ? 'neutral'
                            : 'review'
                      }
                      label={
                        item.strength === 'strong'
                          ? 'Strong (2+)'
                          : item.strength === 'supported'
                            ? 'Supported'
                            : 'Needs proof'
                      }
                    />
                  </div>
                  {item.sources.length === 0 ? (
                    <p className="mt-2 text-xs text-[var(--muted)]">
                      Listed in Skills without a matching mention in Experience, Projects, Internships, Certifications, or saved history. Add a concrete bullet or remove it if untested.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-1.5 text-xs">
                      {item.sources.map((src, i) => (
                        <li
                          key={i}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg)] px-2.5 py-1.5"
                        >
                          <span className="truncate font-medium text-[var(--ink)]">{src.label}</span>
                          <span className="shrink-0 font-mono text-[10px] text-[var(--accent)] uppercase">
                            {src.kind}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      <AiConsentDialog
        open={consentOpen}
        onClose={() => {
          setConsentOpen(false);
          setPendingSim(false);
        }}
        onConsent={async () => {
          await updateAccountProfile({ aiConsent: true });
          setConsentOpen(false);
          if (pendingSim) {
            setPendingSim(false);
            void runSimulation();
          }
        }}
      />
    </div>
  );
};
