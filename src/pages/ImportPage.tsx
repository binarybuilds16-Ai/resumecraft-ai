import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Check,
  FileText,
  Github,
  Globe,
  Linkedin,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { AnimatedBar } from '../components/motion/MotionPrimitives';
import { Button, Card, Input, Select, StatusChip, Textarea } from '../components/ui/Primitives';
import { invokeAiAction } from '../modules/ai/aiClient';
import { AiConsentDialog } from '../modules/ai/AiConsentDialog';
import { parseUploadedResumeFile, sha256Hex } from '../modules/import/fileParser';
import { createClaimDoc, createSourceDoc } from '../services/dataService';
import { useAuthStore } from '../stores/useAuthStore';
import { useResumeStore } from '../stores/useResumeStore';
import { useUiStore } from '../stores/useUiStore';
import {
  Claim,
  ClaimType,
  Confidence,
  createDefaultResume,
  createId,
} from '../types/resume';

interface ExtractedClaimDraft {
  id: string;
  accepted: boolean;
  type: ClaimType;
  title: string;
  subtitle: string;
  dateRange: string;
  details: string;
  sourceSnippet: string;
  confidence: Confidence;
}

interface ExtractAiPayload {
  personal: {
    fullName: string;
    email: string;
    phone: string;
    location: string;
  };
  claims: Omit<ExtractedClaimDraft, 'id' | 'accepted'>[];
  questions: string[];
}

export const ImportPage: React.FC = () => {
  const navigate = useNavigate();
  const { getStorageContext, profile, updateAccountProfile } = useAuthStore();
  const { createNewResume } = useResumeStore();
  const { addToast, trackEvent } = useUiStore();

  const [step, setStep] = useState<'upload' | 'parsing' | 'review'>('upload');
  const [progress, setProgress] = useState(0);
  const [stageLabel, setStageLabel] = useState('');
  const [rawText, setRawText] = useState('');
  const [fileMeta, setFileMeta] = useState<{ fileName: string; mimeType: string; textHash: string } | null>(null);
  const [sourceTab, setSourceTab] = useState<'file' | 'external'>('file');
  const [pasteMode, setPasteMode] = useState(false);
  const [githubUsername, setGithubUsername] = useState('');
  const [orcidId, setOrcidId] = useState('');

  const [personalDraft, setPersonalDraft] = useState({
    fullName: '',
    email: '',
    phone: '',
    location: '',
  });
  const [claimDrafts, setClaimDrafts] = useState<ExtractedClaimDraft[]>([]);
  const [questions, setQuestions] = useState<string[]>([]);
  const [createResumeToo, setCreateResumeToo] = useState(true);
  const [saving, setSaving] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const [pendingExtraction, setPendingExtraction] = useState<{
    text: string;
    meta: { fileName: string; mimeType: string; textHash: string };
  } | null>(null);

  const runExtraction = async (
    text: string,
    meta: { fileName: string; mimeType: string; textHash: string }
  ) => {
    if (!profile?.aiConsent) {
      setPendingExtraction({ text, meta });
      setConsentOpen(true);
      return;
    }

    setStep('parsing');
    setProgress(55);
    setStageLabel('Structuring verified claims via Gemini gateway...');

    const res = await invokeAiAction<ExtractAiPayload>({
      action: 'extractClaims',
      text: text.slice(0, 28000),
      cancelKey: 'import_extract',
    });

    if (!res.ok || !res.result) {
      setStep('upload');
      addToast({
        title: 'Extraction could not complete',
        description: res.message || 'Please check your input and try again.',
        variant: 'error',
      });
      return;
    }

    setRawText(text);
    setFileMeta(meta);
    setPersonalDraft({
      fullName: res.result.personal?.fullName || '',
      email: res.result.personal?.email || '',
      phone: res.result.personal?.phone || '',
      location: res.result.personal?.location || '',
    });
    setClaimDrafts(
      (res.result.claims || []).map((c) => ({
        ...c,
        id: createId('draft'),
        accepted: true,
        subtitle: c.subtitle || '',
        dateRange: c.dateRange || '',
        details: c.details || '',
        sourceSnippet: c.sourceSnippet || '',
      }))
    );
    setQuestions(res.result.questions || []);
    setProgress(100);
    setStep('review');
  };

  const handleFileSelected = async (file: File) => {
    setStep('parsing');
    setProgress(10);
    setStageLabel('Validating file...');
    try {
      const parsed = await parseUploadedResumeFile(file, (pct, label) => {
        setProgress(Math.round(pct * 0.5));
        setStageLabel(label);
      });
      await runExtraction(parsed.text, {
        fileName: parsed.fileName,
        mimeType: parsed.mimeType,
        textHash: parsed.textHash,
      });
    } catch (err) {
      setStep('upload');
      addToast({
        title: 'Could not read file',
        description: err instanceof Error ? err.message : 'Unsupported file.',
        variant: 'error',
      });
    }
  };

  const handlePasteExtract = async () => {
    if (rawText.trim().length < 30) {
      addToast({ title: 'Paste at least a few lines of resume text', variant: 'warning' });
      return;
    }
    const textHash = await sha256Hex(rawText.trim());
    await runExtraction(rawText.trim(), {
      fileName: 'Pasted_Resume.txt',
      mimeType: 'text/plain',
      textHash,
    });
  };

  const handleExternalImport = async (provider: 'github' | 'orcid') => {
    const value = provider === 'github' ? githubUsername.trim() : orcidId.trim();
    if (!value) {
      addToast({
        title: provider === 'github' ? 'Enter a GitHub username' : 'Enter an ORCID iD',
        variant: 'warning',
      });
      return;
    }

    setStep('parsing');
    setProgress(40);
    setStageLabel(
      provider === 'github'
        ? `Fetching public repositories for ${value}...`
        : `Fetching public ORCID registry record ${value}...`
    );

    try {
      const endpoint = provider === 'github' ? '/api/import/github' : '/api/import/orcid';
      const body = provider === 'github' ? { username: value } : { orcidId: value };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as {
        ok: boolean;
        message?: string;
        result?: {
          personal: { fullName: string; email: string; phone: string; location: string };
          rawText: string;
          claims: Omit<ExtractedClaimDraft, 'id' | 'accepted'>[];
          questions: string[];
          sourceMeta: { fileName: string; mimeType: string; textHash: string };
        };
      };

      if (!data.ok || !data.result) {
        setStep('upload');
        addToast({
          title: `${provider === 'github' ? 'GitHub' : 'ORCID'} import failed`,
          description: data.message || 'Please check the identifier and try again.',
          variant: 'error',
        });
        return;
      }

      setRawText(data.result.rawText);
      setFileMeta(data.result.sourceMeta);
      setPersonalDraft(data.result.personal);
      setClaimDrafts(
        (data.result.claims || []).map((c) => ({
          ...c,
          id: createId('draft'),
          accepted: true,
        }))
      );
      setQuestions(data.result.questions || []);
      setProgress(100);
      setStep('review');
    } catch {
      setStep('upload');
      addToast({
        title: 'Network error during profile import',
        description: 'Could not reach the import service. Please try again.',
        variant: 'error',
      });
    }
  };

  const handleSaveReviewed = async () => {
    const ctx = getStorageContext();
    if (!ctx) return;

    const acceptedClaims = claimDrafts.filter((c) => c.accepted && c.title.trim());
    if (acceptedClaims.length === 0) {
      addToast({ title: 'Accept at least one claim to save', variant: 'warning' });
      return;
    }

    setSaving(true);
    try {
      const sourceId = createId('src');
      if (fileMeta) {
        await createSourceDoc(ctx, {
          id: sourceId,
          fileName: fileMeta.fileName,
          mimeType: fileMeta.mimeType,
          textHash: fileMeta.textHash,
        });
      }

      const savedClaims: Claim[] = [];
      for (const draft of acceptedClaims) {
        const claim: Claim = {
          id: createId('clm'),
          ownerId: ctx.uid,
          type: draft.type,
          title: draft.title.trim(),
          subtitle: draft.subtitle.trim() || undefined,
          dateRange: draft.dateRange.trim() || undefined,
          details: draft.details.trim() || undefined,
          sourceId,
          sourceName: fileMeta?.fileName || 'Imported text',
          sourceSnippet: draft.sourceSnippet.trim() || undefined,
          origin: 'extracted',
          confidence: draft.confidence,
          status: draft.confidence === 'high' ? 'confirmed' : 'unverified',
          linkedClaimIds: [],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        const created = await createClaimDoc(ctx, claim);
        savedClaims.push(created);
      }

      trackEvent('import_completed', { claims: savedClaims.length });

      if (createResumeToo) {
        const res = createDefaultResume(
          ctx.uid,
          'fresher',
          `${personalDraft.fullName || fileMeta?.fileName.replace(/\.[^.]+$/, '') || 'Imported'} Resume`
        );
        res.content.personal = {
          fullName: personalDraft.fullName,
          headline: '',
          email: personalDraft.email,
          phone: personalDraft.phone,
          location: personalDraft.location,
          links: [],
        };

        const splitBullets = (text?: string, claimId?: string) =>
          (text || '')
            .split(/\n|•/)
            .map((line) => line.replace(/^[-*]\s*/, '').trim())
            .filter(Boolean)
            .slice(0, 8)
            .map((t) => ({ id: createId('bul'), text: t, sourceClaimId: claimId }));

        for (const c of savedClaims) {
          const [startPart, endPart] = (c.dateRange || '').split(/–|-|to/i).map((s) => s.trim());
          if (c.type === 'role') {
            res.content.experience.push({
              id: createId('exp'),
              role: c.title,
              org: c.subtitle || '',
              start: startPart || '',
              end: endPart || '',
              bullets: splitBullets(c.details, c.id),
            });
          } else if (c.type === 'education') {
            res.content.education.push({
              id: createId('edu'),
              degree: c.title,
              school: c.subtitle || '',
              start: startPart || '',
              end: endPart || '',
              bullets: splitBullets(c.details, c.id),
            });
          } else if (c.type === 'project') {
            res.content.projects.push({
              id: createId('proj'),
              name: c.title,
              role: c.subtitle || '',
              date: c.dateRange || '',
              bullets: splitBullets(c.details, c.id),
            });
          } else if (c.type === 'skill') {
            res.content.skills.push({
              id: createId('sk'),
              group: c.title,
              items: (c.details || c.subtitle || '')
                .split(/,|;|\|/)
                .map((s) => s.trim())
                .filter(Boolean),
            });
          } else if (c.type === 'certification') {
            res.content.certifications.push({
              id: createId('cert'),
              name: c.title,
              issuer: c.subtitle || '',
              date: c.dateRange || '',
            });
          } else if (c.type === 'achievement') {
            res.content.achievements.push({
              id: createId('ach'),
              title: c.title,
              subtitle: c.subtitle,
              date: c.dateRange,
              details: c.details,
            });
          } else if (c.type === 'publication') {
            res.content.publications.push({
              id: createId('pub'),
              title: c.title,
              subtitle: c.subtitle,
              date: c.dateRange,
              details: c.details,
            });
          } else if (c.type === 'language') {
            res.content.languages.push({
              id: createId('lang'),
              title: c.title,
              subtitle: c.subtitle,
            });
          }
        }

        try {
          const createdResume = await createNewResume(ctx, res);
          addToast({
            title: `Saved ${savedClaims.length} claims and created resume`,
            variant: 'success',
          });
          navigate(`/app/resumes/${createdResume.id}`);
          return;
        } catch (err) {
          if (err instanceof Error && err.message === 'GUEST_LIMIT') {
            addToast({
              title: `Saved ${savedClaims.length} career records`,
              description: 'Guest draft limit reached—sign in to create additional cloud resumes.',
              variant: 'warning',
            });
            navigate('/app');
            return;
          }
          throw err;
        }
      }

      addToast({ title: `Saved ${savedClaims.length} verified records to your profile`, variant: 'success' });
      navigate('/app');
    } catch {
      addToast({ title: 'Could not save imported data', variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <AiConsentDialog
        open={consentOpen}
        onClose={() => {
          setConsentOpen(false);
          setPendingExtraction(null);
          setStep('upload');
        }}
        onConsent={async () => {
          await updateAccountProfile({ aiConsent: true });
          const next = pendingExtraction;
          setConsentOpen(false);
          setPendingExtraction(null);
          if (next) void runExtraction(next.text, next.meta);
        }}
      />

      <div>
        <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-[var(--ink)]">
          Import Resume
        </h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Upload a PDF, DOCX, or TXT file (up to 15 MB). Nothing is saved until you review and confirm every extracted claim.
        </p>
      </div>

      {/* Stepper */}
      <div className="mt-6 flex flex-wrap items-center gap-4 text-xs font-medium text-[var(--muted)]">
        <span className={step === 'upload' ? 'text-[var(--accent)] font-semibold' : ''}>
          1. Upload or paste
        </span>
        <span aria-hidden="true">→</span>
        <span className={step === 'parsing' ? 'text-[var(--accent)] font-semibold' : ''}>
          2. Parse & structure
        </span>
        <span aria-hidden="true">→</span>
        <span className={step === 'review' ? 'text-[var(--accent)] font-semibold' : ''}>
          3. Mandatory side-by-side review
        </span>
      </div>

      {step === 'upload' && (
        <div className="mt-6 space-y-5">
          {/* Source mode tabs */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSourceTab('file')}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                sourceTab === 'file'
                  ? 'bg-[var(--ink)] text-[var(--bg)]'
                  : 'border border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Upload className="h-4 w-4" />
              Resume File or Paste (PDF, DOCX, TXT)
            </button>
            <button
              type="button"
              onClick={() => setSourceTab('external')}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                sourceTab === 'external'
                  ? 'bg-[var(--ink)] text-[var(--bg)]'
                  : 'border border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Globe className="h-4 w-4" />
              GitHub, ORCID & LinkedIn PDF
            </button>
          </div>

          {sourceTab === 'file' ? (
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="p-8 lg:col-span-7">
                <label
                  htmlFor="resume-file-input"
                  className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--line-strong)] bg-[var(--bg)] px-6 py-12 text-center transition-colors hover:border-[var(--accent)]"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]">
                    <Upload className="h-5 w-5" />
                  </div>
                  <div className="mt-4 font-display text-xl font-medium text-[var(--ink)]">
                    Drop your resume here or click to browse
                  </div>
                  <p className="mt-1.5 text-sm text-[var(--muted)]">
                    Supports PDF (including LinkedIn Save-to-PDF), DOCX, and TXT · Maximum 15 MB
                  </p>
                  <input
                    id="resume-file-input"
                    type="file"
                    accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFileSelected(f);
                    }}
                  />
                </label>

                <div className="mt-6 border-t border-[var(--line)] pt-5">
                  <button
                    type="button"
                    onClick={() => setPasteMode((v) => !v)}
                    className="text-sm font-medium text-[var(--accent)] hover:underline"
                  >
                    {pasteMode ? 'Hide raw text paste' : 'Or paste resume text directly'}
                  </button>

                  {pasteMode && (
                    <div className="mt-3 space-y-3">
                      <Textarea
                        rows={8}
                        value={rawText}
                        onChange={(e) => setRawText(e.target.value)}
                        placeholder="Paste plain text from an existing CV, LinkedIn export, or notes..."
                      />
                      <Button onClick={() => void handlePasteExtract()}>
                        <Sparkles className="h-4 w-4" />
                        Extract claims for review
                      </Button>
                    </div>
                  )}
                </div>
              </Card>

              <Card className="p-6 lg:col-span-5">
                <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.06em] text-[var(--accent)] uppercase">
                  <ShieldCheck className="h-4 w-4" />
                  How import stays truthful
                </div>
                <ul className="mt-4 space-y-3 text-sm text-[var(--muted)]">
                  <li>• Text extraction runs locally in your browser using pdf.js and Mammoth.</li>
                  <li>• Every extracted role, degree, project, and skill keeps its source snippet.</li>
                  <li>• Missing dates or ambiguous items are flagged amber for your review—never guessed.</li>
                  <li>• You decide which records to save and whether to seed a new resume.</li>
                </ul>
              </Card>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-3">
              {/* GitHub Public Profile */}
              <Card className="flex flex-col justify-between p-6">
                <div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--neutral-soft)] text-[var(--ink)]">
                    <Github className="h-5 w-5" />
                  </div>
                  <h2 className="mt-4 font-display text-xl font-medium text-[var(--ink)]">
                    GitHub Public Repos
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
                    Imports your original (non-fork) public repositories, descriptions, primary languages, and active dates straight into reviewable Project & Skill claims.
                  </p>
                  <div className="mt-4">
                    <label className="mb-1 block text-xs font-medium text-[var(--muted)]">
                      GitHub username or URL
                    </label>
                    <Input
                      placeholder="e.g., torvalds or github.com/username"
                      value={githubUsername}
                      onChange={(e) => setGithubUsername(e.target.value)}
                    />
                  </div>
                </div>
                <Button
                  className="mt-4 w-full"
                  onClick={() => void handleExternalImport('github')}
                >
                  Fetch GitHub projects
                </Button>
              </Card>

              {/* ORCID Academic / Research Profile */}
              <Card className="flex flex-col justify-between p-6">
                <div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)]">
                    <BookOpen className="h-5 w-5" />
                  </div>
                  <h2 className="mt-4 font-display text-xl font-medium text-[var(--ink)]">
                    ORCID Researcher iD
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
                    Pulls verified public publications, academic degrees, and research appointments directly from the official ORCID registry—ideal for Clinical, Pharma & Academic CVs.
                  </p>
                  <div className="mt-4">
                    <label className="mb-1 block text-xs font-medium text-[var(--muted)]">
                      ORCID iD or URL
                    </label>
                    <Input
                      placeholder="e.g., 0000-0002-1825-0097"
                      value={orcidId}
                      onChange={(e) => setOrcidId(e.target.value)}
                    />
                  </div>
                </div>
                <Button
                  className="mt-4 w-full"
                  onClick={() => void handleExternalImport('orcid')}
                >
                  Fetch ORCID record
                </Button>
              </Card>

              {/* LinkedIn Compliant PDF Import */}
              <Card className="flex flex-col justify-between p-6">
                <div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--neutral-soft)] text-[var(--ink)]">
                    <Linkedin className="h-5 w-5" />
                  </div>
                  <h2 className="mt-4 font-display text-xl font-medium text-[var(--ink)]">
                    LinkedIn Profile PDF
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
                    We never scrape LinkedIn or ask for your password. Export your own profile cleanly in 10 seconds:
                  </p>
                  <ol className="mt-3 list-decimal space-y-1.5 pl-4 text-xs text-[var(--muted)]">
                    <li>Open your LinkedIn profile page.</li>
                    <li>Click <strong>Resources</strong> (or <strong>More</strong>) → <strong>Save to PDF</strong>.</li>
                    <li>Upload that PDF below to review and verify every claim.</li>
                  </ol>
                </div>
                <label className="mt-4 inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-4 py-2 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--neutral-soft)]">
                  <Upload className="h-4 w-4" />
                  Upload LinkedIn PDF
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFileSelected(f);
                    }}
                  />
                </label>
              </Card>
            </div>
          )}
        </div>
      )}

      {step === 'parsing' && (
        <Card className="mt-6 p-10 text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-[var(--accent)]" />
          <h2 className="mt-4 font-display text-2xl font-medium text-[var(--ink)]">{stageLabel}</h2>
          <div className="mx-auto mt-4 max-w-md">
            <AnimatedBar percent={progress} heightClass="h-2" label={stageLabel || 'Import progress'} />
          </div>
          <p className="mt-2 font-mono text-xs text-[var(--muted)]">{progress}%</p>
        </Card>
      )}

      {step === 'review' && (
        <div className="mt-6 space-y-6">
          {questions.length > 0 && (
            <div className="rounded-2xl border border-[var(--warn-ink)]/25 bg-[var(--warn-soft)] p-4 text-sm text-[var(--warn-ink)]">
              <div className="font-semibold">Items needing your clarification (we didn’t guess):</div>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs">
                {questions.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Side-by-side: What we found vs What will be saved */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="p-5 lg:col-span-5">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.06em] text-[var(--muted)] uppercase">
                <FileText className="h-4 w-4" />
                What we found ({fileMeta?.fileName})
              </div>
              <pre className="mt-3 max-h-[620px] overflow-auto rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5 font-mono text-xs leading-relaxed whitespace-pre-wrap text-[var(--muted)]">
                {rawText}
              </pre>
            </Card>

            <div className="space-y-4 lg:col-span-7">
              <Card className="p-5">
                <h2 className="font-display text-lg font-medium text-[var(--ink)]">
                  Contact details detected
                </h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Input
                    placeholder="Full name"
                    value={personalDraft.fullName}
                    onChange={(e) => setPersonalDraft((p) => ({ ...p, fullName: e.target.value }))}
                  />
                  <Input
                    placeholder="Email"
                    value={personalDraft.email}
                    onChange={(e) => setPersonalDraft((p) => ({ ...p, email: e.target.value }))}
                  />
                  <Input
                    placeholder="Phone"
                    value={personalDraft.phone}
                    onChange={(e) => setPersonalDraft((p) => ({ ...p, phone: e.target.value }))}
                  />
                  <Input
                    placeholder="Location"
                    value={personalDraft.location}
                    onChange={(e) => setPersonalDraft((p) => ({ ...p, location: e.target.value }))}
                  />
                </div>
              </Card>

              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-medium text-[var(--ink)]">
                  What will be saved ({claimDrafts.filter((c) => c.accepted).length} of {claimDrafts.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setStep('upload')}
                  className="text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)]"
                >
                  Start over
                </button>
              </div>

              <div className="space-y-3">
                {claimDrafts.map((draft, idx) => (
                  <Card
                    key={draft.id}
                    className={`p-4 transition-opacity ${draft.accepted ? '' : 'opacity-50'}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={draft.accepted}
                          onChange={(e) =>
                            setClaimDrafts((prev) =>
                              prev.map((c, i) => (i === idx ? { ...c, accepted: e.target.checked } : c))
                            )
                          }
                          aria-label={`Include ${draft.title}`}
                        />
                        <Select
                          className="min-h-[34px] w-36 py-1 text-xs"
                          value={draft.type}
                          onChange={(e) =>
                            setClaimDrafts((prev) =>
                              prev.map((c, i) =>
                                i === idx ? { ...c, type: e.target.value as ClaimType } : c
                              )
                            )
                          }
                        >
                          <option value="role">Role</option>
                          <option value="education">Education</option>
                          <option value="project">Project</option>
                          <option value="skill">Skill</option>
                          <option value="certification">Certification</option>
                          <option value="achievement">Achievement</option>
                          <option value="publication">Publication</option>
                          <option value="language">Language</option>
                          <option value="other">Other</option>
                        </Select>
                        <StatusChip
                          tone={
                            draft.confidence === 'high'
                              ? 'pass'
                              : draft.confidence === 'medium'
                                ? 'neutral'
                                : 'review'
                          }
                          label={
                            draft.confidence === 'low'
                              ? 'Low confidence · review'
                              : `${draft.confidence} confidence`
                          }
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => setClaimDrafts((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Remove extracted claim"
                        className="text-[var(--muted)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                      <Input
                        placeholder="Title"
                        value={draft.title}
                        onChange={(e) =>
                          setClaimDrafts((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, title: e.target.value } : c))
                          )
                        }
                      />
                      <Input
                        placeholder="Organisation / School"
                        value={draft.subtitle}
                        onChange={(e) =>
                          setClaimDrafts((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, subtitle: e.target.value } : c))
                          )
                        }
                      />
                      <Input
                        placeholder="Date range"
                        value={draft.dateRange}
                        onChange={(e) =>
                          setClaimDrafts((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, dateRange: e.target.value } : c))
                          )
                        }
                      />
                    </div>

                    <Textarea
                      rows={2}
                      className="mt-2.5"
                      placeholder="Details / bullets"
                      value={draft.details}
                      onChange={(e) =>
                        setClaimDrafts((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, details: e.target.value } : c))
                        )
                      }
                    />

                    {draft.sourceSnippet && (
                      <div className="mt-2 font-mono text-[11px] text-[var(--muted)]">
                        Source excerpt: "{draft.sourceSnippet}"
                      </div>
                    )}
                  </Card>
                ))}
              </div>

              <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
                <label className="flex items-center gap-2.5 text-sm text-[var(--ink)]">
                  <input
                    type="checkbox"
                    checked={createResumeToo}
                    onChange={(e) => setCreateResumeToo(e.target.checked)}
                  />
                  <span>Also create a new resume pre-filled with these verified claims</span>
                </label>

                <Button onClick={() => void handleSaveReviewed()} disabled={saving}>
                  <Check className="h-4 w-4" />
                  {saving ? 'Saving...' : 'Confirm & save records'}
                </Button>
              </Card>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
