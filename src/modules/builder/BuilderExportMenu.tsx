import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Copy, Crown, Download, FileCode2, FileText, Globe, Loader2, Lock, Printer } from 'lucide-react';
import { MOTION_EASE } from '../../components/motion/MotionPrimitives';
import { Button } from '../../components/ui/Primitives';
import { useLocalizedPricing } from '../../hooks/useLocalizedPricing';

export type ExportFormatType = 'pdf' | 'docx' | 'txt' | 'html' | 'json';

interface BuilderExportMenuProps {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  exporting: ExportFormatType | null;
  isPro: boolean;
  usingProTemplate?: boolean;
  onSwitchToFreeTemplate?: () => void;
  onUpgrade: () => void;
  onExportPdf: () => void;
  onExportDocx: () => void;
  onExportTxt: () => void;
  onExportHtml: () => void;
  onExportJson: () => void;
  onCopyPlainText?: () => void;
}

export const BuilderExportMenu: React.FC<BuilderExportMenuProps> = ({
  open,
  setOpen,
  exporting,
  isPro,
  usingProTemplate = false,
  onSwitchToFreeTemplate,
  onUpgrade,
  onExportPdf,
  onExportDocx,
  onExportTxt,
  onExportHtml,
  onExportJson,
  onCopyPlainText,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const { proPriceFormatted } = useLocalizedPricing(499);
  const isLayoutLocked = !isPro && usingProTemplate;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, setOpen]);

  return (
    <div className="relative" ref={menuRef}>
      <Button
        size="sm"
        variant="primary"
        disabled={Boolean(exporting)}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        <span>Export</span>
      </Button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -4 }}
            transition={{ duration: 0.15, ease: MOTION_EASE }}
            className="glass-surface absolute right-0 z-30 mt-2 max-h-[calc(100vh-5rem)] w-72 max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-2xl border border-[var(--line)] p-1.5 shadow-xl"
          >
            {isLayoutLocked && (
              <div className="mb-1.5 rounded-xl border border-[#0F766E]/35 bg-[#0F766E]/10 px-3 py-2.5 text-[11px]">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                  <Crown className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>Pro Template Selected</span>
                </div>
                <p className="mt-1 text-[var(--muted)]">
                  Upgrade to Pro ({proPriceFormatted}/mo) to export this Pro layout, or switch to Minimal (Free) to download immediately.
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onUpgrade();
                    }}
                    className="cursor-pointer rounded-lg bg-[#0F766E] px-2.5 py-1 font-medium text-white hover:opacity-90"
                  >
                    Upgrade to Pro
                  </button>
                  {onSwitchToFreeTemplate && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onSwitchToFreeTemplate();
                      }}
                      className="cursor-pointer rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                    >
                      Use Minimal (Free)
                    </button>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={isLayoutLocked ? () => { setOpen(false); onUpgrade(); } : onExportPdf}
              className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-[var(--surface-subtle)] ${
                isLayoutLocked ? 'opacity-65' : 'text-[var(--ink)]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FileText className="h-4 w-4 text-[var(--accent)]" />
                <span>
                  <div className="font-medium">Download PDF (.pdf)</div>
                  <div className="text-[11px] text-[var(--muted)]">Layout-matched, selectable text</div>
                </span>
              </span>
              {isLayoutLocked && <Lock className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />}
            </button>

            <button
              type="button"
              onClick={isLayoutLocked ? () => { setOpen(false); onUpgrade(); } : onExportDocx}
              className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-[var(--surface-subtle)] ${
                isLayoutLocked ? 'opacity-65' : 'text-[var(--ink)]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FileText className="h-4 w-4 text-[#2563EB]" />
                <span>
                  <div className="font-medium">Download Word (.docx)</div>
                  <div className="text-[11px] text-[var(--muted)]">
                    {isPro ? 'Editable unlocked · tabs, tables & photo' : 'Read-only + mark on Free (Pro unlocks editing)'}
                  </div>
                </span>
              </span>
              {isLayoutLocked && <Lock className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />}
            </button>

            <button
              type="button"
              onClick={isLayoutLocked ? () => { setOpen(false); onUpgrade(); } : onExportTxt}
              className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-[var(--surface-subtle)] ${
                isLayoutLocked ? 'opacity-65' : 'text-[var(--ink)]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FileCode2 className="h-4 w-4 text-[var(--muted)]" />
                <span>
                  <div className="font-medium">Download Plain Text (.txt)</div>
                  <div className="text-[11px] text-[var(--muted)]">ATS-pure clean text file</div>
                </span>
              </span>
              {isLayoutLocked && <Lock className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />}
            </button>

            <button
              type="button"
              onClick={isLayoutLocked ? () => { setOpen(false); onUpgrade(); } : onExportHtml}
              className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-[var(--surface-subtle)] ${
                isLayoutLocked ? 'opacity-65' : 'text-[var(--ink)]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Globe className="h-4 w-4 text-[var(--accent)]" />
                <span>
                  <div className="font-medium">Download Web HTML (.html)</div>
                  <div className="text-[11px] text-[var(--muted)]">Self-contained printable page</div>
                </span>
              </span>
              {isLayoutLocked && <Lock className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />}
            </button>

            <button
              type="button"
              onClick={onExportJson}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)]"
            >
              <Download className="h-4 w-4 text-[var(--muted)]" />
              <div>
                <div className="font-medium">Download JSON Backup (.json)</div>
                <div className="text-[11px] text-[var(--muted)]">Portable structured backup</div>
              </div>
            </button>
            {onCopyPlainText && (
              <button
                type="button"
                onClick={isLayoutLocked ? () => { setOpen(false); onUpgrade(); } : onCopyPlainText}
                className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-[var(--surface-subtle)] ${
                  isLayoutLocked ? 'opacity-65' : 'text-[var(--ink)]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Copy className="h-4 w-4 text-[var(--accent)]" />
                  <span>
                    <div className="font-medium">Copy Plain Text (ATS)</div>
                    <div className="text-[11px] text-[var(--muted)]">Paste straight into ATS forms</div>
                  </span>
                </span>
                {isLayoutLocked && <Lock className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />}
              </button>
            )}
            <div className="my-1 border-t border-[var(--line)]" />
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                if (isLayoutLocked) onUpgrade();
                else window.print();
              }}
              className="flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)]"
            >
              <span className="flex items-center gap-2.5">
                <Printer className="h-4 w-4 text-[var(--muted)]" />
                <span>
                  <div className="font-medium">Print / Save PDF</div>
                  <div className="text-[11px] text-[var(--muted)]">Browser print layout</div>
                </span>
              </span>
              {isLayoutLocked && <Lock className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />}
            </button>

            <div className="my-1 border-t border-[var(--line)]" />
            {isPro ? (
              <div className="flex items-center gap-2 rounded-xl bg-[var(--accent-soft)]/50 px-3 py-2 text-[11px] font-medium text-[var(--accent-ink)]">
                <Crown className="h-3.5 w-3.5 shrink-0" />
                <span>Pro Active · Watermark-free editable exports</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onUpgrade();
                }}
                className="flex w-full cursor-pointer items-start gap-2 rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-left text-[11px] transition-colors hover:bg-[var(--accent-soft)]/60"
              >
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                <div>
                  <div className="font-semibold text-[var(--ink)]">Includes bottom-right ResumeCraft AI mark</div>
                  <div className="text-[var(--accent-ink)]">Upgrade to Pro ({proPriceFormatted}/mo) for clean &amp; unlocked exports →</div>
                </div>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

