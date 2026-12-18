import React from 'react';
import { Sparkles } from 'lucide-react';
import { TemplatePickerGrid } from '../../components/TemplatePickerGrid';
import { Button, Input, Textarea } from '../../components/ui/Primitives';
import { isProTemplate, TEMPLATE_DEFINITIONS } from '../templates/templateConfig';
import { PageLimitOption, TemplateId } from '../../types/resume';

interface CreateTemplateDrawerProps {
  selectedTemplateId: TemplateId;
  onSelectTemplate: (tid: TemplateId) => void;
  targetRole: string;
  onChangeTargetRole: (val: string) => void;
  pageLimit: PageLimitOption;
  onChangePageLimit: (val: PageLimitOption) => void;
  jobDescription: string;
  onChangeJobDescription: (val: string) => void;
  processingActive: boolean;
  onBuildManually: () => void;
  onBuildWithTemplate: () => void;
}

export const CreateTemplateDrawer: React.FC<CreateTemplateDrawerProps> = ({
  selectedTemplateId,
  onSelectTemplate,
  targetRole,
  onChangeTargetRole,
  pageLimit,
  onChangePageLimit,
  jobDescription,
  onChangeJobDescription,
  processingActive,
  onBuildManually,
  onBuildWithTemplate,
}) => {
  const selectedTemplateDef = TEMPLATE_DEFINITIONS[selectedTemplateId];

  return (
    <div className="mt-5 rounded-[24px] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--ink)]">
            Choose a template &amp; optional tailoring
          </h2>
          <p className="text-xs text-[var(--muted)]">
            Your input above is already preserved — select a layout and generate in one click.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--ink)]">
            {selectedTemplateDef.name}
          </span>
          <span className="text-[11px] text-[var(--muted)]">
            · {isProTemplate(selectedTemplateId) ? 'Pro' : 'Free'}
          </span>
        </div>
      </div>

      {/* 50-Template Picker Grid */}
      <div className="mt-4">
        <TemplatePickerGrid
          selectedId={selectedTemplateId}
          onSelect={onSelectTemplate}
          maxHeightClass="max-h-[340px]"
        />
      </div>

      {/* Optional Target Role, Page Limit & Job Description */}
      <div className="mt-5 grid gap-4 border-t border-[var(--line)] pt-5 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--ink)]">
            Target job role (optional)
          </label>
          <Input
            value={targetRole}
            onChange={(e) => onChangeTargetRole(e.target.value)}
            placeholder="e.g., Clinical Research Associate, Software Engineer"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--ink)]">
            Resume length
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { val: 1, label: '1 Page' },
                { val: 2, label: '2 Pages' },
                { val: 'auto', label: 'Auto' },
              ] as const
            ).map((opt) => (
              <button
                key={String(opt.val)}
                type="button"
                onClick={() => onChangePageLimit(opt.val)}
                className={`h-10 cursor-pointer rounded-xl border text-xs font-medium transition-colors ${
                  pageLimit === opt.val
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                    : 'border-[var(--line-strong)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-medium text-[var(--ink)]">
            Target job description (optional — helps prioritize your existing skills)
          </label>
          <Textarea
            value={jobDescription}
            onChange={(e) => onChangeJobDescription(e.target.value)}
            rows={3}
            placeholder="Paste the job posting to highlight your matching skills and keywords (never invents skills you don't have)..."
          />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
        <p className="text-xs text-[var(--muted)]">
          Selected template:{' '}
          <strong className="font-semibold text-[var(--ink)]">
            {selectedTemplateDef.name}
          </strong>{' '}
          ({selectedTemplateDef.category})
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onBuildManually}
          >
            Start Blank with {selectedTemplateDef.name}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={processingActive}
            onClick={onBuildWithTemplate}
          >
            <Sparkles className="h-4 w-4" />
            Build with {selectedTemplateDef.name}
          </Button>
        </div>
      </div>
    </div>
  );
};
