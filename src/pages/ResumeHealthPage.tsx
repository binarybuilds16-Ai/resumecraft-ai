import React, { useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, CheckCircle2, Target, Wrench } from 'lucide-react';
import {
  AnimatedBar,
  MOTION_EASE,
  StaggerGroup,
  StaggerItem,
} from '../components/motion/MotionPrimitives';
import { Button, Card, SkeletonBlock, StatusChip } from '../components/ui/Primitives';
import {
  analyzeImpactMetrics,
  applyHealthAutoFix,
  evaluateResumeHealth,
} from '../modules/health/healthEngine';
import { useAuthStore } from '../stores/useAuthStore';
import { useResumeStore } from '../stores/useResumeStore';
import { useUiStore } from '../stores/useUiStore';

export const ResumeHealthPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getStorageContext, profile } = useAuthStore();
  const { activeResume, loadingActive, loadActiveResume, mutateActiveResume } = useResumeStore();
  const { addToast } = useUiStore();

  useEffect(() => {
    const ctx = getStorageContext();
    if (ctx && id) void loadActiveResume(ctx, id);
  }, [getStorageContext, id, loadActiveResume]);

  const goal = profile?.goal || 'fresher';
  const report = useMemo(() => {
    if (!activeResume) return null;
    return evaluateResumeHealth(activeResume, goal);
  }, [activeResume, goal]);
  const impactAudit = useMemo(() => {
    if (!activeResume) return null;
    return analyzeImpactMetrics(activeResume);
  }, [activeResume]);

  if (loadingActive) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <SkeletonBlock className="h-10 w-1/3" />
        <SkeletonBlock className="h-40 w-full rounded-[20px]" />
        <SkeletonBlock className="h-64 w-full rounded-[20px]" />
      </div>
    );
  }

  if (!activeResume || !report) {
    return (
      <div className="mx-auto max-w-lg p-10 text-center">
        <h1 className="font-display text-2xl font-medium">Resume not found</h1>
        <Button className="mt-6" onClick={() => navigate('/app')}>
          Back to dashboard
        </Button>
      </div>
    );
  }

  const handleAutoFix = (checkId: string, label: string) => {
    const ctx = getStorageContext();
    if (!ctx) return;
    mutateActiveResume(ctx, (prev) => applyHealthAutoFix(prev, checkId, goal), true);
    addToast({ title: `Applied fix: ${label}`, variant: 'success' });
  };

  const passRatio =
    report.checks.length > 0 ? Math.round((report.passedCount / report.checks.length) * 100) : 0;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to={`/app/resumes/${activeResume.id}`}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--line)] text-[var(--muted)] transition-colors hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
            aria-label="Back to builder"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="font-display text-2xl font-normal text-[var(--ink)] sm:text-3xl">
              Resume Health
            </h1>
            <p className="text-sm text-[var(--muted)]">{activeResume.title}</p>
          </div>
        </div>

        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => navigate(`/app/resumes/${activeResume.id}/match`)}>
            <Target className="h-4 w-4 text-[var(--accent)]" />
            Job Match
          </Button>
          <Button size="sm" onClick={() => navigate(`/app/resumes/${activeResume.id}`)}>
            Edit resume
          </Button>
        </div>
      </div>

      {/* Transparent Itemized Summary (No fake ATS score) */}
      <Card glass className="mt-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold tracking-[0.06em] text-[var(--accent)] uppercase">
              Deterministic checklist · No fake score
            </div>
            <div className="mt-1.5 font-display text-2xl font-normal text-[var(--ink)] tabular-nums">
              {report.passedCount} passed · {report.reviewCount} to review · {report.fixCount} to fix
            </div>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Rule-based verification across structure, readability, dates, action verbs, and ATS parsability.
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-4 py-3 text-right font-mono text-xs text-[var(--muted)]">
            <div className="text-sm font-medium text-[var(--ink)] tabular-nums">~{report.estimatedWords} words</div>
            <div className="tabular-nums">
              Est. {report.estimatedPages} page{report.estimatedPages > 1 ? 's' : ''} (target:{' '}
              {activeResume.design.pageLimit})
            </div>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between text-xs text-[var(--muted)]">
            <span>Checklist readiness</span>
            <span className="font-mono tabular-nums">
              {report.passedCount} / {report.checks.length} checks passed
            </span>
          </div>
          <AnimatedBar
            percent={passRatio}
            colorClass={
              report.fixCount > 0
                ? 'bg-[var(--danger)]'
                : report.reviewCount > 0
                  ? 'bg-[var(--accent)]'
                  : 'bg-[var(--accent)]'
            }
            label="Deterministic health checks passed"
          />
        </div>
      </Card>

      {impactAudit && impactAudit.totalBullets > 0 && (
        <Card className="mt-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold tracking-[0.06em] text-[#0F766E] uppercase">
                Quantified Impact &amp; Action-Verb Audit
              </div>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Deterministic scan of measurable numbers, passive phrasing, and bullet length across your entries.
              </p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate(`/app/resumes/${activeResume.id}`)}
            >
              Strengthen bullets in editor
            </Button>
          </div>

          <div className="mt-4 grid gap-4 border-t border-[var(--line)] pt-4 sm:grid-cols-3">
            <div>
              <div className="text-xs text-[var(--muted)]">Quantified bullets</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-[var(--ink)] tabular-nums">
                {impactAudit.quantifiedPercent}%
              </div>
              <div className="font-mono text-xs text-[var(--muted)] tabular-nums">
                {impactAudit.quantifiedBullets} of {impactAudit.totalBullets} bullets include metrics
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--muted)]">Average length</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-[var(--ink)] tabular-nums">
                {impactAudit.avgWordsPerBullet} words
              </div>
              <div className="text-xs text-[var(--muted)]">Ideal scan range: 12–24 words</div>
            </div>
            <div>
              <div className="text-xs text-[var(--muted)]">Passive openers</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-[var(--ink)] tabular-nums">
                {impactAudit.weakOpenerCount}
              </div>
              <div className="text-xs text-[var(--muted)]">Lines starting with &ldquo;Responsible for / Helped&rdquo;</div>
            </div>
          </div>

          {impactAudit.unquantifiedSamples.length > 0 && (
            <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5 text-xs">
              <div className="font-semibold text-[var(--ink)]">
                Bullets that would benefit from a verified number (team size, time saved, scale, or %)
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[var(--muted)]">
                {impactAudit.unquantifiedSamples.map((s, idx) => (
                  <li key={idx}>
                    <strong className="text-[var(--ink)]">{s.section}:</strong> &ldquo;{s.text}&rdquo;
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}

      {/* Checks List */}
      <StaggerGroup immediate staggerDelay={0.035} className="mt-6 space-y-3">
        {report.checks.map((check) => (
          <StaggerItem key={check.id} y={8}>
            <Card interactive className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-base font-semibold text-[var(--ink)]">{check.title}</h2>
                    <StatusChip
                      tone={check.status}
                      label={
                        check.status === 'pass'
                          ? 'Pass'
                          : check.status === 'review'
                            ? 'Review'
                            : 'Fix'
                      }
                    />
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{check.explanation}</p>
                  {check.details && check.details.length > 0 && (
                    <ul className="mt-3 list-disc space-y-1 rounded-xl border border-[var(--line)] bg-[var(--bg)] py-2.5 pr-3 pl-7 text-xs text-[var(--muted)]">
                      {check.details.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  )}
                </div>

                {check.canAutoFix && check.autoFixLabel && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleAutoFix(check.id, check.autoFixLabel!)}
                  >
                    <Wrench className="h-3.5 w-3.5 text-[var(--accent)]" />
                    {check.autoFixLabel}
                  </Button>
                )}
              </div>
            </Card>
          </StaggerItem>
        ))}
      </StaggerGroup>

      {report.fixCount === 0 && report.reviewCount === 0 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: MOTION_EASE }}
          className="mt-6 flex items-center gap-2.5 rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 p-4 text-sm text-[var(--accent-ink)]"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>Every automated health check passed. You’re ready to export or match against a job description.</span>
        </motion.div>
      )}
    </div>
  );
};
