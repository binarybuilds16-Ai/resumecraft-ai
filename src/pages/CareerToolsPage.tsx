import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Copy,
  Crown,
  Download,
  FileText,
  Linkedin,
  Loader2,
  Mail,
  Send,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { Button, Card, EmptyState, Input, Select, Textarea } from '../components/ui/Primitives';
import { AiConsentDialog } from '../modules/ai/AiConsentDialog';
import { invokeAiAction } from '../modules/ai/aiClient';
import { triggerDownload } from '../modules/export/exportHelpers';
import { TEMPLATE_DEFINITIONS } from '../modules/templates/templateConfig';
import { useAuthStore } from '../stores/useAuthStore';
import { useResumeStore } from '../stores/useResumeStore';
import { useUiStore } from '../stores/useUiStore';
import { Resume } from '../types/resume';

type CareerDocType =
  | 'cover_letter'
  | 'linkedin_profile'
  | 'follow_up_email'
  | 'referral_request'
  | 'cold_outreach';

interface CareerDocResponse {
  title: string;
  content: string;
  groundedFactsUsed: string[];
  questions: string[];
}

function serializeResumeFacts(resume: Resume): string {
  const parts: string[] = [];
  const p = resume.content.personal;
  parts.push(`Candidate: ${p.fullName || 'Candidate'}${p.location ? ` (${p.location})` : ''}`);
  if (resume.content.summary) parts.push(`Summary: ${resume.content.summary}`);
  if (resume.content.education.length) {
    parts.push(
      'Education:\n' +
        resume.content.education
          .map((e) => `- ${e.degree} at ${e.school} (${e.start || ''} - ${e.end || ''}) ${e.grade || ''}`)
          .join('\n')
    );
  }
  if (resume.content.experience.length) {
    parts.push(
      'Experience:\n' +
        resume.content.experience
          .map(
            (e) =>
              `- ${e.role} at ${e.org} (${e.start} - ${e.current ? 'Present' : e.end || ''}): ${e.bullets
                .map((b) => b.text)
                .join(' | ')}`
          )
          .join('\n')
    );
  }
  if (resume.content.internships.length) {
    parts.push(
      'Internships:\n' +
        resume.content.internships
          .map(
            (e) =>
              `- ${e.role} at ${e.org} (${e.start} - ${e.current ? 'Present' : e.end || ''}): ${e.bullets
                .map((b) => b.text)
                .join(' | ')}`
          )
          .join('\n')
    );
  }
  if (resume.content.research.length) {
    parts.push(
      'Research:\n' +
        resume.content.research
          .map(
            (e) =>
              `- ${e.role} at ${e.org} (${e.start} - ${e.current ? 'Present' : e.end || ''}): ${e.bullets
                .map((b) => b.text)
                .join(' | ')}`
          )
          .join('\n')
    );
  }
  if (resume.content.projects.length) {
    parts.push(
      'Projects:\n' +
        resume.content.projects
          .map((pr) => `- ${pr.name}: ${pr.bullets.map((b) => b.text).join(' | ')}`)
          .join('\n')
    );
  }
  if (resume.content.certifications.length) {
    parts.push(
      'Certifications:\n' +
        resume.content.certifications
          .map((c) => `- ${c.name}${c.issuer ? ` (${c.issuer})` : ''}${c.date ? ` · ${c.date}` : ''}`)
          .join('\n')
    );
  }
  if (resume.content.skills.length) {
    parts.push(
      'Skills:\n' + resume.content.skills.map((g) => `- ${g.group}: ${g.items.join(', ')}`).join('\n')
    );
  }
  return parts.join('\n\n').slice(0, 24000);
}

const TOOL_TABS: Array<{ id: CareerDocType; label: string; desc: string; icon: React.FC<{ className?: string }> }> = [
  {
    id: 'cover_letter',
    label: 'Cover Letter',
    desc: 'Template-matched 3-paragraph letter grounded strictly in your resume.',
    icon: FileText,
  },
  {
    id: 'linkedin_profile',
    label: 'LinkedIn About',
    desc: 'Crisp headline and recruiter-friendly About summary without buzzwords.',
    icon: Linkedin,
  },
  {
    id: 'follow_up_email',
    label: 'Follow-up Email',
    desc: 'Polite post-application or post-interview follow-up note.',
    icon: Mail,
  },
  {
    id: 'referral_request',
    label: 'Referral DM',
    desc: 'Short employee referral ask (<140 words) referencing real work.',
    icon: UserPlus,
  },
  {
    id: 'cold_outreach',
    label: 'Hiring Lead Email',
    desc: 'Direct cold outreach note to a hiring manager or team lead.',
    icon: Send,
  },
];

export const CareerToolsPage: React.FC = () => {
  const { profile, plan, isGuest, getStorageContext, updateAccountProfile } = useAuthStore();
  const { resumes, loadResumes } = useResumeStore();
  const { addToast, aiQuota } = useUiStore();
  const isPro = !isGuest && plan === 'pro';
  const [exportingPdf, setExportingPdf] = useState(false);

  const [selectedResumeId, setSelectedResumeId] = useState<string>('');
  const [docType, setDocType] = useState<CareerDocType>('cover_letter');
  const [targetRole, setTargetRole] = useState('');
  const [company, setCompany] = useState('');
  const [jobDescription, setJobDescription] = useState('');

  const [loading, setLoading] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [groundedFacts, setGroundedFacts] = useState<string[]>([]);
  const [questions, setQuestions] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  const [consentOpen, setConsentOpen] = useState(false);
  const [pendingRun, setPendingRun] = useState(false);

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

  const activeResume = useMemo(
    () => resumes.find((r) => r.id === selectedResumeId) || resumes[0] || null,
    [resumes, selectedResumeId]
  );

  const runGenerate = async () => {
    if (!activeResume) return;
    if (!profile?.aiConsent) {
      setPendingRun(true);
      setConsentOpen(true);
      return;
    }

    setLoading(true);
    try {
      const res = await invokeAiAction<CareerDocResponse>({
        action: 'generateCareerDoc',
        text: serializeResumeFacts(activeResume),
        context: {
          docType,
          role: targetRole.trim() || undefined,
          company: company.trim() || undefined,
          jobDescription: jobDescription.trim() || undefined,
        },
      });

      if (!res.ok || !res.result) {
        addToast({
          title: 'Generation failed',
          description: res.message || 'Please try again.',
          variant: 'error',
        });
        return;
      }

      setDraftTitle(res.result.title);
      setDraftContent(res.result.content);
      setGroundedFacts(res.result.groundedFactsUsed || []);
      setQuestions(res.result.questions || []);
      addToast({ title: 'Draft ready for your review', variant: 'success' });
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!draftContent) return;
    try {
      await navigator.clipboard.writeText(draftContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      addToast({ title: 'Copied to clipboard', variant: 'success' });
    } catch {
      addToast({
        title: 'Clipboard access blocked',
        description: 'Select the generated text below and press Ctrl+C / Cmd+C to copy.',
        variant: 'warning',
      });
    }
  };

  const handleDownloadTxt = () => {
    if (!draftContent) return;
    const blob = new Blob([`${draftTitle}\n\n${draftContent}`], { type: 'text/plain;charset=utf-8' });
    triggerDownload(blob, `${(draftTitle || docType).toLowerCase().replace(/[^a-z0-9]+/g, '_')}.txt`);
  };

  const handleDownloadDocx = async () => {
    if (!draftContent) return;
    const { Document, Packer, Paragraph, TextRun } = await import('docx');
    const paragraphs = draftContent
      .split(/\n{2,}/)
      .filter((p) => p.trim())
      .map(
        (p) =>
          new Paragraph({
            spacing: { after: 180 },
            children: [new TextRun({ text: p.trim(), font: 'Calibri', size: 22 })],
          })
      );

    const footerParagraphs = !isPro
      ? [
          new Paragraph({
            spacing: { before: 240 },
            children: [
              new TextRun({
                text: 'Generated with ResumeCraft AI — Upgrade to Pro for clean, attribution-free exports.',
                italics: true,
                color: '6B7280',
                font: 'Calibri',
                size: 16,
              }),
            ],
          }),
        ]
      : [];

    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              spacing: { after: 240 },
              children: [new TextRun({ text: draftTitle || 'Career Document', bold: true, font: 'Calibri', size: 28 })],
            }),
            ...paragraphs,
            ...footerParagraphs,
          ],
        },
      ],
    });
    const blob = await Packer.toBlob(doc);
    triggerDownload(blob, `${(draftTitle || docType).toLowerCase().replace(/[^a-z0-9]+/g, '_')}.docx`);
    addToast({ title: 'DOCX downloaded', variant: 'success' });
  };

  const handleDownloadMatchedPdf = async () => {
    if (!draftContent || !activeResume) return;
    setExportingPdf(true);
    try {
      const mod = await import('../modules/export/exportCareerDoc');
      await mod.exportCareerDocToPdf(activeResume, {
        title: draftTitle || 'Application Letter',
        content: draftContent,
        role: targetRole.trim() || undefined,
        company: company.trim() || undefined,
        includeWatermark: !isPro,
      });
      addToast({
        title: 'Matched PDF exported',
        description: `Styled using your ${TEMPLATE_DEFINITIONS[activeResume.templateId]?.name || activeResume.templateId} resume header and accent color.`,
        variant: 'success',
      });
    } catch {
      addToast({ title: 'Matched PDF export failed', variant: 'error' });
    } finally {
      setExportingPdf(false);
    }
  };

  if (resumes.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="Create a resume first"
          description="Career Tools generate cover letters, LinkedIn summaries, and follow-up emails grounded strictly in one of your resumes."
          action={
            <Link to="/app">
              <Button>Go to Resumes</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.06em] text-[var(--accent)] uppercase">
            Create · Career Tools
          </p>
          <h1 className="mt-1 font-display text-3xl font-normal text-[var(--ink)]">
            Cover Letters & Outreach
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Generate grounded cover letters, LinkedIn copy, and follow-up emails using only facts from your resume.
          </p>
        </div>
        {aiQuota && (
          <span className="font-mono text-xs text-[var(--muted)]">
            AI today: {aiQuota.used}/{aiQuota.limit}
          </span>
        )}
      </div>

      {/* Tool Type Tabs */}
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {TOOL_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = docType === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setDocType(tab.id)}
              className={`rounded-2xl border p-4 text-left transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/45'
                  : 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-strong)]'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                <Icon className="h-4 w-4 text-[var(--accent)]" />
                <span>{tab.label}</span>
              </div>
              <p className="mt-1 text-xs text-[var(--muted)]">{tab.desc}</p>
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Left: Grounding Inputs */}
        <Card className="space-y-4 p-5 lg:col-span-5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]" htmlFor="tool-resume">
              Source resume (grounding facts)
            </label>
            <Select
              id="tool-resume"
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

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]" htmlFor="tool-role">
                Target role
              </label>
              <Input
                id="tool-role"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Junior Clinical Research Associate"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]" htmlFor="tool-company">
                Company / Team
              </label>
              <Input
                id="tool-company"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. Biocon Clinical"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]" htmlFor="tool-jd">
              Job description (optional)
            </label>
            <Textarea
              id="tool-jd"
              rows={7}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the target job description so the draft highlights your most relevant verified experiences..."
            />
          </div>

          <Button className="w-full" variant="accent" disabled={loading} onClick={() => void runGenerate()}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {loading ? 'Drafting grounded copy...' : `Generate ${TOOL_TABS.find((t) => t.id === docType)?.label}`}
          </Button>
        </Card>

        {/* Right: Editable Output & Grounded Fact Trace */}
        <div className="space-y-4 lg:col-span-7">
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
              <h2 className="font-display text-lg font-medium text-[var(--ink)]">
                {draftTitle || 'Generated draft'}
              </h2>
              {draftContent && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => void handleCopy()}>
                    {copied ? <Check className="h-3.5 w-3.5 text-[var(--accent)]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={handleDownloadTxt}>
                    <Download className="h-3.5 w-3.5" />
                    TXT
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => void handleDownloadDocx()}>
                    <Download className="h-3.5 w-3.5" />
                    DOCX
                  </Button>
                  <Button
                    size="sm"
                    variant="accent"
                    disabled={exportingPdf}
                    onClick={() => void handleDownloadMatchedPdf()}
                  >
                    {exportingPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Crown className="h-3.5 w-3.5" />}
                    Matched PDF
                  </Button>
                </div>
              )}
            </div>

            {draftContent ? (
              <div className="mt-4">
                <Textarea
                  rows={14}
                  value={draftContent}
                  onChange={(e) => setDraftContent(e.target.value)}
                  className="font-sans text-sm leading-relaxed"
                />
              </div>
            ) : (
              <div className="py-16 text-center text-sm text-[var(--muted)]">
                Choose a resume, enter an optional target role and job description, then click Generate. Every claim in the draft stays traceable to your resume.
              </div>
            )}
          </Card>

          {groundedFacts.length > 0 && (
            <Card className="p-5">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.04em] text-[var(--accent)] uppercase">
                <ShieldCheck className="h-4 w-4" />
                <span>Verified resume facts referenced</span>
              </div>
              <ul className="mt-3 space-y-1.5 text-xs text-[var(--ink)]">
                {groundedFacts.map((f, i) => (
                  <li key={i}>• {f}</li>
                ))}
              </ul>
            </Card>
          )}

          {questions.length > 0 && (
            <Card className="border-[var(--line)] bg-[var(--surface-subtle)] p-4">
              <div className="text-xs font-semibold text-[var(--ink)]">
                Optional details that could strengthen this draft
              </div>
              <ul className="mt-2 space-y-1 text-xs text-[var(--muted)]">
                {questions.map((q, i) => (
                  <li key={i}>• {q}</li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      <AiConsentDialog
        open={consentOpen}
        onClose={() => {
          setConsentOpen(false);
          setPendingRun(false);
        }}
        onConsent={async () => {
          await updateAccountProfile({ aiConsent: true });
          setConsentOpen(false);
          if (pendingRun) {
            setPendingRun(false);
            void runGenerate();
          }
        }}
      />
    </div>
  );
};
