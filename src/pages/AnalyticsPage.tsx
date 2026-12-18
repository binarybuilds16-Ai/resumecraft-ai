import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  Briefcase,
  CheckCircle2,
  FileText,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { AnimatedBar, StaggerGroup, StaggerItem } from '../components/motion/MotionPrimitives';
import { Button, Card, EmptyState, StatusChip } from '../components/ui/Primitives';
import { buildSkillEvidenceMap, runResumeTruthCheck } from '../modules/growth/truthAndEvidence';
import { evaluateResumeHealth } from '../modules/health/healthEngine';
import { TEMPLATE_DEFINITIONS } from '../modules/templates/templateConfig';
import { listApplications, listClaims } from '../services/dataService';
import { useAuthStore } from '../stores/useAuthStore';
import { useResumeStore } from '../stores/useResumeStore';
import { ApplicationStatus, Claim, JobApplication } from '../types/resume';

const STATUS_META: Array<{ key: ApplicationStatus; label: string; barClass: string }> = [
  { key: 'saved', label: 'Saved', barClass: 'bg-[var(--muted)]' },
  { key: 'applied', label: 'Applied', barClass: 'bg-[#1D4ED8]' },
  { key: 'interviewing', label: 'Interviewing', barClass: 'bg-[var(--warn-ink)]' },
  { key: 'offer', label: 'Offer', barClass: 'bg-[var(--accent)]' },
  { key: 'rejected', label: 'Closed / Rejected', barClass: 'bg-[var(--danger)]' },
  { key: 'withdrawn', label: 'Withdrawn', barClass: 'bg-[var(--line-strong)]' },
];

export const AnalyticsPage: React.FC = () => {
  const { getStorageContext } = useAuthStore();
  const { resumes, loadResumes } = useResumeStore();

  const [claims, setClaims] = useState<Claim[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const ctx = getStorageContext();
    if (!ctx) return;
    setLoading(true);
    Promise.all([
      resumes.length === 0 ? loadResumes(ctx) : Promise.resolve(),
      listClaims(ctx).then(setClaims).catch(() => setClaims([])),
      listApplications(ctx).then(setApplications).catch(() => setApplications([])),
    ]).finally(() => setLoading(false));
  }, [getStorageContext, loadResumes, resumes.length]);

  const resumeReports = useMemo(() => {
    return resumes.map((resume) => {
      const health = evaluateResumeHealth(resume);
      const truth = runResumeTruthCheck(resume, claims);
      const evidence = buildSkillEvidenceMap(resume, claims);
      const passedCount = health.checks.filter((c) => c.status === 'pass').length;
      const strongSkills = evidence.filter((e) => e.strength === 'strong').length;
      const unbackedSkills = evidence.filter((e) => e.strength === 'unbacked').length;
      return {
        resume,
        health,
        truth,
        passedCount,
        totalChecks: health.checks.length,
        totalSkills: evidence.length,
        strongSkills,
        unbackedSkills,
      };
    });
  }, [resumes, claims]);

  const confirmedClaimsCount = useMemo(
    () => claims.filter((c) => c.status === 'confirmed').length,
    [claims]
  );

  const avgHealthPct = useMemo(() => {
    if (resumeReports.length === 0) return 0;
    const sum = resumeReports.reduce(
      (acc, r) => acc + (r.totalChecks > 0 ? (r.passedCount / r.totalChecks) * 100 : 0),
      0
    );
    return Math.round(sum / resumeReports.length);
  }, [resumeReports]);

  const claimsByType = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of claims) {
      counts.set(c.type, (counts.get(c.type) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [claims]);

  const frozenCount = useMemo(
    () => applications.filter((a) => Boolean(a.frozenResume)).length,
    [applications]
  );

  const statusCounts = useMemo(() => {
    const map: Record<ApplicationStatus, number> = {
      saved: 0,
      applied: 0,
      interviewing: 0,
      offer: 0,
      rejected: 0,
      withdrawn: 0,
    };
    for (const app of applications) {
      map[app.status] = (map[app.status] || 0) + 1;
    }
    return map;
  }, [applications]);

  const hasAnyData = resumes.length > 0 || claims.length > 0 || applications.length > 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-[var(--ink)]">
            Career Analytics
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Live readiness metrics computed directly from your resumes, saved career records, and tracked applications.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/app/applications">
            <Button variant="secondary" size="sm">
              <Briefcase className="h-4 w-4" />
              Open Applications
            </Button>
          </Link>
          <Link to="/create">
            <Button variant="secondary" size="sm">
              <FileText className="h-4 w-4" />
              Create Resume
            </Button>
          </Link>
        </div>
      </div>

      {!loading && !hasAnyData ? (
        <div className="mt-8">
          <EmptyState
            icon={<Activity className="h-5 w-5" />}
            title="Your career dashboard will light up once you add data"
            description="Create a resume, import your background, or log your first job application to track real progress here."
            action={
              <Link to="/create">
                <Button>Create a resume</Button>
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {/* Top KPI strip */}
          <StaggerGroup immediate staggerDelay={0.045} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StaggerItem y={10}>
              <Card interactive className="h-full p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
                  <span>Tailored Resumes</span>
                  <FileText className="h-4 w-4 text-[var(--accent)]" />
                </div>
                <div className="mt-2 font-display text-3xl text-[var(--ink)] tabular-nums">{resumes.length}</div>
                <p className="mt-1 text-xs text-[var(--muted)] tabular-nums">
                  Avg. {avgHealthPct}% Resume Health checks passing
                </p>
              </Card>
            </StaggerItem>

            <StaggerItem y={10}>
              <Card interactive className="h-full p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
                  <span>Saved Career Records</span>
                  <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
                </div>
                <div className="mt-2 font-display text-3xl text-[var(--ink)] tabular-nums">{claims.length}</div>
                <p className="mt-1 text-xs text-[var(--muted)] tabular-nums">
                  {confirmedClaimsCount} confirmed ({claims.length > 0 ? Math.round((confirmedClaimsCount / claims.length) * 100) : 0}% verified)
                </p>
              </Card>
            </StaggerItem>

            <StaggerItem y={10}>
              <Card interactive className="h-full p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
                  <span>Applications Tracked</span>
                  <Briefcase className="h-4 w-4 text-[var(--accent)]" />
                </div>
                <div className="mt-2 font-display text-3xl text-[var(--ink)] tabular-nums">{applications.length}</div>
                <p className="mt-1 text-xs text-[var(--muted)] tabular-nums">
                  {statusCounts.interviewing} interviewing · {statusCounts.offer} offer{statusCounts.offer === 1 ? '' : 's'}
                </p>
              </Card>
            </StaggerItem>

            <StaggerItem y={10}>
              <Card interactive className="h-full p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
                  <span>Frozen Resume Lockers</span>
                  <Lock className="h-4 w-4 text-[var(--accent)]" />
                </div>
                <div className="mt-2 font-display text-3xl text-[var(--ink)] tabular-nums">{frozenCount}</div>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  Exact submitted snapshots preserved
                </p>
              </Card>
            </StaggerItem>
          </StaggerGroup>

          {/* Main 2-column grid */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Application Pipeline */}
            <Card className="p-6 lg:col-span-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-medium text-[var(--ink)]">
                  Application pipeline
                </h2>
                <StatusChip tone="neutral" label={`${applications.length} total`} />
              </div>

              {applications.length === 0 ? (
                <p className="mt-4 text-sm text-[var(--muted)]">
                  No job applications logged yet. Track roles in Applications to see stage conversion here.
                </p>
              ) : (
                <div className="mt-5 space-y-3.5">
                  {STATUS_META.map((stage) => {
                    const count = statusCounts[stage.key];
                    const pct = applications.length > 0 ? Math.round((count / applications.length) * 100) : 0;
                    return (
                      <div key={stage.key}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[var(--ink)]">{stage.label}</span>
                          <span className="font-mono text-[var(--muted)]">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="mt-1.5">
                          <AnimatedBar percent={pct} colorClass={stage.barClass} label={stage.label} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Saved Career History Composition */}
            <Card className="p-6 lg:col-span-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-medium text-[var(--ink)]">
                  Saved career records
                </h2>
                <StatusChip
                  tone={claims.length > 0 && confirmedClaimsCount === claims.length ? 'pass' : 'neutral'}
                  label={`${confirmedClaimsCount}/${claims.length} confirmed`}
                />
              </div>

              {claimsByType.length === 0 ? (
                <p className="mt-4 text-sm text-[var(--muted)]">
                  Import a PDF, GitHub, or ORCID profile—or complete the Career Interview—to populate reusable career records.
                </p>
              ) : (
                <div className="mt-5 space-y-3">
                  {claimsByType.map(([type, count]) => {
                    const pct = claims.length > 0 ? Math.round((count / claims.length) * 100) : 0;
                    return (
                      <div key={type}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium capitalize text-[var(--ink)]">{type}</span>
                          <span className="font-mono text-[var(--muted)]">{count}</span>
                        </div>
                        <div className="mt-1.5">
                          <AnimatedBar percent={Math.max(pct, 6)} label={type} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          {/* Resume Health & Evidence Matrix */}
          <Card className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-medium text-[var(--ink)]">
                  Resume Health & Evidence Comparison
                </h2>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  Transparent rule-based checks across every resume version—no opaque ATS scores.
                </p>
              </div>
              <Link to="/app/growth">
                <Button variant="ghost" size="sm">
                  <ShieldCheck className="h-4 w-4" />
                  Inspect Truth & Skill Map
                </Button>
              </Link>
            </div>

            {resumeReports.length === 0 ? (
              <p className="mt-4 text-sm text-[var(--muted)]">No resumes created yet.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--line)] text-xs font-semibold tracking-wider text-[var(--muted)] uppercase">
                      <th className="py-2.5 pr-4">Resume</th>
                      <th className="py-2.5 pr-4">Template · Paper</th>
                      <th className="py-2.5 pr-4">Health Checks</th>
                      <th className="py-2.5 pr-4">Truth Flags</th>
                      <th className="py-2.5 pr-4">Skills Evidenced</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {resumeReports.map((row) => (
                      <tr key={row.resume.id} className="hover:bg-[var(--bg)]/60">
                        <td className="py-3 pr-4">
                          <div className="font-medium text-[var(--ink)]">{row.resume.title}</div>
                          <div className="font-mono text-[11px] text-[var(--muted)]">
                            ~{row.health.estimatedWords} words · ~{row.health.estimatedPages}p
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-xs text-[var(--muted)]">
                          {TEMPLATE_DEFINITIONS[row.resume.templateId]?.name || row.resume.templateId} ·{' '}
                          {row.resume.design.paperSize || 'A4'}
                        </td>
                        <td className="py-3 pr-4">
                          <StatusChip
                            tone={
                              row.passedCount === row.totalChecks
                                ? 'pass'
                                : row.passedCount >= row.totalChecks - 2
                                  ? 'review'
                                  : 'fix'
                            }
                            label={`${row.passedCount}/${row.totalChecks} passing`}
                          />
                        </td>
                        <td className="py-3 pr-4">
                          {row.truth.findings.length === 0 ? (
                            <span className="inline-flex items-center gap-1 text-xs text-[var(--accent-ink)]">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Clean
                            </span>
                          ) : (
                            <StatusChip
                              tone="review"
                              label={`${row.truth.findings.length} to review`}
                            />
                          )}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-[var(--muted)]">
                          {row.totalSkills > 0
                            ? `${row.totalSkills - row.unbackedSkills}/${row.totalSkills} backed`
                            : 'No skills listed'}
                        </td>
                        <td className="py-3 text-right">
                          <Link
                            to={`/app/resumes/${row.resume.id}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                          >
                            Edit
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};
