import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  Globe,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Select,
  StatusChip,
  Textarea,
} from '../components/ui/Primitives';
import { ACCENT_SWATCHES } from '../modules/templates/templateConfig';
import {
  deletePortfolioDoc,
  listUserPortfolios,
  sanitizePortfolioSlug,
  savePortfolioDoc,
} from '../services/dataService';
import { useAuthStore } from '../stores/useAuthStore';
import { useResumeStore } from '../stores/useResumeStore';
import { useUiStore } from '../stores/useUiStore';
import { PortfolioConfig } from '../types/resume';
import { PortfolioRenderer } from './PublicPortfolioPage';

export const PortfolioStudioPage: React.FC = () => {
  const { getStorageContext, isGuest, plan } = useAuthStore();
  const isPro = !isGuest && plan === 'pro';
  const { resumes, loadResumes } = useResumeStore();
  const { addToast } = useUiStore();

  const [existing, setExisting] = useState<PortfolioConfig | null>(null);
  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [slug, setSlug] = useState('');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [accent, setAccent] = useState('#0F6B4F');
  const [published, setPublished] = useState(true);
  const [recruiterModeDefault, setRecruiterModeDefault] = useState(false);
  const [showEmail, setShowEmail] = useState(false);
  const [showPhone, setShowPhone] = useState(false);

  const [previewRecruiterMode, setPreviewRecruiterMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    const ctx = getStorageContext();
    if (!ctx) return;
    if (resumes.length === 0) void loadResumes(ctx);

    void listUserPortfolios(ctx)
      .then((list) => {
        if (list[0]) {
          const p = list[0];
          setExisting(p);
          setSlug(p.slug);
          setHeadline(p.headline || '');
          setBio(p.bio || '');
          setAccent(p.accent || '#0F6B4F');
          setPublished(p.published);
          setRecruiterModeDefault(p.recruiterModeDefault);
          setShowEmail(p.showEmail);
          setShowPhone(p.showPhone);
          setSelectedResumeId(p.sourceResumeId || '');
          setPreviewRecruiterMode(p.recruiterModeDefault);
        }
      })
      .catch(() => {});
  }, [getStorageContext, loadResumes, resumes.length]);

  useEffect(() => {
    if (!selectedResumeId && resumes.length > 0) {
      const first = resumes[0];
      setSelectedResumeId(first.id);
      if (!existing) {
        const defaultSlug = sanitizePortfolioSlug(
          `${first.content.personal.fullName || 'career'}-${first.id.slice(-4)}`
        );
        setSlug(defaultSlug.length >= 3 ? defaultSlug : `portfolio-${first.id.slice(-4)}`);
        setHeadline(first.content.personal.headline || '');
        setBio(first.content.summary || '');
        setAccent(first.design.accent || '#0F6B4F');
      }
    }
  }, [resumes, selectedResumeId, existing]);

  const sourceResume = useMemo(
    () => resumes.find((r) => r.id === selectedResumeId) || resumes[0] || existing?.resumeSnapshot || null,
    [resumes, selectedResumeId, existing]
  );

  const livePortfolio: PortfolioConfig | null = useMemo(() => {
    if (!sourceResume) return null;
    const ctx = getStorageContext();
    return {
      slug: sanitizePortfolioSlug(slug) || 'your-slug',
      ownerId: ctx?.uid || 'preview',
      published,
      recruiterModeDefault,
      showEmail,
      showPhone,
      accent,
      headline: headline || sourceResume.content.personal.headline,
      bio: bio || sourceResume.content.summary,
      sourceResumeId: sourceResume.id,
      resumeSnapshot: sourceResume,
      createdAt: existing?.createdAt || Date.now(),
      updatedAt: Date.now(),
    };
  }, [
    sourceResume,
    getStorageContext,
    slug,
    published,
    recruiterModeDefault,
    showEmail,
    showPhone,
    accent,
    headline,
    bio,
    existing?.createdAt,
  ]);

  const shareUrl = useMemo(() => {
    const clean = sanitizePortfolioSlug(slug);
    return `${window.location.origin}/p/${clean}`;
  }, [slug]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const ctx = getStorageContext();
    if (!ctx || !sourceResume) return;
    const cleanSlug = sanitizePortfolioSlug(slug);
    if (cleanSlug.length < 3) {
      addToast({
        title: 'Choose a valid URL slug',
        description: 'Use at least 3 lowercase letters, numbers, or hyphens.',
        variant: 'warning',
      });
      return;
    }

    setSaving(true);
    try {
      const isSameSlug = Boolean(existing && existing.slug === cleanSlug);
      const saved = await savePortfolioDoc(
        ctx,
        {
          slug: cleanSlug,
          published,
          recruiterModeDefault,
          showEmail,
          showPhone,
          accent,
          headline: headline.trim() || undefined,
          bio: bio.trim() || undefined,
          sourceResumeId: sourceResume.id,
          resumeSnapshot: sourceResume,
        },
        isSameSlug
      );
      if (existing && existing.slug !== cleanSlug) {
        await deletePortfolioDoc(ctx, existing.slug).catch(() => {});
      }
      setExisting(saved);
      setSlug(saved.slug);
      addToast({
        title: saved.published ? 'Portfolio published!' : 'Portfolio saved as private draft',
        variant: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Could not save portfolio',
        description:
          err instanceof Error && err.message.includes('permission')
            ? 'That URL slug may already be claimed. Try a different slug.'
            : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      addToast({ title: 'Portfolio URL copied', variant: 'success' });
    } catch {
      addToast({
        title: 'Clipboard access blocked',
        description: `Share URL: ${shareUrl}`,
        variant: 'warning',
      });
    }
  };

  if (resumes.length === 0 && !existing) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <EmptyState
          icon={<Globe className="h-6 w-6" />}
          title="Create a resume to generate your portfolio"
          description="Turn any verified resume into a clean shareable portfolio page with a built-in Recruiter Share Mode and downloadable ATS PDF."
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
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.06em] text-[var(--accent)] uppercase">
            Portfolio · Phase 6 Shareable Site
          </p>
          <h1 className="mt-1 font-display text-3xl font-normal text-[var(--ink)]">
            Portfolio Website & Recruiter Share Mode
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Publish a clean, factual portfolio generated straight from your verified resume—with privacy controls and one-click Recruiter Share Mode.
          </p>
        </div>

        {existing && (
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip
              tone={existing.published ? 'pass' : 'review'}
              label={existing.published ? 'Live' : 'Draft (private)'}
            />
            <Button size="sm" variant="secondary" onClick={() => void handleCopyLink()}>
              {copied ? <Check className="h-3.5 w-3.5 text-[var(--accent)]" /> : <Copy className="h-3.5 w-3.5" />}
              Copy link
            </Button>
            <Link to={`/p/${existing.slug}`}>
              <Button size="sm" variant="accent">
                <ExternalLink className="h-3.5 w-3.5" />
                Open public page
              </Button>
            </Link>
          </div>
        )}
      </div>

      {isGuest && (
        <Card className="mt-5 border-[#B45309]/30 bg-[var(--warn-soft)]/40 p-4 text-xs text-[var(--ink)]">
          <strong>Guest Mode note:</strong> Portfolios saved in Guest Mode preview locally in this browser. Sign up free to publish a permanent public URL recruiters can open from any device.
        </Card>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Left Controls */}
        <Card className="p-5 lg:col-span-5">
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]" htmlFor="pf-resume">
                Source resume
              </label>
              <div className="flex gap-2">
                <Select
                  id="pf-resume"
                  value={selectedResumeId}
                  onChange={(e) => setSelectedResumeId(e.target.value)}
                >
                  {resumes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
                </Select>
                {sourceResume && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    title="Sync headline & bio from selected resume"
                    onClick={() => {
                      setHeadline(sourceResume.content.personal.headline || '');
                      setBio(sourceResume.content.summary || '');
                      addToast({ title: 'Synced copy from resume', variant: 'default' });
                    }}
                  >
                    <RefreshCw className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]" htmlFor="pf-slug">
                Shareable URL slug
              </label>
              <div className="flex items-center overflow-hidden rounded-xl border border-[var(--line-strong)] bg-[var(--bg)]">
                <span className="border-r border-[var(--line)] px-3 py-2 font-mono text-xs text-[var(--muted)]">
                  /p/
                </span>
                <input
                  id="pf-slug"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                  placeholder="your-name"
                  className="min-h-[42px] flex-1 bg-transparent px-3 font-mono text-sm text-[var(--ink)] focus:outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]" htmlFor="pf-headline">
                Hero headline
              </label>
              <Input
                id="pf-headline"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. Clinical Research Associate · ICH-GCP & EDC Specialist"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]" htmlFor="pf-bio">
                Short bio
              </label>
              <Textarea
                id="pf-bio"
                rows={4}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Concise factual summary of your work..."
              />
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-[var(--muted)]">Accent color</span>
              <div className="flex flex-wrap gap-2">
                {ACCENT_SWATCHES.map((sw) => (
                  <button
                    key={sw.value}
                    type="button"
                    aria-label={sw.label}
                    onClick={() => setAccent(sw.value)}
                    className={`h-8 w-8 rounded-full border-2 transition-transform ${
                      accent === sw.value ? 'scale-110 border-[var(--ink)]' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: sw.value }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-2.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>Visibility & privacy</span>
              </div>
              <label className="flex items-center justify-between gap-3 text-[var(--ink)]">
                <span>Publish public URL</span>
                <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} />
              </label>
              <label className="flex items-center justify-between gap-3 text-[var(--ink)]">
                <span>Open in Recruiter Share Mode by default</span>
                <input
                  type="checkbox"
                  checked={recruiterModeDefault}
                  onChange={(e) => {
                    setRecruiterModeDefault(e.target.checked);
                    setPreviewRecruiterMode(e.target.checked);
                  }}
                />
              </label>
              <label className="flex items-center justify-between gap-3 text-[var(--ink)]">
                <span>Display email address</span>
                <input type="checkbox" checked={showEmail} onChange={(e) => setShowEmail(e.target.checked)} />
              </label>
              <label className="flex items-center justify-between gap-3 text-[var(--ink)]">
                <span>Display phone number (hidden by default)</span>
                <input type="checkbox" checked={showPhone} onChange={(e) => setShowPhone(e.target.checked)} />
              </label>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              {existing ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => setDeleteOpen(true)}>
                  <Trash2 className="h-4 w-4 text-[var(--danger)]" />
                  Unpublish & delete
                </Button>
              ) : (
                <span />
              )}
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? 'Publishing...' : existing ? 'Save & update' : 'Publish portfolio'}
              </Button>
            </div>
          </form>
        </Card>

        {/* Right Live Preview */}
        <div className="lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
              <Eye className="h-3.5 w-3.5" />
              <span>Live preview</span>
            </div>
            <div className="flex gap-1 rounded-full border border-[var(--line)] bg-[var(--surface)] p-1">
              <button
                type="button"
                onClick={() => setPreviewRecruiterMode(false)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  !previewRecruiterMode
                    ? 'bg-[var(--ink)] text-[var(--bg)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                Editorial Portfolio
              </button>
              <button
                type="button"
                onClick={() => setPreviewRecruiterMode(true)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  previewRecruiterMode
                    ? 'bg-[var(--ink)] text-[var(--bg)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                Recruiter Share Mode
              </button>
            </div>
          </div>

          <div className="max-h-[720px] overflow-auto overscroll-contain rounded-[20px] border border-[var(--line)] bg-[var(--bg)] shadow-sm">
            {livePortfolio && (
              <PortfolioRenderer
                portfolio={livePortfolio}
                recruiterMode={previewRecruiterMode}
                onToggleRecruiterMode={setPreviewRecruiterMode}
                embedded
                isPro={isPro}
              />
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={async () => {
          const ctx = getStorageContext();
          if (!ctx || !existing) return;
          try {
            await deletePortfolioDoc(ctx, existing.slug);
            setExisting(null);
            setDeleteOpen(false);
            addToast({ title: 'Portfolio removed', variant: 'default' });
          } catch {
            addToast({ title: 'Could not delete portfolio', variant: 'error' });
          }
        }}
        title="Delete public portfolio?"
        description="Your shareable link will stop working immediately. Your resumes stay untouched."
        confirmLabel="Delete portfolio"
        danger
      />
    </div>
  );
};
