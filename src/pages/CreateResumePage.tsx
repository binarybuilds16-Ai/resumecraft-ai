import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  LayoutGrid,
  Loader2,
  Mic,
  PenLine,
  ScanText,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CameraCropModal } from '../components/CameraCropModal';
import { AnimatedBar } from '../components/motion/MotionPrimitives';
import { Button, Dialog } from '../components/ui/Primitives';
import { cancelAiAction, invokeAiAction } from '../modules/ai/aiClient';
import {
  ComposerAttachmentList,
  UploadedAttachment,
} from '../modules/create/ComposerAttachmentList';
import { CreateTemplateDrawer } from '../modules/create/CreateTemplateDrawer';
import {
  AiResumeDraftResult,
  buildResumeObjectFromAiDraft,
  extractDocumentContent,
  parseRawTextLocallyToResume,
} from '../modules/create/documentExtractor';
import { useVoiceInput } from '../modules/create/useVoiceInput';
import { isProTemplate, TEMPLATE_DEFINITIONS } from '../modules/templates/templateConfig';
import { COMPOSER_SESSION_KEY, useAuthStore } from '../stores/useAuthStore';
import { useResumeStore } from '../stores/useResumeStore';
import { useUiStore } from '../stores/useUiStore';
import { createDefaultResume, createId, PageLimitOption, Resume, TemplateId } from '../types/resume';



export const CreateResumePage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const { user, profile, isGuest, enterGuestMode, getStorageContext, updateAccountProfile } =
    useAuthStore();
  const { createNewResume } = useResumeStore();
  const { addToast } = useUiStore();

  const initialTemplateParam = searchParams.get('template') as TemplateId | null;
  const validParamTemplate =
    initialTemplateParam && TEMPLATE_DEFINITIONS[initialTemplateParam]
      ? initialTemplateParam
      : null;

  const [composerText, setComposerText] = useState<string>(() => {
    try {
      return sessionStorage.getItem(COMPOSER_SESSION_KEY) || '';
    } catch {
      return '';
    }
  });
  const [attachments, setAttachments] = useState<UploadedAttachment[]>([]);
  const [dragActive, setDragActive] = useState(false);

  // Template & tailoring drawer state (for "Choose Template" mode)
  const [showTemplatePanel, setShowTemplatePanel] = useState<boolean>(Boolean(validParamTemplate));
  const [selectedTemplateId, setSelectedTemplateId] = useState<TemplateId>(
    validParamTemplate || 'fresher'
  );
  const [userPickedTemplate, setUserPickedTemplate] = useState<boolean>(Boolean(validParamTemplate));
  const [targetRole, setTargetRole] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [pageLimit, setPageLimit] = useState<PageLimitOption>('auto');

  // Extraction & AI build progress
  const [processingState, setProcessingState] = useState<{
    active: boolean;
    label: string;
    percent: number;
  }>({ active: false, label: '', percent: 0 });
  const [buildError, setBuildError] = useState<string | null>(null);

  // Modals
  const [cameraOpen, setCameraOpen] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const pendingBuildModeRef = useRef<'quick' | 'template' | null>(null);

  // Refs for file inputs and abort controllers
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ocrImageInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const extractAbortRef = useRef<AbortController | null>(null);

  // Persist typed input in sessionStorage so login/signup navigation never loses it
  useEffect(() => {
    try {
      if (composerText) {
        sessionStorage.setItem(COMPOSER_SESSION_KEY, composerText);
      } else {
        sessionStorage.removeItem(COMPOSER_SESSION_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [composerText]);

  // Auto-resize textarea gently up to 340px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(340, Math.max(152, el.scrollHeight))}px`;
  }, [composerText]);

  // English-only Voice Input
  const voice = useVoiceInput({
    onFinalChunk: (chunk) => {
      setComposerText((prev) => {
        const trimmed = prev.trimEnd();
        return trimmed ? `${trimmed} ${chunk}` : chunk;
      });
    },
  });

  const combinedSourceText = useMemo(() => {
    const parts: string[] = [];
    if (composerText.trim()) parts.push(composerText.trim());
    for (const att of attachments) {
      if (att.text.trim() && !att.importedResumeJson) {
        parts.push(`--- Source: ${att.fileName} ---\n${att.text.trim()}`);
      }
    }
    return parts.join('\n\n').trim();
  }, [composerText, attachments]);

  const jsonBackupAttachment = useMemo(
    () => attachments.find((a) => Boolean(a.importedResumeJson)),
    [attachments]
  );

  const hasAnyInput = combinedSourceText.length > 0 || Boolean(jsonBackupAttachment);

  const ensureWorkspaceContext = useCallback(async () => {
    let ctx = getStorageContext();
    if (!ctx) {
      try {
        await enterGuestMode();
      } catch {
        setBuildError('Could not open the guest workspace. Check browser storage access and retry.');
        return null;
      }
      ctx = useAuthStore.getState().getStorageContext();
    }
    return ctx;
  }, [enterGuestMode, getStorageContext]);

  const handleFilesAdded = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      setBuildError(null);
      const controller = new AbortController();
      extractAbortRef.current = controller;

      try {
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          if (controller.signal.aborted) break;
          setProcessingState({
            active: true,
            label: `Processing ${file.name} (${i + 1}/${files.length})...`,
            percent: 12,
          });
          try {
            const extracted = await extractDocumentContent(
              file,
              (pct, stage) => {
                setProcessingState({ active: true, label: stage, percent: pct });
              },
              controller.signal
            );
            setAttachments((prev) => [
              ...prev,
              {
                ...extracted,
                id: createId('att'),
                expanded: Boolean(extracted.warning),
              },
            ]);
            addToast({
              title: extracted.usedOcr ? `Scanned ${file.name}` : `Added ${file.name}`,
              description: extracted.usedOcr
                ? 'English OCR finished. You can review or edit the extracted text below.'
                : 'Ready to include in your resume.',
              variant: 'success',
            });
          } catch (err) {
            if (err instanceof DOMException && err.name === 'AbortError') {
              addToast({ title: 'Document processing cancelled', variant: 'default' });
              break;
            }
            const msg = err instanceof Error ? err.message : `Could not read ${file.name}.`;
            setBuildError(msg);
            addToast({ title: 'Could not read file', description: msg, variant: 'error' });
          }
        }
      } finally {
        extractAbortRef.current = null;
        setProcessingState({ active: false, label: '', percent: 0 });
      }
    },
    [addToast]
  );

  const handleCancelProcessing = () => {
    extractAbortRef.current?.abort();
    extractAbortRef.current = null;
    cancelAiAction('create_resume');
    cancelAiAction('vision_ocr');
    setProcessingState({ active: false, label: '', percent: 0 });
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        addToast({ title: 'Clipboard is empty', variant: 'default' });
        return;
      }
      setComposerText((prev) => (prev.trim() ? `${prev.trim()}\n\n${text.trim()}` : text.trim()));
      setBuildError(null);
      textareaRef.current?.focus();
    } catch {
      addToast({
        title: 'Clipboard access blocked',
        description: 'Press Ctrl+V / Cmd+V directly inside the text box.',
        variant: 'default',
      });
      textareaRef.current?.focus();
    }
  };

  const handleRunVisionOcr = async (att: UploadedAttachment) => {
    if (!att.imageBase64 || !att.imageMimeType) return;
    setAttachments((prev) =>
      prev.map((a) => (a.id === att.id ? { ...a, visionScanning: true } : a))
    );
    const res = await invokeAiAction<{ text: string; confidenceNote?: string }>({
      action: 'ocrDocumentImage',
      text: `Extract English text from ${att.fileName}`,
      imageData: {
        base64: att.imageBase64,
        mimeType: att.imageMimeType,
      },
      cancelKey: 'vision_ocr',
    });

    setAttachments((prev) =>
      prev.map((a) => {
        if (a.id !== att.id) return a;
        if (res.ok && res.result?.text) {
          return {
            ...a,
            text: res.result.text,
            visionScanning: false,
            warning: res.result.confidenceNote || undefined,
            expanded: true,
          };
        }
        return { ...a, visionScanning: false };
      })
    );

    if (res.ok && res.result?.text) {
      addToast({
        title: 'AI Vision Scan complete',
        description: 'Extracted text updated. Review any details before building.',
        variant: 'success',
      });
    } else if (res.code !== 'ABORTED') {
      addToast({
        title: 'AI Vision Scan unavailable',
        description: res.message || 'You can still edit the local OCR text directly.',
        variant: 'error',
      });
    }
  };

  const handleRestoreJsonBackup = async (att: UploadedAttachment) => {
    if (!att.importedResumeJson) return;
    const ctx = await ensureWorkspaceContext();
    if (!ctx) return;

    const raw = att.importedResumeJson;
    const templateId: TemplateId =
      raw.templateId && TEMPLATE_DEFINITIONS[raw.templateId] ? raw.templateId : 'fresher';
    const base = createDefaultResume(ctx.uid, templateId, raw.title || 'Restored Resume');
    const restored: Resume = {
      ...base,
      ...raw,
      id: createId('res'),
      ownerId: ctx.uid,
      templateId,
      design: { ...base.design, ...(raw.design || {}) },
      content: { ...base.content, ...(raw.content || {}) },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    try {
      const created = await createNewResume(ctx, restored);
      sessionStorage.removeItem(COMPOSER_SESSION_KEY);
      addToast({ title: 'Resume backup restored', variant: 'success' });
      navigate(`/app/resumes/${created.id}`);
    } catch (err) {
      addToast({
        title: 'Could not restore backup',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const executeResumeBuild = useCallback(
    async (mode: 'quick' | 'template', useAi: boolean) => {
      if (voice.isRecording) {
        voice.stopRecording();
      }
      setBuildError(null);

      // If only a JSON backup was uploaded and no text, restore it directly
      if (!combinedSourceText && jsonBackupAttachment) {
        await handleRestoreJsonBackup(jsonBackupAttachment);
        return;
      }

      if (combinedSourceText.length < 15) {
        setBuildError(
          'Add a few career details, upload a resume, scan a document, or use voice input — or click Build Manually to start from a clean sheet.'
        );
        textareaRef.current?.focus();
        return;
      }

      const ctx = await ensureWorkspaceContext();
      if (!ctx) return;

      const effectiveTemplateOverride =
        mode === 'template' || userPickedTemplate ? selectedTemplateId : undefined;
      const effectivePageLimit = mode === 'template' ? pageLimit : undefined;

      setProcessingState({
        active: true,
        label: useAi
          ? 'Structuring your career details in professional English...'
          : 'Organizing your details locally...',
        percent: 35,
      });

      try {
        let resumeToSave: Resume | null = null;
        let usedLocalFallback = false;
        let missingInfoCount = 0;

        if (useAi) {
          const res = await invokeAiAction<AiResumeDraftResult>({
            action: 'buildResumeDraft',
            text: combinedSourceText.slice(0, 28000),
            context: {
              role: targetRole.trim() || undefined,
              jobDescription: jobDescription.trim().slice(0, 8000) || undefined,
              pageLimit: effectivePageLimit || 'auto',
            },
            cancelKey: 'create_resume',
          });

          if (res.code === 'ABORTED') {
            setProcessingState({ active: false, label: '', percent: 0 });
            return;
          }

          if (res.ok && res.result) {
            setProcessingState({
              active: true,
              label: 'Formatting your resume template...',
              percent: 82,
            });
            resumeToSave = buildResumeObjectFromAiDraft({
              ownerId: ctx.uid,
              draft: res.result,
              overrideTemplateId: effectiveTemplateOverride,
              overridePageLimit: effectivePageLimit,
              targetRole: targetRole.trim() || undefined,
            });
            missingInfoCount = res.result.missingInfo?.length || 0;
          } else {
            // Seamless deterministic fallback so user is NEVER blocked by quota or network hiccup
            usedLocalFallback = true;
            resumeToSave = parseRawTextLocallyToResume({
              ownerId: ctx.uid,
              rawText: combinedSourceText,
              templateId: effectiveTemplateOverride || 'fresher',
              pageLimit: effectivePageLimit || 1,
              targetRole: targetRole.trim() || undefined,
            });
          }
        } else {
          usedLocalFallback = true;
          resumeToSave = parseRawTextLocallyToResume({
            ownerId: ctx.uid,
            rawText: combinedSourceText,
            templateId: effectiveTemplateOverride || 'fresher',
            pageLimit: effectivePageLimit || 1,
            targetRole: targetRole.trim() || undefined,
          });
        }

        setProcessingState({ active: true, label: 'Saving draft to workspace...', percent: 94 });
        const created = await createNewResume(ctx, resumeToSave);
        try {
          sessionStorage.removeItem(COMPOSER_SESSION_KEY);
        } catch {
          // ignore
        }

        addToast({
          title: usedLocalFallback ? 'Resume draft created locally' : 'Resume draft ready',
          description: usedLocalFallback
            ? 'Your information was structured locally with zero invented facts. Edit any section in the builder.'
            : missingInfoCount > 0
              ? `Built from your supplied details. Add any optional missing fields in the editor.`
              : 'Built from your supplied details using professional English.',
          variant: 'success',
        });

        navigate(`/app/resumes/${created.id}`);
      } catch (err) {
        const msg =
          err instanceof Error && err.message === 'GUEST_LIMIT'
            ? 'Guest mode limit reached. Sign in for unlimited cloud resumes, or delete an older guest draft in your workspace.'
            : err instanceof Error
              ? err.message
              : 'Could not create your resume draft. Please try again.';
        setBuildError(msg);
        addToast({ title: 'Could not build resume', description: msg, variant: 'error' });
      } finally {
        setProcessingState({ active: false, label: '', percent: 0 });
      }
    },
    [
      addToast,
      combinedSourceText,
      createNewResume,
      ensureWorkspaceContext,
      jobDescription,
      jsonBackupAttachment,
      navigate,
      pageLimit,
      selectedTemplateId,
      targetRole,
      userPickedTemplate,
      voice,
    ]
  );

  const handleStartBuild = (mode: 'quick' | 'template') => {
    if (!combinedSourceText && jsonBackupAttachment) {
      void handleRestoreJsonBackup(jsonBackupAttachment);
      return;
    }
    if (combinedSourceText.length < 15) {
      setBuildError(
        'Paste your career details, upload a resume, scan a document, or use voice input — or click Build Manually to start blank.'
      );
      textareaRef.current?.focus();
      return;
    }

    const hasConsent = Boolean(profile?.aiConsent);
    if (!hasConsent) {
      pendingBuildModeRef.current = mode;
      setConsentOpen(true);
      return;
    }

    void executeResumeBuild(mode, true);
  };

  const handleConfirmConsentAndBuild = async () => {
    setConsentOpen(false);
    const mode = pendingBuildModeRef.current || 'quick';
    pendingBuildModeRef.current = null;
    if (!(await ensureWorkspaceContext())) return;
    await updateAccountProfile({ aiConsent: true });
    void executeResumeBuild(mode, true);
  };

  const handleBuildOfflineInstead = () => {
    setConsentOpen(false);
    const mode = pendingBuildModeRef.current || 'quick';
    pendingBuildModeRef.current = null;
    void executeResumeBuild(mode, false);
  };

  const handleBuildManually = async () => {
    setBuildError(null);
    const ctx = await ensureWorkspaceContext();
    if (!ctx) return;
    const templateToUse = userPickedTemplate ? selectedTemplateId : 'fresher';
    const title = targetRole.trim() ? `${targetRole.trim()} Resume` : 'Untitled Resume';
    const blank = createDefaultResume(ctx.uid, templateToUse, title);
    if (pageLimit !== 'auto') {
      blank.design.pageLimit = pageLimit;
    }
    try {
      const created = await createNewResume(ctx, blank);
      addToast({ title: 'Blank resume created', variant: 'success' });
      navigate(`/app/resumes/${created.id}`);
    } catch (err) {
      const msg =
        err instanceof Error && err.message === 'GUEST_LIMIT'
          ? 'Guest mode limit reached. Sign in for unlimited cloud drafts or open your existing draft.'
          : 'Could not create blank resume.';
      setBuildError(msg);
      addToast({ title: 'Could not create resume', description: msg, variant: 'error' });
    }
  };

  const handleClearAll = () => {
    if (voice.isRecording) voice.cancelRecording();
    setComposerText('');
    setAttachments([]);
    setBuildError(null);
    try {
      sessionStorage.removeItem(COMPOSER_SESSION_KEY);
    } catch {
      // ignore
    }
  };

  const selectedTemplateDef = TEMPLATE_DEFINITIONS[selectedTemplateId];

  return (
    <section className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      {/* Focused Workspace Header */}
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-[11px] font-semibold tracking-[0.14em] text-[var(--accent-ink)] uppercase">
          Universal Resume Workspace
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-5xl">
          Let&apos;s Build Your Resume
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--muted)] sm:text-base">
          Paste, upload, scan or speak. Turn your career information into a professional resume in
          minutes.
        </p>
      </div>

      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.docx,.txt,.json,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/jpeg,image/png,image/webp"
        onChange={(e) => {
          if (e.target.files) void handleFilesAdded(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={ocrImageInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        onChange={(e) => {
          if (e.target.files) void handleFilesAdded(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Main Composer Card */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (e.dataTransfer.files?.length) {
            void handleFilesAdded(e.dataTransfer.files);
          }
        }}
        className={`relative mt-8 rounded-[24px] border bg-[var(--surface)] shadow-sm transition-[border-color,box-shadow] ${
          dragActive
            ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/25'
            : 'border-[var(--line-strong)] focus-within:border-[var(--accent)] focus-within:shadow-md'
        }`}
      >
        {/* Drag overlay */}
        {dragActive && (
          <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center rounded-[24px] bg-[var(--surface)]/95 backdrop-blur-xs">
            <Upload className="h-8 w-8 text-[var(--accent)]" />
            <p className="mt-2 text-sm font-semibold text-[var(--ink)]">
              Drop PDF, DOCX, TXT, or document images here
            </p>
            <p className="text-xs text-[var(--muted)]">
              Selectable text and English OCR scanning run automatically
            </p>
          </div>
        )}

        {/* Active Voice Recording Bar */}
        {voice.isRecording && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--accent-soft)]/50 px-4 py-2.5 sm:px-5">
            <div className="flex items-center gap-2.5 text-xs font-medium text-[var(--ink)]">
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
              <span>Listening in English</span>
              <span className="font-mono text-[var(--muted)] tabular-nums">
                {voice.formattedDuration}
              </span>
              {voice.interimTranscript && (
                <span className="max-w-[260px] truncate italic text-[var(--muted)]">
                  &ldquo;{voice.interimTranscript}&rdquo;
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={voice.cancelRecording}
                className="h-7 px-2.5 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={voice.stopRecording}
                className="h-7 px-3 text-xs"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop &amp; Keep
              </Button>
            </div>
          </div>
        )}

        {/* Voice error banner */}
        {voice.error && (
          <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200 sm:px-5">
            <span>{voice.error}</span>
            <button
              type="button"
              onClick={voice.clearError}
              aria-label="Dismiss voice notice"
              className="cursor-pointer rounded p-1 hover:bg-black/5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Expandable Input Textarea */}
        <div className="p-4 pb-2 sm:p-5 sm:pb-3">
          <textarea
            ref={textareaRef}
            value={composerText}
            onChange={(e) => {
              setComposerText(e.target.value);
              if (buildError) setBuildError(null);
            }}
            rows={5}
            aria-label="Career information composer"
            placeholder="Paste your old resume, biodata, education, experience, skills, projects or simply tell us about yourself..."
            className="w-full resize-none bg-transparent text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--muted)]/85 focus:outline-none sm:text-[15px]"
          />
        </div>

        {/* Integrated Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] px-3.5 py-2.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handlePasteClipboard()}
              title="Paste text from clipboard"
              aria-label="Paste text from clipboard"
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--line-strong)] hover:bg-[var(--surface)]"
            >
              <ClipboardPaste className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Paste</span>
            </button>

            <button
              type="button"
              disabled={processingState.active}
              onClick={() => fileInputRef.current?.click()}
              title="Upload PDF, DOCX, TXT, image, or ResumeCraft JSON backup"
              aria-label="Upload resume or career documents"
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--line-strong)] hover:bg-[var(--surface)] disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Upload</span>
            </button>

            <button
              type="button"
              disabled={processingState.active}
              onClick={() => ocrImageInputRef.current?.click()}
              title="Scan a document image with English OCR (JPEG, PNG, WEBP)"
              aria-label="Scan document image with English OCR"
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--line-strong)] hover:bg-[var(--surface)] disabled:opacity-50"
            >
              <ScanText className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>OCR Scan</span>
            </button>

            <button
              type="button"
              disabled={processingState.active}
              onClick={() => setCameraOpen(true)}
              title="Capture a printed resume or certificate with your camera"
              aria-label="Capture document with camera"
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--line-strong)] hover:bg-[var(--surface)] disabled:opacity-50"
            >
              <Camera className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Camera</span>
            </button>

            <button
              type="button"
              disabled={processingState.active}
              onClick={voice.isRecording ? voice.stopRecording : voice.startRecording}
              title={
                voice.supported
                  ? 'Speak your career details in English'
                  : 'Voice input requires Chrome, Edge, or Safari'
              }
              aria-label={voice.isRecording ? 'Stop voice recording' : 'Start English voice input'}
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                voice.isRecording
                  ? 'border-red-400 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300'
                  : 'border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)] hover:border-[var(--line-strong)] hover:bg-[var(--surface)]'
              }`}
            >
              <Mic className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>{voice.isRecording ? 'Stop' : 'Speak'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            {hasAnyInput && (
              <button
                type="button"
                onClick={handleClearAll}
                title="Clear all text and attachments"
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs text-[var(--muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            )}
            <span className="font-mono text-[11px] text-[var(--muted)] tabular-nums">
              {combinedSourceText.length > 0
                ? `${combinedSourceText.length.toLocaleString()} chars`
                : 'PDF · DOCX · TXT · Image · Voice'}
            </span>
          </div>
        </div>
      </div>

      {/* Processing Progress Bar + Cancel */}
      {processingState.active && (
        <div className="mt-4 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
              <span>{processingState.label}</span>
            </div>
            <button
              type="button"
              onClick={handleCancelProcessing}
              className="cursor-pointer rounded-lg border border-[var(--line)] px-2.5 py-1 text-xs font-medium text-[var(--muted)] transition-colors hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
            >
              Cancel
            </button>
          </div>
          <div className="mt-2.5">
            <AnimatedBar
              percent={Math.min(100, Math.max(5, processingState.percent))}
              heightClass="h-1.5"
              label={processingState.label || 'Processing'}
            />
          </div>
        </div>
      )}

      {/* Uploaded Attachments List */}
      <ComposerAttachmentList
        attachments={attachments}
        onRestoreBackup={(att) => void handleRestoreJsonBackup(att)}
        onRunVisionOcr={(att) => void handleRunVisionOcr(att)}
        onToggleExpand={(id) =>
          setAttachments((prev) =>
            prev.map((item) => (item.id === id ? { ...item, expanded: !item.expanded } : item))
          )
        }
        onRemove={(id) => setAttachments((prev) => prev.filter((item) => item.id !== id))}
        onUpdateText={(id, text) =>
          setAttachments((prev) =>
            prev.map((item) => (item.id === id ? { ...item, text } : item))
          )
        }
      />

      {/* Validation / Error Notice */}
      {buildError && (
        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{buildError}</span>
        </div>
      )}

      {/* Three Creation Modes */}
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {/* 1. Quick Build (Primary) */}
        <button
          type="button"
          disabled={processingState.active}
          onClick={() => handleStartBuild('quick')}
          className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-[var(--ink)] bg-[var(--ink)] p-4 text-left text-[var(--bg)] shadow-sm transition-transform hover:-translate-y-0.5 disabled:opacity-60"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
              <Sparkles className="h-4 w-4 text-[var(--accent)]" />
              Quick Build
            </span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </div>
          <p className="mt-1.5 text-xs leading-relaxed opacity-80">
            Auto-picks a clean free template, formats your details in professional English, and opens
            the live editor.
          </p>
        </button>

        {/* 2. Choose Template */}
        <button
          type="button"
          disabled={processingState.active}
          onClick={() => setShowTemplatePanel((v) => !v)}
          className={`group flex cursor-pointer flex-col justify-between rounded-2xl border p-4 text-left transition-colors disabled:opacity-60 ${
            showTemplatePanel
              ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50 text-[var(--ink)]'
              : 'border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--ink)]/40'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
              <LayoutGrid className="h-4 w-4 text-[var(--accent)]" />
              Choose Template
            </span>
            {showTemplatePanel ? (
              <ChevronUp className="h-4 w-4 text-[var(--muted)]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[var(--muted)]" />
            )}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
            {userPickedTemplate
              ? `Selected: ${selectedTemplateDef.name} (${isProTemplate(selectedTemplateId) ? 'Pro' : 'Free'})`
              : 'Pick from 50 designs, set target role, paste a job description, or choose page length.'}
          </p>
        </button>

        {/* 3. Build Manually */}
        <button
          type="button"
          disabled={processingState.active}
          onClick={() => void handleBuildManually()}
          className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-[var(--line-strong)] bg-[var(--surface)] p-4 text-left text-[var(--ink)] transition-colors hover:border-[var(--ink)]/40 disabled:opacity-60"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
              <PenLine className="h-4 w-4 text-[var(--accent)]" />
              Build Manually
            </span>
            <ArrowRight className="h-4 w-4 text-[var(--muted)] transition-transform group-hover:translate-x-0.5" />
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
            Open the structured resume editor immediately with zero AI usage and type directly.
          </p>
        </button>
      </div>

      {/* Expandable "Choose Template & Options" Panel */}
      {showTemplatePanel && (
        <CreateTemplateDrawer
          selectedTemplateId={selectedTemplateId}
          onSelectTemplate={(tid) => {
            setSelectedTemplateId(tid);
            setUserPickedTemplate(true);
          }}
          targetRole={targetRole}
          onChangeTargetRole={setTargetRole}
          pageLimit={pageLimit}
          onChangePageLimit={setPageLimit}
          jobDescription={jobDescription}
          onChangeJobDescription={setJobDescription}
          processingActive={processingState.active}
          onBuildManually={() => void handleBuildManually()}
          onBuildWithTemplate={() => handleStartBuild('template')}
        />
      )}

      {/* Honest Grounding Footer Note */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--muted)]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent)]" />
          <span>
            Grounded English generation · Never invents employers, dates, or numbers · Editable
            after creation
          </span>
        </div>
        {!user && (
          <div className="flex items-center gap-2">
            <span>{isGuest ? 'Guest mode active (saved locally)' : 'No sign-up required'}</span>
            <span>·</span>
            <Link
              to="/login"
              className="font-medium text-[var(--ink)] underline decoration-[var(--line-strong)] underline-offset-4 hover:text-[var(--accent-ink)]"
            >
              Sign in to sync across devices
            </Link>
          </div>
        )}
      </div>

      {/* Camera Capture & Crop Modal */}
      <CameraCropModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCaptureFile={(file) => {
          void handleFilesAdded([file]);
        }}
      />

      {/* Explicit AI Consent Dialog */}
      <Dialog
        open={consentOpen}
        onClose={() => setConsentOpen(false)}
        title="Use AI to structure your resume?"
        description="ResumeCraft AI processes only the career text you supply to format it into a clean English resume. Nothing is invented, and you can edit every word afterward."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <ul className="space-y-2 rounded-2xl border border-[var(--line)] bg-[var(--surface-subtle)] p-3.5 text-xs text-[var(--muted)]">
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              <span>Uses only facts, dates, employers, and skills you provided.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              <span>Preserves your exact names, organizations, and Unicode characters.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              <span>Or choose local offline parsing with zero external AI calls.</span>
            </li>
          </ul>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={handleBuildOfflineInstead}>
              Build Offline (No AI)
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleConfirmConsentAndBuild()}
            >
              Agree &amp; Build with AI
            </Button>
          </div>
        </div>
      </Dialog>
    </section>
  );
};
