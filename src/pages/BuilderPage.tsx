import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  closestCenter,
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CloudCheck,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  GripVertical,
  History,
  Keyboard,
  Lightbulb,
  Loader2,
  Palette,
  Redo2,
  Target,
  Undo2,
} from 'lucide-react';
import { AnimatedBar, MOTION_EASE } from '../components/motion/MotionPrimitives';
import { ResponsiveResumeSheet } from '../components/ScaledResumePreview';
import { Button, SkeletonBlock } from '../components/ui/Primitives';
import { BuilderDesignPanel } from '../modules/builder/BuilderDesignPanel';
import { BuilderExportMenu, ExportFormatType } from '../modules/builder/BuilderExportMenu';
import { BuilderHistoryDialog } from '../modules/builder/BuilderHistoryDialog';
import { BuilderSectionForms } from '../modules/builder/BuilderSectionForms';
import {
  evaluateResumeCompletion,
  evaluateResumeHealth,
  getContextualSuggestionsForSection,
} from '../modules/health/healthEngine';
import { isProTemplate, TEMPLATE_DEFINITIONS } from '../modules/templates/templateConfig';
import { useAuthStore } from '../stores/useAuthStore';
import { useResumeStore } from '../stores/useResumeStore';
import { useUiStore } from '../stores/useUiStore';
import { SECTION_LABELS, SectionKey } from '../types/resume';

const SortableSectionRow: React.FC<{
  sectionKey: SectionKey;
  active: boolean;
  hidden: boolean;
  onSelect: () => void;
  onToggleHidden: () => void;
}> = ({ sectionKey, active, hidden, onSelect, onToggleHidden }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: sectionKey,
    disabled: sectionKey === 'personal',
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center justify-between gap-1 rounded-xl border px-2 py-1.5 text-sm transition-[background-color,border-color,box-shadow] duration-150 ${
        isDragging
          ? 'relative z-20 border-[var(--accent)] bg-[var(--surface)] shadow-lg ring-2 ring-[var(--accent)]/20'
          : active
            ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60 text-[var(--accent-ink)]'
            : 'border-transparent text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        {sectionKey !== 'personal' ? (
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Reorder ${SECTION_LABELS[sectionKey]}`}
            className="shrink-0 cursor-grab p-0.5 text-[var(--muted)] hover:text-[var(--ink)] active:cursor-grabbing"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}
        <button
          type="button"
          onClick={onSelect}
          className={`min-w-0 flex-1 truncate py-1 text-left text-xs font-medium ${hidden ? 'opacity-50 line-through' : ''}`}
        >
          {SECTION_LABELS[sectionKey]}
        </button>
      </div>
      {sectionKey !== 'personal' && (
        <button
          type="button"
          onClick={onToggleHidden}
          aria-label={hidden ? `Show ${SECTION_LABELS[sectionKey]}` : `Hide ${SECTION_LABELS[sectionKey]}`}
          title={hidden ? 'Show section' : 'Hide section'}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--ink)]"
        >
          {hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
      )}
    </div>
  );
};

export const BuilderPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getStorageContext, profile, plan, isGuest } = useAuthStore();
  const isPro = !isGuest && plan === 'pro';
  const {
    activeResume,
    loadingActive,
    versions,
    saveStatus,
    lastSavedAt,
    past,
    future,
    loadActiveResume,
    mutateActiveResume,
    undo,
    redo,
    saveVersion,
    removeVersion,
    restoreVersion,
    flushSave,
  } = useResumeStore();
  const { addToast, trackEvent } = useUiStore();

  const [activeSection, setActiveSection] = useState<SectionKey>('personal');
  const [editorMode, setEditorMode] = useState<'content' | 'design'>('content');
  const [mobileTab, setMobileTab] = useState<'edit' | 'preview'>('edit');
  const [mobileSectionsOpen, setMobileSectionsOpen] = useState(false);
  const [previewZoom, setPreviewZoom] = useState<'fit' | 'actual' | 'zoom'>('fit');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exporting, setExporting] = useState<ExportFormatType | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [livePageInfo, setLivePageInfo] = useState<{
    pages: number;
    overflowsPageOne: boolean;
    heightPx: number;
  } | null>(null);
  const deferredPreviewResume = useDeferredValue(activeResume);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    const ctx = getStorageContext();
    if (ctx && id) {
      void loadActiveResume(ctx, id);
    }
    const flushPending = () => {
      const activeCtx = getStorageContext();
      if (activeCtx && useResumeStore.getState().saveStatus === 'saving') {
        void flushSave(activeCtx);
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushPending();
    };
    window.addEventListener('beforeunload', flushPending);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('beforeunload', flushPending);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flushPending();
    };
  }, [getStorageContext, id, loadActiveResume, flushSave]);

  // Keyboard shortcuts: Cmd/Ctrl+Z, Shift+Cmd/Ctrl+Z, Cmd/Ctrl+S
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const ctx = getStorageContext();
      if (!ctx || !activeResume) return;
      const meta = e.metaKey || e.ctrlKey;
      if (!meta) return;

      if (
        e.key.toLowerCase() === 'z' &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        if (e.shiftKey) redo(ctx);
        else undo(ctx);
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveVersion(ctx, `Manual save · ${new Date().toLocaleTimeString()}`).then((v) => {
          if (v) addToast({ title: 'Version snapshot saved', variant: 'success' });
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeResume, getStorageContext, undo, redo, saveVersion, addToast]);

  const healthSummary = useMemo(() => {
    if (!activeResume) return null;
    return evaluateResumeHealth(activeResume, profile?.goal || 'fresher');
  }, [activeResume, profile?.goal]);

  const completionReport = useMemo(() => {
    if (!activeResume) return null;
    return evaluateResumeCompletion(activeResume, profile?.goal || 'fresher');
  }, [activeResume, profile?.goal]);

  const contextualTips = useMemo(() => {
    if (!activeResume) return [];
    return getContextualSuggestionsForSection(activeResume, activeSection);
  }, [activeResume, activeSection]);

  const handleUpdate = (
    updater: (prev: NonNullable<typeof activeResume>) => NonNullable<typeof activeResume>
  ) => {
    const ctx = getStorageContext();
    if (!ctx) return;
    mutateActiveResume(ctx, updater, true);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !activeResume) return;
    if (active.id === 'personal' || over.id === 'personal') return;
    const oldIndex = activeResume.sectionOrder.indexOf(active.id as SectionKey);
    const newIndex = activeResume.sectionOrder.indexOf(over.id as SectionKey);
    if (oldIndex < 0 || newIndex < 0) return;
    handleUpdate((prev) => {
      prev.sectionOrder = arrayMove(prev.sectionOrder, oldIndex, newIndex);
      return prev;
    });
  };

  const handleCopyPlainText = async () => {
    if (!activeResume) return;
    setExportMenuOpen(false);
    if (!isPro && isProTemplate(activeResume.templateId)) {
      addToast({
        title: 'Pro template selected',
        description: 'Upgrade to Pro or switch to a Free template to copy formatted output.',
        variant: 'warning',
      });
      navigate('/app/upgrade');
      return;
    }
    try {
      const mod = await import('../modules/export/exportResume');
      const txt = mod.generateResumePlainText(activeResume, { includeWatermark: !isPro });
      await navigator.clipboard.writeText(txt);
      trackEvent('copy_plain_text', { template: activeResume.templateId });
      addToast({ title: 'ATS plain text copied to clipboard', variant: 'success' });
    } catch {
      addToast({
        title: 'Clipboard copy failed',
        description: 'Use Download Plain Text (.txt) from the export menu instead.',
        variant: 'warning',
      });
    }
  };

  const runExport = async (
    format: ExportFormatType,
    snapshotLabel: string,
    toastSuccess: string,
    failureTitle: string
  ) => {
    if (!activeResume) return;
    const ctx = getStorageContext();
    setExportMenuOpen(false);
    if (format !== 'json' && !isPro && isProTemplate(activeResume.templateId)) {
      addToast({
        title: 'Pro template selected',
        description: 'Upgrade to Pro or switch to Minimal (Free) to export this layout.',
        variant: 'warning',
      });
      navigate('/app/upgrade');
      return;
    }
    setExporting(format);
    try {
      const mod = await import('../modules/export/exportResume');
      const exportOpts = { includeWatermark: !isPro };
      if (format === 'pdf') await mod.exportResumeToPdf(activeResume, exportOpts);
      else if (format === 'docx') await mod.exportResumeToDocx(activeResume, exportOpts);
      else if (format === 'txt') await mod.exportResumeToTxt(activeResume, exportOpts);
      else if (format === 'html') await mod.exportResumeToHtml(activeResume, exportOpts);
      else await mod.exportResumeToJson(activeResume);

      trackEvent(`export_${format}`, { template: activeResume.templateId });
      if (ctx && format !== 'json') {
        await saveVersion(ctx, `${snapshotLabel} · ${new Date().toLocaleDateString()}`);
      }
      addToast({ title: toastSuccess, variant: 'success' });
    } catch {
      addToast({ title: failureTitle, description: 'Please try again.', variant: 'error' });
    } finally {
      setExporting(null);
    }
  };

  if (loadingActive) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 p-6">
        <SkeletonBlock className="h-12 w-full" />
        <div className="grid gap-6 lg:grid-cols-12">
          <SkeletonBlock className="h-[600px] lg:col-span-5" />
          <SkeletonBlock className="h-[600px] lg:col-span-7" />
        </div>
      </div>
    );
  }

  if (!activeResume) {
    return (
      <div className="mx-auto max-w-lg p-10 text-center">
        <h1 className="font-display text-2xl font-medium">Resume not found</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          This resume may have been deleted or belongs to a different account.
        </p>
        <Button className="mt-6" onClick={() => navigate('/app')}>
          Back to dashboard
        </Button>
      </div>
    );
  }

  const ctx = getStorageContext();

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col lg:h-[calc(100vh-4rem)] lg:overflow-hidden">
      {/* Contextual Builder Toolbar */}
      <div className="no-print border-b border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              to="/app"
              aria-label="Back to resumes"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <input
              aria-label="Resume title"
              value={activeResume.title}
              onChange={(e) =>
                handleUpdate((prev) => {
                  prev.title = e.target.value;
                  return prev;
                })
              }
              className="min-w-0 max-w-[168px] rounded-lg bg-transparent px-2 py-1 font-display text-base font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] focus:bg-[var(--surface-subtle)] focus:outline-none sm:max-w-xs"
            />
            <span className="hidden items-center gap-1 text-xs text-[var(--muted)] sm:inline-flex">
              {saveStatus === 'saving' ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Saving draft...
                </>
              ) : saveStatus === 'saved' ? (
                <>
                  <CloudCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Draft saved
                  {lastSavedAt
                    ? ` · ${new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                    : ''}
                </>
              ) : saveStatus === 'error' ? (
                <span className="text-[var(--danger)]">Sync issue</span>
              ) : lastSavedAt ? (
                <>
                  <CloudCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Synced
                </>
              ) : null}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden items-center gap-1 sm:flex">
              <button
                type="button"
                disabled={past.length === 0}
                onClick={() => ctx && undo(ctx)}
                aria-label="Undo"
                title="Undo (Ctrl+Z)"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--line)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] disabled:opacity-40"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={future.length === 0}
                onClick={() => ctx && redo(ctx)}
                aria-label="Redo"
                title="Redo (Ctrl+Shift+Z)"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--line)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] disabled:opacity-40"
              >
                <Redo2 className="h-4 w-4" />
              </button>
            </div>

            <Button
              size="sm"
              variant="secondary"
              aria-label="Resume Health"
              onClick={() => navigate(`/app/resumes/${activeResume.id}/health`)}
            >
              <FileCheck2 className="h-4 w-4 text-[var(--accent)]" />
              <span className="hidden md:inline">
                Health {healthSummary ? `(${healthSummary.passedCount}/${healthSummary.checks.length})` : ''}
              </span>
            </Button>

            <Button
              size="sm"
              variant="secondary"
              aria-label="Job Match"
              onClick={() => navigate(`/app/resumes/${activeResume.id}/match`)}
            >
              <Target className="h-4 w-4 text-[var(--accent)]" />
              <span className="hidden md:inline">Job Match</span>
            </Button>

            <Button
              size="sm"
              variant="secondary"
              aria-label="Version History"
              onClick={() => setHistoryOpen(true)}
            >
              <History className="h-4 w-4" />
              <span className="hidden xl:inline">Versions ({versions.length})</span>
            </Button>

            <BuilderExportMenu
              open={exportMenuOpen}
              setOpen={setExportMenuOpen}
              exporting={exporting}
              isPro={isPro}
              usingProTemplate={isProTemplate(activeResume.templateId)}
              onSwitchToFreeTemplate={() => {
                const def = TEMPLATE_DEFINITIONS.minimal;
                handleUpdate((prev) => {
                  prev.templateId = 'minimal';
                  prev.design.accent = def.defaultAccent;
                  prev.design.font = def.defaultFont;
                  prev.design.headerAlign = def.headerAlign;
                  prev.design.showPhoto = def.hasPhoto;
                  return prev;
                });
                addToast({
                  title: 'Switched to Minimal (Free)',
                  description: 'You can now export cleanly.',
                  variant: 'success',
                });
              }}
              onUpgrade={() => navigate('/app/upgrade')}
              onExportPdf={() =>
                void runExport('pdf', 'PDF Export', 'Selectable-text PDF exported', 'PDF export failed')
              }
              onExportDocx={() =>
                void runExport('docx', 'Word DOCX Export', 'Aligned Word (.docx) exported', 'DOCX export failed')
              }
              onExportTxt={() =>
                void runExport('txt', 'Plain Text Export', 'Plain Text (.txt) exported', 'Plain text export failed')
              }
              onExportHtml={() =>
                void runExport('html', 'HTML Export', 'Web HTML (.html) exported', 'HTML export failed')
              }
              onExportJson={() =>
                void runExport('json', 'JSON Backup', 'JSON backup (.json) downloaded', 'JSON export failed')
              }
              onCopyPlainText={() => void handleCopyPlainText()}
            />
          </div>
        </div>

        {/* Mobile Edit / Preview switcher */}
        <div className="mt-2.5 flex gap-1 rounded-full bg-[var(--surface-subtle)] p-1 lg:hidden">
          {(['edit', 'preview'] as const).map((tab) => {
            const isActive = mobileTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setMobileTab(tab)}
                className={`relative flex-1 cursor-pointer rounded-full py-1.5 text-xs font-medium transition-colors ${
                  isActive ? 'text-[var(--ink)]' : 'text-[var(--muted)]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="builder-mobile-tab"
                    transition={{ duration: 0.2, ease: MOTION_EASE }}
                    className="absolute inset-0 rounded-full bg-[var(--surface)] shadow-xs"
                  />
                )}
                <span className="relative z-10">{tab === 'edit' ? 'Edit' : 'Live Preview'}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid flex-1 lg:min-h-0 lg:grid-cols-12 lg:overflow-hidden">
        <div
          className={`no-print border-r border-[var(--line)] bg-[var(--bg)] lg:col-span-6 lg:h-full lg:overflow-y-auto overscroll-contain scroll-smooth 2xl:col-span-5 ${
            mobileTab === 'preview' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Content vs Design switch */}
          <div className="flex items-center gap-2 border-b border-[var(--line)] bg-[var(--surface)] px-4 py-2.5">
            {(
              [
                { key: 'content', label: 'Sections & Content', Icon: FileText },
                { key: 'design', label: 'Template & Formatting', Icon: Palette },
              ] as const
            ).map(({ key, label, Icon }) => {
              const isActive = editorMode === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setEditorMode(key)}
                  className={`relative inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors ${
                    isActive ? 'text-[var(--bg)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="builder-editor-mode"
                      transition={{ duration: 0.2, ease: MOTION_EASE }}
                      className="absolute inset-0 rounded-full bg-[var(--ink)]"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>

          {editorMode === 'design' ? (
            <BuilderDesignPanel
              resume={activeResume}
              onUpdate={handleUpdate}
              onOpenPersonalPhoto={() => {
                setEditorMode('content');
                setActiveSection('personal');
              }}
            />
          ) : (
            <div className="grid min-w-0 grid-cols-1 2xl:grid-cols-12">
              <div className="border-b border-[var(--line)] bg-[var(--surface)] p-2.5 2xl:col-span-4 2xl:border-r 2xl:border-b-0">
                <div className="mb-1.5 flex items-center justify-between px-2">
                  <span className="text-[11px] font-semibold tracking-[0.06em] text-[var(--muted)] uppercase">
                    <span className="2xl:hidden">Section: {SECTION_LABELS[activeSection]}</span>
                    <span className="hidden 2xl:inline">Drag to reorder</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileSectionsOpen((v) => !v)}
                    className="cursor-pointer rounded-md border border-[var(--line)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] 2xl:hidden"
                  >
                    {mobileSectionsOpen ? 'Done' : 'Switch / Reorder'}
                  </button>
                </div>
                <div className={mobileSectionsOpen ? 'block' : 'hidden 2xl:block'}>
                  <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                    <SortableContext
                      items={activeResume.sectionOrder}
                      strategy={verticalListSortingStrategy}
                    >
                      <div className="space-y-0.5">
                        {activeResume.sectionOrder.map((sec) => {
                          const isHidden = activeResume.hiddenSections.includes(sec);
                          return (
                            <SortableSectionRow
                              key={sec}
                              sectionKey={sec}
                              active={activeSection === sec}
                              hidden={isHidden}
                              onSelect={() => {
                                setActiveSection(sec);
                                setMobileSectionsOpen(false);
                              }}
                              onToggleHidden={() =>
                              handleUpdate((prev) => {
                                const set = new Set(prev.hiddenSections);
                                if (set.has(sec)) set.delete(sec);
                                else set.add(sec);
                                prev.hiddenSections = Array.from(set);
                                return prev;
                              })
                            }
                          />
                        );
                      })}
                    </div>
                  </SortableContext>
                </DndContext>

                {completionReport && (
                  <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink)]">
                      <span>Completion</span>
                      <span className="font-mono text-[var(--accent)] tabular-nums">
                        {completionReport.percent}%
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <AnimatedBar
                        percent={completionReport.percent}
                        heightClass="h-1.5"
                        label="Resume completion"
                      />
                    </div>
                    {completionReport.duplicates.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveSection(completionReport.duplicates[0].section)}
                        className="mt-2.5 flex w-full cursor-pointer items-start gap-1.5 rounded-lg bg-[var(--warn-soft)]/70 px-2 py-1.5 text-left text-[11px] text-[var(--warn-ink)] hover:opacity-90"
                      >
                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                        <span className="line-clamp-2">{completionReport.duplicates[0].message}</span>
                      </button>
                    )}
                    {completionReport.missingItems.length > 0 ? (
                      <div className="mt-2 space-y-1">
                        {completionReport.missingItems.slice(0, 2).map((item, idx) => (
                          <button
                            key={`${item.section}_${idx}`}
                            type="button"
                            onClick={() => setActiveSection(item.section)}
                            className="flex w-full cursor-pointer items-center justify-between gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-left text-[11px] text-[var(--muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)]"
                          >
                            <span className="truncate">{item.label}</span>
                            <span className="shrink-0 font-mono text-[10px] text-[var(--accent)]">Fix →</span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--accent-ink)]">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>All core sections ready</span>
                      </div>
                    )}
                  <div className="mt-2.5 flex items-center gap-1.5 border-t border-[var(--line)] pt-2 text-[10px] text-[var(--muted)]">
                      <Keyboard className="h-3 w-3 shrink-0" />
                      <span>Ctrl+S save · Ctrl+Z undo · Ctrl+K jump</span>
                    </div>
                  </div>
                )}
                </div>
              </div>

              <div className="p-4 sm:p-5 2xl:col-span-8">
                <motion.div
                  key={activeSection}
                  initial={{ opacity: 0.5, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: MOTION_EASE }}
                >
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="font-display text-xl font-medium text-[var(--ink)]">
                      {SECTION_LABELS[activeSection]}
                    </h2>
                    {activeSection !== 'personal' &&
                      activeResume.hiddenSections.includes(activeSection) && (
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdate((prev) => {
                              prev.hiddenSections = prev.hiddenSections.filter((s) => s !== activeSection);
                              return prev;
                            })
                          }
                          className="cursor-pointer text-xs font-medium text-[var(--accent)] hover:underline"
                        >
                          Unhide section
                        </button>
                      )}
                  </div>

                  <BuilderSectionForms
                    resume={activeResume}
                    activeSection={activeSection}
                    onUpdate={handleUpdate}
                  />

                  {contextualTips.length > 0 && (
                    <div className="mt-4 space-y-2">
                      {contextualTips.map((tip, idx) => (
                        <div
                          key={`${tip.section}_${idx}`}
                          className="flex items-start gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5 text-xs"
                        >
                          <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                          <div>
                            <div className="font-semibold text-[var(--ink)]">{tip.title}</div>
                            <p className="mt-0.5 leading-relaxed text-[var(--muted)]">{tip.detail}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </motion.div>
              </div>
            </div>
          )}
        </div>

        {/* Right Live Preview Pane */}
        <div
          className={`overflow-auto overscroll-contain scroll-smooth bg-[var(--surface-subtle)] p-4 sm:p-6 lg:col-span-6 lg:h-full 2xl:col-span-7 ${
            mobileTab === 'edit' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
            <span>
              Live Preview · {TEMPLATE_DEFINITIONS[activeResume.templateId]?.name || activeResume.templateId} ·{' '}
              {activeResume.design.paperSize || 'A4'} · {activeResume.design.font}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {activeResume.design.pageLimit === 1 && livePageInfo?.overflowsPageOne && (
                <button
                  type="button"
                  onClick={() => {
                    handleUpdate((prev) => {
                      prev.design.spacing = 'compact';
                      if ((prev.design.fontSize || 10) > 9.5) {
                        prev.design.fontSize = Math.max(9, (prev.design.fontSize || 10) - 0.5);
                      }
                      return prev;
                    });
                    addToast({
                      title: 'Fitted layout toward 1 page',
                      description: 'PDF exports also auto-fit to preserve your 1-page formatting.',
                      variant: 'success',
                    });
                  }}
                  className="cursor-pointer rounded-full border border-amber-500/40 bg-amber-50 px-2.5 py-0.5 font-medium text-amber-900 transition-colors hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-200"
                >
                  Fit 1 page
                </button>
              )}
              <div className="inline-flex items-center rounded-full border border-[var(--line)] bg-[var(--surface)] p-0.5 text-[11px]">
                {(
                  [
                    ['fit', 'Fit'],
                    ['actual', '100%'],
                    ['zoom', '115%'],
                  ] as const
                ).map(([modeKey, label]) => (
                  <button
                    key={modeKey}
                    type="button"
                    onClick={() => setPreviewZoom(modeKey)}
                    className={`cursor-pointer rounded-full px-2 py-0.5 font-medium transition-colors ${
                      previewZoom === modeKey
                        ? 'bg-[var(--ink)] text-[var(--bg)]'
                        : 'text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {healthSummary && (
                <span className="font-mono tabular-nums">
                  ~{healthSummary.estimatedWords} words ·{' '}
                  {livePageInfo ? `${livePageInfo.pages} page${livePageInfo.pages > 1 ? 's' : ''}` : `~${healthSummary.estimatedPages} page${healthSummary.estimatedPages > 1 ? 's' : ''}`}
                </span>
              )}
            </div>
          </div>
          <ResponsiveResumeSheet
            resume={deferredPreviewResume || activeResume}
            showWatermark={!isPro}
            showPageBreakGuide
            zoomMode={previewZoom}
            onPageEstimateChange={setLivePageInfo}
            onSectionSelect={(secKey) => {
              setEditorMode('content');
              setActiveSection(secKey);
              setMobileTab('edit');
            }}
          />
        </div>
      </div>

      <BuilderHistoryDialog
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        activeResume={activeResume}
        versions={versions}
        onSaveSnapshot={async (label) => {
          if (!ctx) return;
          const created = await saveVersion(ctx, label);
          if (created) addToast({ title: 'Snapshot saved', variant: 'success' });
        }}
        onRestoreVersion={(ver) => {
          if (!ctx) return;
          restoreVersion(ctx, ver);
          addToast({ title: `Restored "${ver.label}"`, variant: 'success' });
        }}
        onDeleteVersion={async (versionId) => {
          if (!ctx) return;
          await removeVersion(ctx, versionId);
        }}
      />
    </div>
  );
};
