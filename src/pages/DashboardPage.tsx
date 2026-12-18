import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Clock,
  Copy,
  Edit3,
  FileCheck2,
  FileText,
  MoreHorizontal,
  Plus,
  Search,
  Star,
  Target,
  Trash2,
  Upload,
} from 'lucide-react';
import { AdSlot } from '../components/AdSlot';
import { MOTION_EASE, StaggerGroup, StaggerItem } from '../components/motion/MotionPrimitives';
import { TemplatePickerGrid } from '../components/TemplatePickerGrid';
import {
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Input,
  Select,
  SkeletonBlock,
} from '../components/ui/Primitives';
import { ScaledResumeThumbnail } from '../components/ScaledResumePreview';
import { ALL_TEMPLATE_IDS, TEMPLATE_DEFINITIONS } from '../modules/templates/templateConfig';
import { fetchWallet } from '../services/platformClient';
import { useAuthStore } from '../stores/useAuthStore';
import { useResumeStore } from '../stores/useResumeStore';
import { useUiStore } from '../stores/useUiStore';
import { createDefaultResume, createSampleResume, Resume, TemplateId } from '../types/resume';

interface DashboardResumeCardProps {
  resume: Resume;
  menuOpen: boolean;
  onOpen: (id: string) => void;
  onToggleFav: (id: string) => void;
  onToggleMenu: (id: string) => void;
  onCloseMenu: () => void;
  onRename: (resume: Resume) => void;
  onDuplicate: (resume: Resume) => void;
  onHealth: (id: string) => void;
  onMatch: (id: string) => void;
  onDelete: (resume: Resume) => void;
}

const DashboardResumeCard = React.memo<DashboardResumeCardProps>(({
  resume,
  menuOpen,
  onOpen,
  onToggleFav,
  onToggleMenu,
  onCloseMenu,
  onRename,
  onDuplicate,
  onHealth,
  onMatch,
  onDelete,
}) => {
  const tpl = TEMPLATE_DEFINITIONS[resume.templateId] || TEMPLATE_DEFINITIONS.fresher;
  return (
    <Card interactive className={`group flex h-full flex-col ${menuOpen ? 'relative z-30' : ''}`}>
      <button
        type="button"
        onClick={() => onOpen(resume.id)}
        className="w-full cursor-pointer overflow-hidden rounded-t-[19px] border-b border-[var(--line)] bg-[var(--surface-subtle)] text-left transition-opacity hover:opacity-95"
      >
        <ScaledResumeThumbnail
          resume={resume}
          paddingPx={12}
          className="h-60 bg-[var(--surface-subtle)]"
        />
      </button>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpen(resume.id)}
            className="min-w-0 text-left"
          >
            <h2 className="truncate font-display text-lg font-medium text-[var(--ink)] group-hover:text-[var(--accent)]">
              {resume.title}
            </h2>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-[var(--muted)]">
              <span>{tpl.name}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                Edited {new Date(resume.updatedAt).toLocaleDateString()}
              </span>
            </div>
          </button>

          <div className="relative flex shrink-0 items-center gap-1" data-resume-menu-container>
            <button
              type="button"
              onClick={() => onToggleFav(resume.id)}
              aria-label={resume.favourite ? 'Remove from favourites' : 'Mark as favourite'}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                resume.favourite
                  ? 'text-[#D97706]'
                  : 'text-[var(--muted)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              <Star className={`h-4 w-4 ${resume.favourite ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => onToggleMenu(resume.id)}
              aria-label="Resume actions"
              aria-expanded={menuOpen}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: -4 }}
                  transition={{ duration: 0.14, ease: MOTION_EASE }}
                  className="glass-surface absolute top-10 right-0 z-30 w-48 rounded-2xl border border-[var(--line)] p-1.5 shadow-xl"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMenu();
                      onRename(resume);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)]"
                  >
                    <Edit3 className="h-4 w-4 text-[var(--muted)]" />
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMenu();
                      onDuplicate(resume);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)]"
                  >
                    <Copy className="h-4 w-4 text-[var(--muted)]" />
                    Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMenu();
                      onHealth(resume.id);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)]"
                  >
                    <FileCheck2 className="h-4 w-4 text-[var(--muted)]" />
                    Resume Health
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMenu();
                      onMatch(resume.id);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)]"
                  >
                    <Target className="h-4 w-4 text-[var(--muted)]" />
                    Job Match
                  </button>
                  <div className="my-1 border-t border-[var(--line)]" />
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMenu();
                      onDelete(resume);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-[var(--danger)] transition-colors hover:bg-[var(--danger-soft)]"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </Card>
  );
});
DashboardResumeCard.displayName = 'DashboardResumeCard';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { getStorageContext, isGuest, profile } = useAuthStore();
  const {
    resumes,
    loadingList,
    listError,
    loadResumes,
    createNewResume,
    renameResume,
    toggleFavourite,
    duplicateResume,
    removeResume,
  } = useResumeStore();
  const { addToast } = useUiStore();

  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'name'>('recent');
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('My Resume');
  const [newTemplate, setNewTemplate] = useState<TemplateId>('fresher');
  const [useSampleData, setUseSampleData] = useState(true);
  const [creating, setCreating] = useState(false);

  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<Resume | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Resume | null>(null);
  const [userIsAdFree, setUserIsAdFree] = useState(false);

  useEffect(() => {
    const ctx = getStorageContext();
    if (ctx) void loadResumes(ctx);
  }, [getStorageContext, loadResumes]);

  useEffect(() => {
    if (isGuest) {
      setUserIsAdFree(false);
      return;
    }
    let active = true;
    void fetchWallet().then((w) => {
      if (active && w?.ok) setUserIsAdFree(Boolean(w.adFree));
    });
    return () => {
      active = false;
    };
  }, [isGuest]);

  useEffect(() => {
    if (!menuOpenId) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-resume-menu-container]')) {
        setMenuOpenId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpenId(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpenId]);

  // Pre-select template if arriving from Template Gallery (?template=...)
  useEffect(() => {
    const tplParam = searchParams.get('template') as TemplateId | null;
    if (tplParam && ALL_TEMPLATE_IDS.includes(tplParam)) {
      setNewTemplate(tplParam);
      setNewTitle(`${TEMPLATE_DEFINITIONS[tplParam].name} Resume`);
      setCreateOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const lastWorkedResume = useMemo(() => {
    if (!resumes.length) return null;
    if (profile?.lastResumeId) {
      const match = resumes.find((r) => r.id === profile.lastResumeId);
      if (match) return match;
    }
    return [...resumes].sort((a, b) => b.updatedAt - a.updatedAt)[0] || null;
  }, [resumes, profile?.lastResumeId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? resumes.filter(
          (r) =>
            r.title.toLowerCase().includes(q) ||
            r.templateId.toLowerCase().includes(q) ||
            r.content.personal.fullName.toLowerCase().includes(q)
        )
      : [...resumes];

    return list.sort((a, b) => {
      if (a.favourite !== b.favourite) return a.favourite ? -1 : 1;
      if (sortBy === 'name') return a.title.localeCompare(b.title);
      return b.updatedAt - a.updatedAt;
    });
  }, [resumes, search, sortBy]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const ctx = getStorageContext();
    if (!ctx) return;
    setCreating(true);
    try {
      const draft = useSampleData
        ? createSampleResume(ctx.uid, newTemplate)
        : createDefaultResume(ctx.uid, newTemplate, newTitle.trim() || 'Untitled Resume');
      draft.title = newTitle.trim() || draft.title;
      const created = await createNewResume(ctx, draft);
      setCreateOpen(false);
      navigate(`/app/resumes/${created.id}`);
    } catch (err) {
      if (err instanceof Error && err.message === 'GUEST_LIMIT') {
        addToast({
          title: 'Guest mode supports up to 5 drafts',
          description: 'Sign up free to create unlimited cloud-synced resumes.',
          variant: 'warning',
          actionLabel: 'Sign up',
          onAction: () => navigate('/signup'),
        });
      } else {
        addToast({ title: 'Could not create resume', variant: 'error' });
      }
    } finally {
      setCreating(false);
    }
  };

  const handleDuplicate = async (resume: Resume) => {
    const ctx = getStorageContext();
    if (!ctx) return;
    setMenuOpenId(null);
    try {
      const copy = await duplicateResume(ctx, resume);
      addToast({ title: `Duplicated "${copy.title}"`, variant: 'success' });
    } catch (err) {
      if (err instanceof Error && err.message === 'GUEST_LIMIT') {
        addToast({
          title: 'Guest mode supports up to 5 drafts',
          description: 'Create a free account to duplicate and tailor multiple versions.',
          variant: 'warning',
        });
      } else {
        addToast({ title: 'Duplicate failed', variant: 'error' });
      }
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-[var(--ink)]">
            Resumes
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {isGuest
              ? `${resumes.length} local guest draft${resumes.length === 1 ? '' : 's'} (sign in to sync to cloud)`
              : `${resumes.length} resume${resumes.length === 1 ? '' : 's'} synced to your account`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" onClick={() => navigate('/create')}>
            <Upload className="h-4 w-4" />
            Paste, upload or voice
          </Button>
          <Button
            onClick={() => {
              setNewTitle('Untitled Resume');
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            New resume
          </Button>
        </div>
      </div>

      {/* Continue Working Draft Banner */}
      {!loadingList && lastWorkedResume && (
        <Card
          glass
          className="mt-6 flex flex-wrap items-center justify-between gap-4 border-[var(--accent)]/35 bg-[var(--accent-soft)]/25 p-5"
        >
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.06em] text-[var(--accent-ink)] uppercase">
              <Clock className="h-3.5 w-3.5" />
              Continue where you left off
            </div>
            <h2 className="mt-1 truncate font-display text-xl font-medium text-[var(--ink)]">
              {lastWorkedResume.title}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              {TEMPLATE_DEFINITIONS[lastWorkedResume.templateId]?.name || lastWorkedResume.templateId} template ·{' '}
              Last saved {new Date(lastWorkedResume.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
              {!isGuest ? ' · Cloud draft synced' : ' · Local encrypted draft'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate(`/app/resumes/${lastWorkedResume.id}/health`)}
            >
              <FileCheck2 className="h-4 w-4 text-[var(--accent)]" />
              Health check
            </Button>
            <Button
              size="sm"
              onClick={() => navigate(`/app/resumes/${lastWorkedResume.id}`)}
            >
              Resume editing
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      )}

      {/* Search & Sort Bar */}
      {resumes.length > 0 && (
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter resumes by title or template..."
              className="pl-10"
            />
          </div>
          <div className="w-full sm:w-44">
            <Select
              aria-label="Sort resumes"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'recent' | 'name')}
            >
              <option value="recent">Sort: Recently edited</option>
              <option value="name">Sort: Name (A–Z)</option>
            </Select>
          </div>
        </div>
      )}

      {/* States */}
      <div className="mt-8">
        {loadingList ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <Card key={n} className="p-5 space-y-4">
                <SkeletonBlock className="h-52 w-full rounded-xl" />
                <SkeletonBlock className="h-5 w-2/3" />
                <SkeletonBlock className="h-4 w-1/2" />
              </Card>
            ))}
          </div>
        ) : listError ? (
          <Card className="p-8 text-center">
            <p className="text-sm text-[var(--danger)]">{listError}</p>
            <Button
              variant="secondary"
              className="mt-4"
              onClick={() => {
                const ctx = getStorageContext();
                if (ctx) void loadResumes(ctx);
              }}
            >
              Retry loading
            </Button>
          </Card>
        ) : resumes.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="Create your first ATS-safe resume"
            description="Start from 50 recruiter-tested templates (Minimal, Concise, Detailed, Executive, Technical, Clinical, and 13 Photo layouts), or paste, upload, scan, or speak your background."
            action={
              <div className="flex flex-wrap justify-center gap-3">
                <Button onClick={() => navigate('/create')}>
                  <Plus className="h-4 w-4" />
                  Build from text / file / voice
                </Button>
                <Button variant="secondary" onClick={() => setCreateOpen(true)}>
                  Choose template manually
                </Button>
              </div>
            }
          />
        ) : filtered.length === 0 ? (
          <div className="rounded-[20px] border border-[var(--line)] bg-[var(--surface)] py-12 text-center text-sm text-[var(--muted)]">
            No resumes match "{search}".
          </div>
        ) : (
          <StaggerGroup immediate staggerDelay={0.035} className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((resume) => (
              <StaggerItem key={resume.id} y={8}>
                <DashboardResumeCard
                  resume={resume}
                  menuOpen={menuOpenId === resume.id}
                  onOpen={(rid) => navigate(`/app/resumes/${rid}`)}
                  onToggleFav={(rid) => {
                    const ctx = getStorageContext();
                    if (ctx) void toggleFavourite(ctx, rid);
                  }}
                  onToggleMenu={(rid) => setMenuOpenId((prev) => (prev === rid ? null : rid))}
                  onCloseMenu={() => setMenuOpenId(null)}
                  onRename={(r) => {
                    setRenameTarget(r);
                    setRenameValue(r.title);
                  }}
                  onDuplicate={(r) => void handleDuplicate(r)}
                  onHealth={(rid) => navigate(`/app/resumes/${rid}/health`)}
                  onMatch={(rid) => navigate(`/app/resumes/${rid}/match`)}
                  onDelete={(r) => setDeleteTarget(r)}
                />
              </StaggerItem>
            ))}
          </StaggerGroup>
        )}
      </div>

      <AdSlot placement="dashboard" userIsAdFree={userIsAdFree} className="mt-10" />

      {/* Create Resume Modal */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New resume"
        description="Choose a name and pick from 50 structured templates (including minimal, concise, detailed, and photo layouts)."
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]" htmlFor="new-res-title">
              Resume title
            </label>
            <Input
              id="new-res-title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Frontend Developer — Summer 2026"
              required
            />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--muted)]">
                Template ({ALL_TEMPLATE_IDS.length} designs · selected:{' '}
                <strong className="text-[var(--ink)]">{TEMPLATE_DEFINITIONS[newTemplate]?.name}</strong>)
              </span>
            </div>
            <TemplatePickerGrid
              selectedId={newTemplate}
              onSelect={(tid) => setNewTemplate(tid)}
              maxHeightClass="max-h-[300px]"
            />
          </div>

          <label className="flex items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 text-sm text-[var(--ink)]">
            <input
              type="checkbox"
              checked={useSampleData}
              onChange={(e) => setUseSampleData(e.target.checked)}
            />
            <span>Pre-fill with realistic sample content (easy to edit and replace)</span>
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? 'Creating...' : 'Create & open builder'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Rename Modal */}
      <Dialog
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Rename resume"
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ctx = getStorageContext();
            if (ctx && renameTarget) {
              await renameResume(ctx, renameTarget.id, renameValue);
              setRenameTarget(null);
              addToast({ title: 'Resume renamed', variant: 'success' });
            }
          }}
          className="space-y-4"
        >
          <Input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} autoFocus />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button type="submit">Save name</Button>
          </div>
        </form>
      </Dialog>

      {/* Delete Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          const ctx = getStorageContext();
          if (!ctx || !deleteTarget) return;
          try {
            await removeResume(ctx, deleteTarget.id);
            setDeleteTarget(null);
            addToast({ title: 'Resume deleted', variant: 'default' });
          } catch {
            addToast({ title: 'Could not delete resume', variant: 'error' });
          }
        }}
        title="Delete resume?"
        description={`"${deleteTarget?.title}" and its saved version snapshots will be permanently removed.`}
        confirmLabel="Delete resume"
        danger
      />
    </div>
  );
};
