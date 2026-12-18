import React from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  FileJson,
  FileText,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { Button, Textarea } from '../../components/ui/Primitives';
import { ExtractedDocumentResult } from './documentExtractor';

export interface UploadedAttachment extends ExtractedDocumentResult {
  id: string;
  expanded?: boolean;
  visionScanning?: boolean;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface ComposerAttachmentListProps {
  attachments: UploadedAttachment[];
  onRestoreBackup: (att: UploadedAttachment) => void;
  onRunVisionOcr: (att: UploadedAttachment) => void;
  onToggleExpand: (id: string) => void;
  onRemove: (id: string) => void;
  onUpdateText: (id: string, text: string) => void;
}

export const ComposerAttachmentList: React.FC<ComposerAttachmentListProps> = ({
  attachments,
  onRestoreBackup,
  onRunVisionOcr,
  onToggleExpand,
  onRemove,
  onUpdateText,
}) => {
  if (attachments.length === 0) return null;

  return (
    <div className="mt-4 space-y-2.5">
      {attachments.map((att) => (
        <div
          key={att.id}
          className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              {att.previewUrl ? (
                <img
                  src={att.previewUrl}
                  alt={att.fileName}
                  className="h-9 w-9 shrink-0 rounded-lg border border-[var(--line)] object-cover"
                />
              ) : att.kind === 'json' ? (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-subtle)] text-[var(--accent)]">
                  <FileJson className="h-4 w-4" />
                </div>
              ) : att.kind === 'image' ? (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-subtle)] text-[var(--accent)]">
                  <ImageIcon className="h-4 w-4" />
                </div>
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-subtle)] text-[var(--accent)]">
                  <FileText className="h-4 w-4" />
                </div>
              )}

              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[var(--ink)]">
                  {att.fileName}
                </div>
                <div className="text-[11px] text-[var(--muted)]">
                  {formatFileSize(att.sizeBytes)}
                  {att.usedOcr ? ` · English OCR` : ''}
                  {typeof att.ocrConfidence === 'number'
                    ? ` · ${att.ocrConfidence}% confidence`
                    : ''}
                  {att.importedResumeJson ? ' · ResumeCraft Backup' : ''}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {att.importedResumeJson && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onRestoreBackup(att)}
                  className="h-7 px-2.5 text-xs"
                >
                  Restore Backup
                </Button>
              )}

              {att.imageBase64 && (
                <button
                  type="button"
                  disabled={att.visionScanning}
                  onClick={() => onRunVisionOcr(att)}
                  title="Use AI Vision OCR for messy scans or handwriting"
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] px-2 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--line-strong)] disabled:opacity-50"
                >
                  {att.visionScanning ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3 text-[var(--accent)]" />
                  )}
                  <span>AI Vision Scan</span>
                </button>
              )}

              {!att.importedResumeJson && (
                <button
                  type="button"
                  onClick={() => onToggleExpand(att.id)}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                >
                  <span>{att.expanded ? 'Hide text' : 'Review text'}</span>
                  {att.expanded ? (
                    <ChevronUp className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => onRemove(att.id)}
                aria-label={`Remove ${att.fileName}`}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {att.warning && (
            <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{att.warning}</span>
            </p>
          )}

          {att.expanded && !att.importedResumeJson && (
            <div className="mt-2.5">
              <Textarea
                value={att.text}
                onChange={(e) => onUpdateText(att.id, e.target.value)}
                rows={5}
                placeholder="Extracted text appears here. You can correct any typos before building..."
                className="font-mono text-xs"
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
