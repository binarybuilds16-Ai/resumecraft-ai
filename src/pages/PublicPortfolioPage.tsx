import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Award,
  Briefcase,
  Download,
  ExternalLink,
  FolderGit2,
  GraduationCap,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Printer,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { Button, Card, SkeletonBlock } from '../components/ui/Primitives';
import { ResponsiveResumeSheet } from '../components/ScaledResumePreview';
import { getPublicPortfolioBySlug } from '../services/dataService';
import { isProTemplate } from '../modules/templates/templateConfig';
import {
  PortfolioConfig,
  Resume,
  sanitizeExternalUrl,
  sanitizeHexColor,
  sanitizeMailtoEmail,
} from '../types/resume';

function sanitizeResumeForPublic(resume: Resume, showEmail: boolean, showPhone: boolean): Resume {
  const clone = JSON.parse(JSON.stringify(resume)) as Resume;
  if (!showEmail) clone.content.personal.email = '';
  if (!showPhone) clone.content.personal.phone = '';
  return clone;
}

export const PortfolioRenderer: React.FC<{
  portfolio: PortfolioConfig;
  recruiterMode: boolean;
  onToggleRecruiterMode: (next: boolean) => void;
  embedded?: boolean;
  isPro?: boolean;
}> = ({ portfolio, recruiterMode, onToggleRecruiterMode, embedded = false, isPro = false }) => {
  const [exporting, setExporting] = useState(false);

  const safeResume = useMemo(
    () => sanitizeResumeForPublic(portfolio.resumeSnapshot, portfolio.showEmail, portfolio.showPhone),
    [portfolio]
  );

  const p = safeResume.content.personal;
  const accent = sanitizeHexColor(portfolio.accent, '#0F6B4F');
  const safeEmail = portfolio.showEmail ? sanitizeMailtoEmail(p.email) : null;

  const handleDownloadPdf = async () => {
    setExporting(true);
    try {
      const mod = await import('../modules/export/exportResume');
      const exportResume =
        !isPro && isProTemplate(safeResume.templateId)
          ? { ...safeResume, templateId: 'minimal' as const }
          : safeResume;
      await mod.exportResumeToPdf(exportResume, { includeWatermark: !isPro });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-full bg-[var(--bg)] text-[var(--ink)]">
      {/* Top Action Bar */}
      <header className="no-print border-b border-[var(--line)] bg-[var(--surface)]/95 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: accent }}
              aria-hidden="true"
            />
            <span className="font-display text-base font-medium text-[var(--ink)]">
              {p.fullName || 'Career Portfolio'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!embedded && (
              <div className="flex gap-1 rounded-full border border-[var(--line)] bg-[var(--bg)] p-1">
                <button
                  type="button"
                  onClick={() => onToggleRecruiterMode(false)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    !recruiterMode ? 'bg-[var(--ink)] text-[var(--bg)]' : 'text-[var(--muted)]'
                  }`}
                >
                  Portfolio
                </button>
                <button
                  type="button"
                  onClick={() => onToggleRecruiterMode(true)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    recruiterMode ? 'bg-[var(--ink)] text-[var(--bg)]' : 'text-[var(--muted)]'
                  }`}
                >
                  <UserCheck className="h-3 w-3" />
                  Recruiter Share Mode
                </button>
              </div>
            )}

            <Button size="sm" variant="secondary" disabled={exporting} onClick={() => void handleDownloadPdf()}>
              {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              ATS PDF
            </Button>

            {!embedded && (
              <Button size="sm" variant="ghost" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" />
                Print
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Content */}
      {recruiterMode ? (
        <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
          <div className="no-print mb-6 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase" style={{ color: accent }}>
                  <ShieldCheck className="h-4 w-4" />
                  Recruiter Share Mode
                </div>
                <h1 className="mt-1 font-display text-2xl font-medium text-[var(--ink)]">
                  {p.fullName}
                </h1>
                <p className="mt-0.5 text-sm text-[var(--muted)]">
                  {portfolio.headline || p.headline || 'Verified ATS-safe candidate dossier'}
                </p>
              </div>
              <div className="flex flex-wrap gap-3 text-xs text-[var(--muted)]">
                {p.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {p.location}
                  </span>
                )}
                {safeEmail && (
                  <a href={`mailto:${safeEmail}`} className="inline-flex items-center gap-1 text-[var(--ink)] hover:underline">
                    <Mail className="h-3.5 w-3.5" />
                    {safeEmail}
                  </a>
                )}
                {portfolio.showPhone && p.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5" />
                    {p.phone}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-[20px] border border-[var(--line)] bg-[var(--surface-subtle)] p-3 sm:p-6">
            <ResponsiveResumeSheet resume={safeResume} showWatermark={!isPro} />
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-4xl space-y-10 px-4 py-10 sm:px-6">
          {/* Editorial Hero */}
          <section className="border-b border-[var(--line)] pb-8">
            <p className="text-xs font-semibold tracking-[0.08em] uppercase" style={{ color: accent }}>
              Verified Career Profile
            </p>
            <h1 className="mt-2 font-display text-4xl font-normal tracking-[-0.02em] text-[var(--ink)] sm:text-5xl">
              {p.fullName || 'Candidate'}
            </h1>
            {(portfolio.headline || p.headline) && (
              <p className="mt-2.5 text-lg font-medium text-[var(--ink)]/85">
                {portfolio.headline || p.headline}
              </p>
            )}
            {(portfolio.bio || safeResume.content.summary) && (
              <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-[var(--muted)]">
                {portfolio.bio || safeResume.content.summary}
              </p>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--muted)]">
              {p.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" />
                  {p.location}
                </span>
              )}
              {safeEmail && (
                <a href={`mailto:${safeEmail}`} className="inline-flex items-center gap-1.5 text-[var(--ink)] hover:underline">
                  <Mail className="h-3.5 w-3.5" />
                  {safeEmail}
                </a>
              )}
              {portfolio.showPhone && p.phone && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" />
                  {p.phone}
                </span>
              )}
              {p.links.map((lk, idx) => {
                const url = sanitizeExternalUrl(lk.url);
                if (!url) return null;
                return (
                  <a
                    key={idx}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium hover:underline"
                    style={{ color: accent }}
                  >
                    {lk.label || 'Link'}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                );
              })}
            </div>
          </section>

          {/* Experience & Internships & Research */}
          {(safeResume.content.experience.length > 0 ||
            safeResume.content.internships.length > 0 ||
            safeResume.content.research.length > 0) && (
            <section className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.06em] uppercase" style={{ color: accent }}>
                <Briefcase className="h-4 w-4" />
                <span>Experience & Research</span>
              </div>
              <div className="space-y-4">
                {[
                  ...safeResume.content.experience,
                  ...safeResume.content.internships,
                  ...safeResume.content.research,
                ].map((item) => (
                  <Card key={item.id} className="p-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <h2 className="font-display text-xl font-medium text-[var(--ink)]">{item.role}</h2>
                        <div className="text-sm text-[var(--muted)]">
                          {item.org}
                          {item.location ? ` · ${item.location}` : ''}
                        </div>
                      </div>
                      <span className="font-mono text-xs text-[var(--muted)]">
                        {item.start} – {item.current ? 'Present' : item.end || ''}
                      </span>
                    </div>
                    {item.bullets.length > 0 && (
                      <ul className="mt-3 space-y-1.5 text-sm leading-relaxed text-[var(--ink)]/90">
                        {item.bullets.map((b) => (
                          <li key={b.id}>• {b.text}</li>
                        ))}
                      </ul>
                    )}
                  </Card>
                ))}
              </div>
            </section>
          )}

          {/* Projects */}
          {safeResume.content.projects.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.06em] uppercase" style={{ color: accent }}>
                <FolderGit2 className="h-4 w-4" />
                <span>Selected Projects</span>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {safeResume.content.projects.map((proj) => {
                  const url = sanitizeExternalUrl(proj.link);
                  return (
                    <Card key={proj.id} className="p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2 className="font-display text-lg font-medium text-[var(--ink)]">{proj.name}</h2>
                          {proj.role && <div className="text-xs text-[var(--muted)]">{proj.role}</div>}
                        </div>
                        {url && (
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium hover:underline"
                            style={{ color: accent }}
                          >
                            View
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-[var(--muted)]">
                        {proj.bullets.map((b) => (
                          <li key={b.id}>• {b.text}</li>
                        ))}
                      </ul>
                    </Card>
                  );
                })}
              </div>
            </section>
          )}

          {/* Skills */}
          {safeResume.content.skills.length > 0 && (
            <section className="space-y-4">
              <div className="text-xs font-semibold tracking-[0.06em] uppercase" style={{ color: accent }}>
                Core Skills
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {safeResume.content.skills.map((grp) => (
                  <Card key={grp.id} className="p-4">
                    <div className="text-xs font-semibold text-[var(--ink)]">{grp.group}</div>
                    <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">
                      {grp.items.join(' · ')}
                    </p>
                  </Card>
                ))}
              </div>
            </section>
          )}

          {/* Education & Certifications */}
          <div className="grid gap-6 md:grid-cols-2">
            {safeResume.content.education.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.06em] uppercase" style={{ color: accent }}>
                  <GraduationCap className="h-4 w-4" />
                  <span>Education</span>
                </div>
                {safeResume.content.education.map((edu) => (
                  <Card key={edu.id} className="p-4">
                    <div className="font-medium text-[var(--ink)]">{edu.degree}</div>
                    <div className="text-sm text-[var(--muted)]">{edu.school}</div>
                    <div className="mt-1 font-mono text-xs text-[var(--muted)]">
                      {[edu.start, edu.end].filter(Boolean).join(' – ')}
                      {edu.grade ? ` · ${edu.grade}` : ''}
                    </div>
                  </Card>
                ))}
              </section>
            )}

            {safeResume.content.certifications.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.06em] uppercase" style={{ color: accent }}>
                  <Award className="h-4 w-4" />
                  <span>Certifications</span>
                </div>
                {safeResume.content.certifications.map((cert) => (
                  <Card key={cert.id} className="p-4">
                    <div className="font-medium text-[var(--ink)]">{cert.name}</div>
                    <div className="text-xs text-[var(--muted)]">
                      {[cert.issuer, cert.date, cert.credentialId].filter(Boolean).join(' · ')}
                    </div>
                  </Card>
                ))}
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const PublicPortfolioPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [portfolio, setPortfolio] = useState<PortfolioConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [recruiterMode, setRecruiterMode] = useState(false);

  useEffect(() => {
    if (!slug) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void getPublicPortfolioBySlug(slug)
      .then((doc) => {
        if (cancelled) return;
        setPortfolio(doc);
        if (doc) setRecruiterMode(Boolean(doc.recruiterModeDefault));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-8">
        <SkeletonBlock className="h-12 w-1/2" />
        <SkeletonBlock className="h-48 w-full" />
        <SkeletonBlock className="h-48 w-full" />
      </div>
    );
  }

  if (!portfolio) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-4 text-center">
        <div className="font-mono text-xs font-semibold text-[var(--accent)] uppercase">Portfolio unavailable</div>
        <h1 className="mt-2 font-display text-3xl font-normal text-[var(--ink)]">
          This portfolio isn’t published
        </h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          The link may be unpublished, private, or mistyped.
        </p>
        <Link to="/" className="mt-6">
          <Button variant="secondary">Back to ResumeCraft AI</Button>
        </Link>
      </div>
    );
  }

  return (
    <PortfolioRenderer
      portfolio={portfolio}
      recruiterMode={recruiterMode}
      onToggleRecruiterMode={setRecruiterMode}
    />
  );
};
