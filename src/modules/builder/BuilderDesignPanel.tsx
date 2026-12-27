import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Camera,
  Crown,
  EyeOff,
  Globe,
  Italic,
  Minus,
  Plus,
  RotateCcw,
  Type,
  Underline,
} from 'lucide-react';
import { TemplatePickerGrid } from '../../components/TemplatePickerGrid';
import { Button, Select } from '../../components/ui/Primitives';
import { useAuthStore } from '../../stores/useAuthStore';
import { useUiStore } from '../../stores/useUiStore';
import {
  BodyAlignOption,
  getDefaultDesignForTemplate,
  HeaderAlignOption,
  PhotoShapeOption,
  Resume,
  ResumeFont,
  SectionKey,
} from '../../types/resume';
import {
  adaptResumeForRegion,
  ALL_REGIONAL_PRESET_IDS,
  REGIONAL_PRESETS,
} from '../templates/internationalAdapter';
import {
  ACCENT_SWATCHES,
  ensureResumeFontsLoaded,
  isProTemplate,
  RESUME_FONT_OPTIONS,
  RESUME_FONT_STACK,
  TEMPLATE_DEFINITIONS,
} from '../templates/templateConfig';

interface FormattingPreset {
  id: string;
  label: string;
  font: ResumeFont;
  fontSize: number;
  spacing: Resume['design']['spacing'];
  headerAlign: HeaderAlignOption;
  bodyAlign: BodyAlignOption;
  boldHeadings: boolean;
  boldTitles: boolean;
  italicSubtitles: boolean;
  underlineHeadings: boolean;
}

const FORMATTING_PRESETS: FormattingPreset[] = [
  {
    id: 'modern-clean',
    label: 'Modern Clean',
    font: 'Plus Jakarta Sans',
    fontSize: 10,
    spacing: 'normal',
    headerAlign: 'left',
    bodyAlign: 'left',
    boldHeadings: true,
    boldTitles: true,
    italicSubtitles: false,
    underlineHeadings: false,
  },
  {
    id: 'tech-crisp',
    label: 'Technical Crisp',
    font: 'IBM Plex Sans',
    fontSize: 9.5,
    spacing: 'compact',
    headerAlign: 'left',
    bodyAlign: 'left',
    boldHeadings: true,
    boldTitles: true,
    italicSubtitles: false,
    underlineHeadings: false,
  },
  {
    id: 'classic-editorial',
    label: 'Editorial Serif',
    font: 'Lora',
    fontSize: 10.5,
    spacing: 'normal',
    headerAlign: 'center',
    bodyAlign: 'justify',
    boldHeadings: true,
    boldTitles: true,
    italicSubtitles: true,
    underlineHeadings: false,
  },
  {
    id: 'exec-baskerville',
    label: 'Executive Print',
    font: 'Libre Baskerville',
    fontSize: 10,
    spacing: 'relaxed',
    headerAlign: 'center',
    bodyAlign: 'left',
    boldHeadings: true,
    boldTitles: true,
    italicSubtitles: false,
    underlineHeadings: true,
  },
];

function isSectionEmpty(resume: Resume, key: SectionKey): boolean {
  if (key === 'personal') return false;
  const { content } = resume;
  if (key === 'summary') return !content.summary?.trim();
  if (key === 'skills') {
    return !content.skills.some((g) => g.group.trim() || g.items.some((i) => i.trim()));
  }
  const arr = content[key];
  return !Array.isArray(arr) || arr.length === 0;
}

interface BuilderDesignPanelProps {
  resume: Resume;
  onUpdate: (updater: (prev: Resume) => Resume) => void;
  onOpenPersonalPhoto: () => void;
}

export const BuilderDesignPanel: React.FC<BuilderDesignPanelProps> = ({
  resume,
  onUpdate,
  onOpenPersonalPhoto,
}) => {
  const { addToast } = useUiStore();
  const { plan, isGuest } = useAuthStore();
  const navigate = useNavigate();
  const isPro = !isGuest && plan === 'pro';

  useEffect(() => {
    ensureResumeFontsLoaded();
  }, []);

  const currentTpl = TEMPLATE_DEFINITIONS[resume.templateId];
  const isPreviewingProLayout = !isPro && isProTemplate(resume.templateId);

  const handleResetFormatting = () => {
    const defaults = getDefaultDesignForTemplate(resume.templateId);
    onUpdate((prev) => {
      prev.design = {
        ...defaults,
        accent: currentTpl?.defaultAccent || defaults.accent,
        font: currentTpl?.defaultFont || defaults.font,
        headerAlign: currentTpl?.headerAlign || defaults.headerAlign,
        showPhoto: currentTpl?.hasPhoto ?? defaults.showPhoto,
        photoShape: currentTpl?.defaultPhotoShape || defaults.photoShape,
      };
      return prev;
    });
    addToast({
      title: 'Formatting reset to template defaults',
      description: 'Your written content and photo were kept intact.',
      variant: 'success',
    });
  };

  const handleHideEmptySections = () => {
    let newlyHidden = 0;
    onUpdate((prev) => {
      const hidden = new Set(prev.hiddenSections);
      for (const sec of prev.sectionOrder) {
        if (sec !== 'personal' && isSectionEmpty(prev, sec) && !hidden.has(sec)) {
          hidden.add(sec);
          newlyHidden += 1;
        }
      }
      prev.hiddenSections = Array.from(hidden);
      return prev;
    });
    addToast({
      title: newlyHidden > 0 ? `Hid ${newlyHidden} empty section${newlyHidden === 1 ? '' : 's'}` : 'All empty sections already hidden',
      variant: 'default',
    });
  };

  return (
    <div className="space-y-6 p-5">
      {/* 50-Template Library Picker */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-medium text-[var(--ink)]">
            Templates (50 designs · 13 with photo)
          </h2>
        </div>
        <p className="mt-0.5 text-xs text-[var(--muted)]">
          Switch templates anytime without losing content. Preview and exports stay aligned automatically.
        </p>
        <div className="mt-3">
          <TemplatePickerGrid
            compact
            maxHeightClass="max-h-[340px]"
            selectedId={resume.templateId}
            onSelect={(tid) => {
              const def = TEMPLATE_DEFINITIONS[tid];
              onUpdate((prev) => {
                prev.templateId = tid;
                prev.design.accent = def.defaultAccent;
                prev.design.font = def.defaultFont;
                prev.design.headerAlign = def.headerAlign;
                prev.design.showPhoto = def.hasPhoto;
                prev.design.photoShape = def.defaultPhotoShape;
                return prev;
              });
            }}
          />
        </div>
        {isPreviewingProLayout && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0F766E]/35 bg-[#0F766E]/8 px-3.5 py-2.5 text-xs">
            <div className="flex items-start gap-2">
              <Crown className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
              <div>
                <div className="font-semibold text-[var(--ink)]">
                  Previewing Pro Layout ({currentTpl?.name})
                </div>
                <p className="text-[11px] text-[var(--muted)]">
                  Pro unlocks exporting all 14 exclusive executive &amp; portrait designs, or switch to any Free template anytime.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  const def = TEMPLATE_DEFINITIONS.minimal;
                  onUpdate((prev) => {
                    prev.templateId = 'minimal';
                    prev.design.accent = def.defaultAccent;
                    prev.design.font = def.defaultFont;
                    prev.design.headerAlign = def.headerAlign;
                    prev.design.showPhoto = def.hasPhoto;
                    return prev;
                  });
                }}
              >
                Use Minimal (Free)
              </Button>
              <Button size="sm" variant="accent" onClick={() => navigate('/app/upgrade')}>
                Upgrade to Pro
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Resume Formatting Controls */}
      <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold tracking-[0.06em] text-[var(--muted)] uppercase">
            Resume Formatting &amp; Alignment
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleHideEmptySections}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted)] transition-colors hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
            >
              <EyeOff className="h-3 w-3" />
              Hide empty
            </button>
            <button
              type="button"
              onClick={handleResetFormatting}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted)] transition-colors hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset style
            </button>
          </div>
        </div>

        {/* One-Click Font & Layout Style Presets */}
        <div>
          <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
            <Type className="h-3.5 w-3.5 text-[var(--accent)]" />
            Quick formatting pairings
          </span>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {FORMATTING_PRESETS.map((preset) => {
              const active =
                resume.design.font === preset.font &&
                resume.design.spacing === preset.spacing &&
                resume.design.fontSize === preset.fontSize &&
                (resume.design.headerAlign || currentTpl?.headerAlign || 'left') === preset.headerAlign &&
                (resume.design.bodyAlign || 'left') === preset.bodyAlign &&
                (resume.design.boldHeadings !== false) === preset.boldHeadings &&
                (resume.design.boldTitles !== false) === preset.boldTitles &&
                Boolean(resume.design.italicSubtitles) === preset.italicSubtitles &&
                Boolean(resume.design.underlineHeadings) === preset.underlineHeadings;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onUpdate((prev) => {
                      prev.design.font = preset.font;
                      prev.design.fontSize = preset.fontSize;
                      prev.design.spacing = preset.spacing;
                      prev.design.headerAlign = preset.headerAlign;
                      prev.design.bodyAlign = preset.bodyAlign;
                      prev.design.boldHeadings = preset.boldHeadings;
                      prev.design.boldTitles = preset.boldTitles;
                      prev.design.italicSubtitles = preset.italicSubtitles;
                      prev.design.underlineHeadings = preset.underlineHeadings;
                      return prev;
                    })
                  }
                  className={`cursor-pointer rounded-xl border px-2.5 py-1.5 text-left transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60 text-[var(--accent-ink)]'
                      : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] hover:border-[var(--line-strong)]'
                  }`}
                >
                  <div className="truncate text-[11px] font-semibold">{preset.label}</div>
                  <div className="truncate text-[10px] text-[var(--muted)]">
                    {preset.font} · {preset.fontSize}pt
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Font Family (14 ATS-Safe Fonts) + Font Size */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
              Resume font family (14 fonts)
            </label>
            <Select
              value={resume.design.font}
              onChange={(e) =>
                onUpdate((prev) => {
                  prev.design.font = e.target.value as ResumeFont;
                  return prev;
                })
              }
            >
              <optgroup label="Sans-Serif (Modern & Clean)">
                {RESUME_FONT_OPTIONS.filter((f) => f.group === 'Sans-Serif').map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Serif (Editorial & Classic)">
                {RESUME_FONT_OPTIONS.filter((f) => f.group === 'Serif').map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </optgroup>
            </Select>
            <div
              className="mt-1.5 truncate rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-xs text-[var(--ink)]"
              style={{ fontFamily: RESUME_FONT_STACK[resume.design.font] }}
            >
              Sample: Senior Associate · 2024–2026
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-[var(--muted)]">
              <span>Font size</span>
              <span className="font-mono text-[var(--ink)] tabular-nums">{resume.design.fontSize} pt</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Decrease font size"
                onClick={() =>
                  onUpdate((prev) => {
                    prev.design.fontSize = Math.max(8.5, Number((prev.design.fontSize - 0.5).toFixed(1)));
                    return prev;
                  })
                }
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input
                type="range"
                min={8.5}
                max={12.5}
                step={0.5}
                value={resume.design.fontSize}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.design.fontSize = Number(e.target.value);
                    return prev;
                  })
                }
                className="w-full accent-[var(--accent)]"
              />
              <button
                type="button"
                aria-label="Increase font size"
                onClick={() =>
                  onUpdate((prev) => {
                    prev.design.fontSize = Math.min(12.5, Number((prev.design.fontSize + 0.5).toFixed(1)));
                    return prev;
                  })
                }
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-1">
              {[
                { size: 9, label: '9pt Compact' },
                { size: 10, label: '10pt Std' },
                { size: 11, label: '11pt Large' },
              ].map((p) => (
                <button
                  key={p.size}
                  type="button"
                  onClick={() =>
                    onUpdate((prev) => {
                      prev.design.fontSize = p.size;
                      return prev;
                    })
                  }
                  className={`cursor-pointer whitespace-nowrap rounded-lg border px-1 py-1 text-[10px] font-medium transition-colors ${
                    resume.design.fontSize === p.size
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50 text-[var(--accent-ink)]'
                      : 'border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Text Emphasis: Bold, Italic & Underline Toggles */}
        <div>
          <span className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
            Text style &amp; emphasis
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdate((prev) => {
                  prev.design.boldHeadings = prev.design.boldHeadings === false ? true : false;
                  return prev;
                })
              }
              className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
                resume.design.boldHeadings !== false
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60 text-[var(--accent-ink)]'
                  : 'border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Bold className="h-3.5 w-3.5" />
              Bold headings
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdate((prev) => {
                  prev.design.boldTitles = prev.design.boldTitles === false ? true : false;
                  return prev;
                })
              }
              className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
                resume.design.boldTitles !== false
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60 text-[var(--accent-ink)]'
                  : 'border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Bold className="h-3.5 w-3.5" />
              Bold roles &amp; titles
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdate((prev) => {
                  prev.design.italicSubtitles = !prev.design.italicSubtitles;
                  return prev;
                })
              }
              className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
                resume.design.italicSubtitles
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60 text-[var(--accent-ink)]'
                  : 'border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Italic className="h-3.5 w-3.5" />
              Italic orgs &amp; schools
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdate((prev) => {
                  prev.design.underlineHeadings = !prev.design.underlineHeadings;
                  return prev;
                })
              }
              className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
                resume.design.underlineHeadings
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60 text-[var(--accent-ink)]'
                  : 'border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Underline className="h-3.5 w-3.5" />
              Underline headings
            </button>
          </div>
        </div>

        {/* Header & Body Text Alignment */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
              Header alignment
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { val: 'left', label: 'Left', Icon: AlignLeft },
                  { val: 'center', label: 'Center', Icon: AlignCenter },
                  { val: 'right', label: 'Right', Icon: AlignRight },
                ] as const
              ).map(({ val, label, Icon }) => {
                const current =
                  resume.design.headerAlign ||
                  (TEMPLATE_DEFINITIONS[resume.templateId]?.headerAlign ?? 'left');
                const active = current === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() =>
                      onUpdate((prev) => {
                        prev.design.headerAlign = val as HeaderAlignOption;
                        return prev;
                      })
                    }
                    className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border text-xs font-medium transition-colors ${
                      active
                        ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]'
                        : 'border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
              Body text alignment
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { val: 'left', label: 'Left', Icon: AlignLeft },
                  { val: 'justify', label: 'Justify', Icon: AlignJustify },
                ] as const
              ).map(({ val, label, Icon }) => {
                const active = (resume.design.bodyAlign || 'left') === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() =>
                      onUpdate((prev) => {
                        prev.design.bodyAlign = val as BodyAlignOption;
                        return prev;
                      })
                    }
                    className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-colors ${
                      active
                        ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]'
                        : 'border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Profile Photo Toggle & Frame Shape */}
        <div className="border-t border-[var(--line)] pt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--ink)]">
              <input
                type="checkbox"
                checked={
                  resume.design.showPhoto !== undefined
                    ? resume.design.showPhoto
                    : Boolean(TEMPLATE_DEFINITIONS[resume.templateId]?.hasPhoto)
                }
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.design.showPhoto = e.target.checked;
                    return prev;
                  })
                }
              />
              <Camera className="h-3.5 w-3.5 text-[var(--accent)]" />
              Show profile photo on resume
            </label>
            <button
              type="button"
              onClick={onOpenPersonalPhoto}
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Upload / change photo →
            </button>
          </div>

          {(resume.design.showPhoto !== undefined
            ? resume.design.showPhoto
            : Boolean(TEMPLATE_DEFINITIONS[resume.templateId]?.hasPhoto)) && (
            <div className="mt-2.5 flex items-center gap-2">
              <span className="text-[11px] text-[var(--muted)]">Frame:</span>
              {(['circle', 'rounded', 'square'] as PhotoShapeOption[]).map((shape) => {
                const current =
                  resume.design.photoShape ||
                  TEMPLATE_DEFINITIONS[resume.templateId]?.defaultPhotoShape ||
                  'circle';
                const active = current === shape;
                return (
                  <button
                    key={shape}
                    type="button"
                    onClick={() =>
                      onUpdate((prev) => {
                        prev.design.photoShape = shape;
                        return prev;
                      })
                    }
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60 text-[var(--accent-ink)]'
                        : 'border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {shape}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Spacing, Page Target, Paper Size & Accent Color */}
        <div className="grid gap-4 border-t border-[var(--line)] pt-3.5 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">Spacing &amp; margins</label>
            <Select
              value={resume.design.spacing}
              onChange={(e) =>
                onUpdate((prev) => {
                  prev.design.spacing = e.target.value as typeof prev.design.spacing;
                  return prev;
                })
              }
            >
              <option value="compact">Compact</option>
              <option value="normal">Normal</option>
              <option value="relaxed">Relaxed</option>
            </Select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">Page target</label>
            <Select
              value={String(resume.design.pageLimit)}
              onChange={(e) =>
                onUpdate((prev) => {
                  const val = e.target.value;
                  prev.design.pageLimit = val === 'auto' ? 'auto' : (Number(val) as 1 | 2);
                  return prev;
                })
              }
            >
              <option value="1">1 page</option>
              <option value="2">2 pages</option>
              <option value="auto">Auto</option>
            </Select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">Paper size</label>
            <Select
              value={resume.design.paperSize || 'A4'}
              onChange={(e) =>
                onUpdate((prev) => {
                  prev.design.paperSize = e.target.value as 'A4' | 'LETTER';
                  return prev;
                })
              }
            >
              <option value="A4">A4</option>
              <option value="LETTER">US Letter</option>
            </Select>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--muted)]">Accent color</span>
            <span className="font-mono text-[11px] text-[var(--muted)]">{resume.design.accent}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {ACCENT_SWATCHES.map((sw) => (
              <button
                key={sw.value}
                type="button"
                title={sw.label}
                aria-label={`Accent ${sw.label}`}
                onClick={() =>
                  onUpdate((prev) => {
                    prev.design.accent = sw.value;
                    return prev;
                  })
                }
                className={`h-7 w-7 cursor-pointer rounded-full border-2 transition-transform ${
                  resume.design.accent === sw.value ? 'scale-110 border-[var(--ink)]' : 'border-transparent'
                }`}
                style={{ backgroundColor: sw.value }}
              />
            ))}
            <label
              title="Custom hex color"
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-[var(--line-strong)] bg-[var(--bg)] px-2 text-[11px] text-[var(--muted)]"
            >
              <input
                type="color"
                value={resume.design.accent || '#0F6B4F'}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.design.accent = e.target.value;
                    return prev;
                  })
                }
                className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
              />
              Custom
            </label>
          </div>
        </div>
      </div>

      {/* International Resume Adapter */}
      <div className="border-t border-[var(--line)] pt-5">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.06em] text-[var(--muted)] uppercase">
          <Globe className="h-3.5 w-3.5 text-[var(--accent)]" />
          International Resume Adapter
        </div>
        <p className="mt-1 text-xs text-[var(--muted)]">
          One-click regional convention preset (paper size, page target, date format, and section order). Always reversible with Undo.
        </p>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {ALL_REGIONAL_PRESET_IDS.map((regionId) => {
            const preset = REGIONAL_PRESETS[regionId];
            return (
              <button
                key={regionId}
                type="button"
                onClick={() => {
                  onUpdate((prev) => adaptResumeForRegion(prev, regionId));
                  addToast({
                    title: `Adapted for ${preset.label}`,
                    description: `${preset.paperSize} · ${preset.dateExample} dates applied. Press Ctrl+Z to undo.`,
                    variant: 'success',
                  });
                }}
                className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 text-left transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/30"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-[var(--ink)]">{preset.label}</span>
                  <span className="font-mono text-[10px] text-[var(--accent-ink)]">
                    {preset.paperSize} · {preset.dateExample}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[var(--muted)]">{preset.guidance}</p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
