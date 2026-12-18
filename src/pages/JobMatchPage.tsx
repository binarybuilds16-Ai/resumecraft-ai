import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  CopyPlus,
  Crown,
  Loader2,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { AnimatedBar, MOTION_EASE } from '../components/motion/MotionPrimitives';
import { Button, Card, Input, SkeletonBlock, StatusChip, Textarea } from '../components/ui/Primitives';
import { invokeAiAction } from '../modules/ai/aiClient';
import { AiConsentDialog } from '../modules/ai/AiConsentDialog';
import { serializeResumePlainText } from '../modules/health/healthEngine';
import { analyzeJobMatch } from '../modules/match/jdMatcher';
import { createJobMatchDoc } from '../services/dataService';
import { useAuthStore } from '../stores/useAuthStore';
import { useResumeStore } from '../stores/useResumeStore';
import { useUiStore } from '../stores/useUiStore';
import { createId, Resume } from '../types/resume';

interface AiMatchResult {
  summarySuggestion: string;
  relevantHighlights: string[];
  gapNotes: string[];
  questions: string[];
}

interface BulletRewriteItem {
  id: string;
  section: 'experience' | 'internships' | 'research' | 'projects';
  itemTitle: string;
  originalBullet: string;
  tailoredBullet: string;
  matchedKeywords: string[];
  rationale: string;
}

interface TailorBulletsResult {
  rewrites: BulletRewriteItem[];
  skillHighlightTip: string;
  questions: string[];
}

function collectCandidateBullets(resume: Resume) {
  const out: Array<{
    id: string;
    section: 'experience' | 'internships' | 'research' | 'projects';
    itemTitle: string;
    text: string;
  }> = [];

  const pushExp = (
    items: Resume['content']['experience'],
    section: 'experience' | 'internships' | 'research'
  ) => {
    for (const item of items) {
      const title = [item.role, item.org].filter(Boolean).join(' · ') || 'Experience';
      for (const b of item.bullets || []) {
        if (b.text.trim()) {
          out.push({ id: b.id, section, itemTitle: title, text: b.text.trim() });
        }
      }
    }
  };

  pushExp(resume.content.experience, 'experience');
  pushExp(resume.content.internships, 'internships');
  pushExp(resume.content.research, 'research');

  for (const proj of resume.content.projects) {
    const title = proj.name || 'Project';
    for (const b of proj.bullets || []) {
      if (b.text.trim()) {
        out.push({ id: b.id, section: 'projects', itemTitle: title, text: b.text.trim() });
      }
    }
  }

  return out.slice(0, 12);
}

export const JobMatchPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getStorageContext, profile, plan, isGuest, updateAccountProfile } = useAuthStore();
  const { activeResume, loadingActive, loadActiveResume, duplicateResume, mutateActiveResume } =
    useResumeStore();
  const { addToast, trackEvent } = useUiStore();
  const isPro = !isGuest && plan === 'pro';

  const [roleTitle, setRoleTitle] = useState('');
  const [company, setCompany] = useState('');
  const [jdText, setJdText] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiResult, setAiResult] = useState<AiMatchResult | null>(null);
  const [acceptSummary, setAcceptSummary] = useState(false);

  const [bulletBusy, setBulletBusy] = useState(false);
  const [bulletResult, setBulletResult] = useState<TailorBulletsResult | null>(null);
  const [acceptedBulletIds, setAcceptedBulletIds] = useState<Set<string>>(new Set());

  const [consentOpen, setConsentOpen] = useState(false);
  const [pendingConsentAction, setPendingConsentAction] = useState<'summary' | 'bullets' | null>(null);
  const [creatingTailored, setCreatingTailored] = useState(false);

  useEffect(() => {
    const ctx = getStorageContext();
    if (ctx && id) void loadActiveResume(ctx, id);
  }, [getStorageContext, id, loadActiveResume]);

  const analysis = useMemo(() => {
    if (!activeResume || !jdText.trim()) return null;
    return analyzeJobMatch(activeResume, jdText);
  }, [activeResume, jdText]);

  const candidateBullets = useMemo(() => {
    if (!activeResume) return [];
    return collectCandidateBullets(activeResume);
  }, [activeResume]);

  const runAiAssist = async () => {
    if (!activeResume || !analysis || !jdText.trim()) return;
    if (!profile?.aiConsent) {
      setPendingConsentAction('summary');
      setConsentOpen(true);
      return;
    }

    setAiBusy(true);
    setAiResult(null);
    setAcceptSummary(false);

    const res = await invokeAiAction<AiMatchResult>({
      action: 'matchJob',
      text: serializeResumePlainText(activeResume),
      context: {
        jobDescription: jdText,
        missingKeywords: analysis.missingKeywords,
      },
      cancelKey: 'match_job',
    });

    setAiBusy(false);

    if (!res.ok || !res.result) {
      if (res.code !== 'ABORTED') {
        addToast({ title: 'AI match assist unavailable', description: res.message, variant: 'error' });
      }
      return;
    }
    setAiResult(res.result);
  };

  const runTailorBullets = async () => {
    if (!activeResume || !analysis || !jdText.trim() || candidateBullets.length === 0) return;
    if (!profile?.aiConsent) {
      setPendingConsentAction('bullets');
      setConsentOpen(true);
      return;
    }

    setBulletBusy(true);
    setBulletResult(null);
    setAcceptedBulletIds(new Set());

    const res = await invokeAiAction<TailorBulletsResult>({
      action: 'tailorResumeBullets',
      text: JSON.stringify(candidateBullets),
      context: {
        role: roleTitle.trim() || undefined,
        jobDescription: jdText,
        missingKeywords: analysis.matchedKeywords.concat(analysis.missingKeywords.slice(0, 8)),
      },
      cancelKey: 'tailor_bullets',
    });

    setBulletBusy(false);

    if (!res.ok || !res.result) {
      if (res.code !== 'ABORTED') {
        addToast({ title: 'Bullet tailoring unavailable', description: res.message, variant: 'error' });
      }
      return;
    }

    setBulletResult(res.result);
    if (res.result.rewrites.length > 0) {
      const initialIds = isPro
        ? res.result.rewrites.map((rw) => rw.id)
        : [res.result.rewrites[0].id];
      setAcceptedBulletIds(new Set(initialIds));
    }
    if (res.guardrailWarning) {
      addToast({ title: 'Fact-check applied', description: res.guardrailWarning, variant: 'warning' });
    }
  };

  const toggleBulletSelection = (bulletId: string) => {
    setAcceptedBulletIds((prev) => {
      const next = new Set(prev);
      if (next.has(bulletId)) {
        next.delete(bulletId);
        return next;
      }
      if (!isPro && next.size >= 1) {
        addToast({
          title: 'Free plan allows 1 bullet rewrite per apply',
          description: 'Upgrade to Pro to batch-apply every tailored bullet at once.',
          variant: 'warning',
        });
        return prev;
      }
      next.add(bulletId);
      return next;
    });
  };

  const handleCreateTailored = async () => {
    const ctx = getStorageContext();
    if (!ctx || !activeResume || !analysis) return;

    setCreatingTailored(true);
    try {
      const jobId = createId('job');
      await createJobMatchDoc(ctx, {
        id: jobId,
        resumeId: activeResume.id,
        title: roleTitle.trim() || 'Target Role',
        company: company.trim() || undefined,
        description: jdText,
        matchPercent: analysis.matchPercent,
        matchedKeywords: analysis.matchedKeywords,
        missingKeywords: analysis.missingKeywords,
      });

      const suffix = [roleTitle.trim(), company.trim()].filter(Boolean).join(' · ') || 'Tailored';
      let targetResumeId = activeResume.id;

      try {
        const cloned = await duplicateResume(ctx, activeResume, `${activeResume.title} — ${suffix}`);
        targetResumeId = cloned.id;
        await loadActiveResume(ctx, cloned.id);
      } catch (err) {
        if (err instanceof Error && err.message === 'GUEST_LIMIT') {
          addToast({
            title: 'Updated active guest resume',
            description: 'Guest mode supports up to 5 local resumes; sign in free to save unlimited cloud versions.',
            variant: 'warning',
          });
        } else {
          throw err;
        }
      }

      const acceptedMap = new Map<string, string>();
      if (bulletResult) {
        for (const rw of bulletResult.rewrites) {
          if (acceptedBulletIds.has(rw.id)) {
            acceptedMap.set(rw.id, rw.tailoredBullet);
          }
        }
      }

      const hasChanges = (acceptSummary && Boolean(aiResult?.summarySuggestion)) || acceptedMap.size > 0;

      mutateActiveResume(
        ctx,
        (prev) => {
          prev.jobDescriptionId = jobId;
          if (acceptSummary && aiResult?.summarySuggestion) {
            prev.content.summary = aiResult.summarySuggestion;
          }
          if (acceptedMap.size > 0) {
            const patchBullets = (items: Resume['content']['experience']) => {
              for (const item of items) {
                for (const b of item.bullets) {
                  const nextText = acceptedMap.get(b.id);
                  if (nextText) {
                    if (!b.original) b.original = b.text;
                    b.text = nextText;
                    b.aiEdited = true;
                  }
                }
              }
            };
            patchBullets(prev.content.experience);
            patchBullets(prev.content.internships);
            patchBullets(prev.content.research);
            for (const proj of prev.content.projects) {
              for (const b of proj.bullets) {
                const nextText = acceptedMap.get(b.id);
                if (nextText) {
                  if (!b.original) b.original = b.text;
                  b.text = nextText;
                  b.aiEdited = true;
                }
              }
            }
          }
          return prev;
        },
        hasChanges
      );

      if (acceptSummary && aiResult?.summarySuggestion) {
        trackEvent('ai_action_accepted', { type: 'matchJobSummary' });
      }
      if (acceptedMap.size > 0) {
        trackEvent('ai_action_accepted', { type: 'tailorResumeBullets', count: acceptedMap.size });
      }

      addToast({
        title: acceptedMap.size > 0
          ? `Tailored resume ready (${acceptedMap.size} bullet${acceptedMap.size > 1 ? 's' : ''} updated)`
          : 'Tailored resume ready',
        variant: 'success',
      });
      navigate(`/app/resumes/${targetResumeId}`);
    } catch {
      addToast({ title: 'Could not create tailored version', variant: 'error' });
    } finally {
      setCreatingTailored(false);
    }
  };

  if (loadingActive) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-6">
        <SkeletonBlock className="h-10 w-1/3" />
        <SkeletonBlock className="h-72 w-full" />
      </div>
    );
  }

  if (!activeResume) {
    return (
      <div className="mx-auto max-w-lg p-10 text-center">
        <h1 className="font-display text-2xl font-medium">Resume not found</h1>
        <Button className="mt-6" onClick={() => navigate('/app')}>
          Back to dashboard
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <AiConsentDialog
        open={consentOpen}
        onClose={() => {
          setConsentOpen(false);
          setPendingConsentAction(null);
        }}
        onConsent={async () => {
          await updateAccountProfile({ aiConsent: true });
          setConsentOpen(false);
          const next = pendingConsentAction;
          setPendingConsentAction(null);
          if (next === 'bullets') void runTailorBullets();
          else void runAiAssist();
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to={`/app/resumes/${activeResume.id}`}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]"
            aria-label="Back to builder"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="font-display text-2xl font-normal text-[var(--ink)] sm:text-3xl">
              Job Description Match
            </h1>
            <p className="text-sm text-[var(--muted)]">Comparing against: {activeResume.title}</p>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Paste JD Panel */}
        <Card className="p-6 lg:col-span-5">
          <h2 className="font-display text-xl font-medium text-[var(--ink)]">Target role</h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Paste the job description below. Missing requirements are shown as honest gaps—never invented or silently inserted.
          </p>

          <div className="mt-4 space-y-3">
            <Input
              placeholder="Role title (e.g. Clinical Research Coordinator)"
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
            />
            <Input
              placeholder="Company (optional)"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
            />
            <Textarea
              rows={11}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="Paste the full job description here..."
            />
          </div>

          <div className="mt-4 space-y-2">
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                disabled={!analysis || analysis.totalKeywords === 0 || aiBusy}
                onClick={() => void runAiAssist()}
                className="flex-1"
              >
                {aiBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                )}
                Summary notes
              </Button>
              <Button
                variant="secondary"
                disabled={!analysis || analysis.totalKeywords === 0 || candidateBullets.length === 0 || bulletBusy}
                onClick={() => void runTailorBullets()}
                className="flex-1"
              >
                {bulletBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wand2 className="h-4 w-4 text-[#0F766E]" />
                )}
                Rewrite bullets
              </Button>
            </div>
            <Button
              disabled={!analysis || analysis.totalKeywords === 0 || creatingTailored}
              onClick={() => void handleCreateTailored()}
              className="w-full"
            >
              <CopyPlus className="h-4 w-4" />
              {creatingTailored
                ? 'Creating tailored version...'
                : acceptedBulletIds.size > 0
                  ? `Create tailored copy (+${acceptedBulletIds.size} bullet${acceptedBulletIds.size > 1 ? 's' : ''})`
                  : 'Create tailored version'}
            </Button>
          </div>
        </Card>

        {/* Transparent Match Results */}
        <div className="space-y-5 lg:col-span-7">
          {!analysis || analysis.totalKeywords === 0 ? (
            <Card className="p-10 text-center">
              <p className="font-display text-xl font-medium text-[var(--ink)]">
                Paste a job description to see coverage
              </p>
              <p className="mt-2 text-sm text-[var(--muted)]">
                We extract key requirements deterministically first, show you the exact formula, and separate matched terms from honest skill gaps.
              </p>
            </Card>
          ) : (
            <>
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, ease: MOTION_EASE }}
              >
                <Card glass className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-semibold tracking-[0.06em] text-[var(--accent)] uppercase">
                        Keyword Coverage
                      </div>
                      <div className="mt-1 font-display text-4xl font-normal text-[var(--ink)] tabular-nums">
                        {analysis.matchPercent}%
                      </div>
                    </div>
                    <StatusChip
                      tone={
                        analysis.matchPercent >= 70
                          ? 'pass'
                          : analysis.matchPercent >= 40
                            ? 'review'
                            : 'fix'
                      }
                      label={`${analysis.matchedKeywords.length} of ${analysis.totalKeywords} matched`}
                    />
                  </div>
                  <div className="mt-4">
                    <AnimatedBar
                      percent={analysis.matchPercent}
                      colorClass={
                        analysis.matchPercent >= 70
                          ? 'bg-[var(--accent)]'
                          : analysis.matchPercent >= 40
                            ? 'bg-[#D97706]'
                            : 'bg-[var(--danger)]'
                      }
                      label="Job description keyword coverage"
                    />
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-[var(--muted)]">
                    {analysis.formulaExplanation}
                  </p>

                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-ink)]">
                        <CheckCircle2 className="h-4 w-4" />
                        Present in your resume ({analysis.matchedKeywords.length})
                      </div>
                      <div className="mt-2.5 text-sm leading-relaxed text-[var(--ink)]">
                        {analysis.matchedKeywords.length > 0
                          ? analysis.matchedKeywords.join(' · ')
                          : 'None detected yet'}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--warn-ink)]">
                        <AlertTriangle className="h-4 w-4" />
                        Gaps — not in your resume ({analysis.missingKeywords.length})
                      </div>
                      <div className="mt-2.5 text-sm leading-relaxed text-[var(--muted)]">
                        {analysis.missingKeywords.length > 0
                          ? analysis.missingKeywords.join(' · ')
                          : 'No missing keywords detected'}
                      </div>
                      <p className="mt-2 text-[11px] text-[var(--muted)]">
                        Only add a missing keyword if you genuinely have experience with it.
                      </p>
                    </div>
                  </div>
                </Card>
              </motion.div>

              {/* Pro 1-Click Bullet-by-Bullet Tailoring Diff */}
              {bulletResult && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, ease: MOTION_EASE }}
                >
                  <Card className="space-y-4 p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-display text-xl font-medium text-[var(--ink)]">
                            Bullet-by-Bullet JD Tailoring
                          </h3>
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E]">
                            <Crown className="h-3.5 w-3.5" />
                            Pro Batch Apply
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--muted)]">
                          Side-by-side diffs preserve every metric and tool from your original resume. Originals remain 1-click reversible.
                        </p>
                      </div>
                      {bulletResult.rewrites.length > 1 && (
                        isPro ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              if (acceptedBulletIds.size === bulletResult.rewrites.length) {
                                setAcceptedBulletIds(new Set());
                              } else {
                                setAcceptedBulletIds(new Set(bulletResult.rewrites.map((r) => r.id)));
                              }
                            }}
                          >
                            {acceptedBulletIds.size === bulletResult.rewrites.length ? 'Clear all' : 'Select all'}
                          </Button>
                        ) : (
                          <Button size="sm" variant="accent" onClick={() => navigate('/app/upgrade')}>
                            Unlock batch apply ({bulletResult.rewrites.length})
                          </Button>
                        )
                      )}
                    </div>

                    {bulletResult.rewrites.length === 0 ? (
                      <p className="text-sm text-[var(--muted)]">
                        No bullet changes were needed — your existing bullets already reflect the verified facts accurately.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {bulletResult.rewrites.map((rw) => {
                          const selected = acceptedBulletIds.has(rw.id);
                          return (
                            <div
                              key={rw.id}
                              className={`rounded-2xl border p-4 transition-colors ${
                                selected
                                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/25'
                                  : 'border-[var(--line)] bg-[var(--bg)]'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-[var(--ink)]">
                                  {rw.section.toUpperCase()} · {rw.itemTitle || 'Entry'}
                                </span>
                                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--accent-ink)]">
                                  <input
                                    type="checkbox"
                                    checked={selected}
                                    onChange={() => toggleBulletSelection(rw.id)}
                                  />
                                  <span>{selected ? 'Will apply to tailored copy' : 'Include rewrite'}</span>
                                </label>
                              </div>

                              <div className="mt-3 grid gap-3 md:grid-cols-2">
                                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
                                  <div className="text-[11px] font-medium text-[var(--muted)]">Original</div>
                                  <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                                    {rw.originalBullet}
                                  </p>
                                </div>
                                <div className="rounded-xl border border-[var(--accent)]/35 bg-[var(--surface)] p-3">
                                  <div className="text-[11px] font-semibold text-[var(--accent-ink)]">
                                    Tailored for JD
                                  </div>
                                  <p className="mt-1 text-xs leading-relaxed text-[var(--ink)]">
                                    {rw.tailoredBullet}
                                  </p>
                                </div>
                              </div>

                              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
                                <span>{rw.rationale}</span>
                                {rw.matchedKeywords.length > 0 && (
                                  <span className="font-mono text-[var(--accent-ink)]">
                                    Aligned: {rw.matchedKeywords.join(' · ')}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {bulletResult.skillHighlightTip && (
                      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-xs text-[var(--ink)]">
                        <strong className="font-semibold">Skills ordering tip:</strong> {bulletResult.skillHighlightTip}
                      </div>
                    )}
                  </Card>
                </motion.div>
              )}

              {aiResult && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, ease: MOTION_EASE }}
                >
                  <Card className="space-y-4 p-6">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-xl font-medium text-[var(--ink)]">
                        Grounded AI Tailoring Suggestions
                      </h3>
                      <StatusChip tone="pass" label="Facts verified" />
                    </div>

                    {aiResult.summarySuggestion && (
                      <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--ink)]">
                            Suggested summary tweak (uses only your existing facts)
                          </span>
                          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--accent)]">
                            <input
                              type="checkbox"
                              checked={acceptSummary}
                              onChange={(e) => setAcceptSummary(e.target.checked)}
                            />
                            <Check className="h-3.5 w-3.5" />
                            Apply when creating tailored version
                          </label>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-[var(--ink)]">
                          {aiResult.summarySuggestion}
                        </p>
                      </div>
                    )}

                    {aiResult.relevantHighlights.length > 0 && (
                      <div>
                        <div className="text-xs font-semibold text-[var(--muted)] uppercase">
                          Existing strengths to emphasize
                        </div>
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[var(--ink)]">
                          {aiResult.relevantHighlights.map((h, i) => (
                            <li key={i}>{h}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {aiResult.gapNotes.length > 0 && (
                      <div>
                        <div className="text-xs font-semibold text-[var(--warn-ink)] uppercase">
                          Honest role gaps
                        </div>
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[var(--muted)]">
                          {aiResult.gapNotes.map((g, i) => (
                            <li key={i}>{g}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {aiResult.questions.length > 0 && (
                      <div className="rounded-xl bg-[var(--warn-soft)]/70 p-3.5 text-xs text-[var(--warn-ink)]">
                        <div className="font-semibold">Do you have unmentioned experience with these?</div>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4">
                          {aiResult.questions.map((q, i) => (
                            <li key={i}>{q}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </Card>
                </motion.div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

