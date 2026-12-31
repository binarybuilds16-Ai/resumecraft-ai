import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { FileDown, FileText, Mic, ScanText, ShieldCheck, SlidersHorizontal, Sparkles } from 'lucide-react';
import { MOTION_EASE } from './MotionPrimitives';

type StageKey = 'capture' | 'structure' | 'export';

interface StageSpec {
  key: StageKey;
  index: string;
  label: string;
  headline: string;
  detail: string;
  chips: { label: string; icon: React.ComponentType<{ className?: string }> }[];
}

const STAGES: StageSpec[] = [
  {
    key: 'capture',
    index: '01',
    label: 'Capture',
    headline: 'Drop any source into one clean draft',
    detail: 'Paste notes, upload PDF/DOCX/TXT files, run English OCR on scans, or dictate your history aloud.',
    chips: [
      { label: 'PDF / DOCX / TXT', icon: FileText },
      { label: 'OCR Scan', icon: ScanText },
      { label: 'Voice Input', icon: Mic },
    ],
  },
  {
    key: 'structure',
    index: '02',
    label: 'Structure',
    headline: 'Grounded formatting & ATS alignment',
    detail: 'Every metric stays tied to your original input while sections map across 50 recruiter-tested layouts.',
    chips: [
      { label: 'No Hallucinations', icon: ShieldCheck },
      { label: '50 Templates', icon: SlidersHorizontal },
      { label: 'ATS Health Check', icon: Sparkles },
    ],
  },
  {
    key: 'export',
    index: '03',
    label: 'Export',
    headline: 'Download clean, selectable documents',
    detail: 'Export print-ready PDF, editable Word DOCX, semantic HTML, or plain text with live layout parity.',
    chips: [
      { label: 'PDF (A4 / Letter)', icon: FileDown },
      { label: 'Editable DOCX', icon: FileText },
      { label: 'HTML / TXT / JSON', icon: Sparkles },
    ],
  },
];

/**
 * Lightweight 2D vector motion showcase illustrating the Capture -> Structure -> Export workflow.
 * Uses only GPU-composited transform/opacity animations and crisp inline SVG (zero external media).
 */
export const ResumeFlowShowcase: React.FC = () => {
  const reduced = useReducedMotion();
  const [activeKey, setActiveKey] = useState<StageKey>('capture');
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (reduced || paused) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setActiveKey((prev) => {
        const idx = STAGES.findIndex((s) => s.key === prev);
        return STAGES[(idx + 1) % STAGES.length].key;
      });
    }, 4200);
    return () => window.clearInterval(timer);
  }, [reduced, paused]);

  const activeStage = STAGES.find((s) => s.key === activeKey) ?? STAGES[0];
  const activeIdx = STAGES.findIndex((s) => s.key === activeKey);

  return (
    <div
      className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-xs sm:p-6"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-4">
        <div className="flex items-center gap-2 text-xs font-medium text-[var(--muted)]">
          <span
            className="rc-pulse-dot inline-block h-2 w-2 rounded-full bg-[var(--accent)]"
            aria-hidden="true"
          />
          <span className="font-mono uppercase tracking-[0.08em] text-[var(--accent)]">
            Live workflow preview
          </span>
        </div>

        <div className="flex max-sm:w-full max-sm:justify-between items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-1">
          {STAGES.map((stage) => {
            const selected = stage.key === activeKey;
            return (
              <button
                key={stage.key}
                type="button"
                onClick={() => setActiveKey(stage.key)}
                className={`relative cursor-pointer rounded-lg px-1 sm:px-3 py-2 text-xs font-medium transition-colors ${
                  selected ? 'text-[var(--ink)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {selected && (
                  <motion.span
                    layoutId="workflow-stage-pill"
                    transition={{ duration: reduced ? 0 : 0.22, ease: MOTION_EASE }}
                    className="absolute inset-0 rounded-lg bg-[var(--surface)] shadow-2xs"
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  <span className="hidden sm:inline font-mono text-sm text-[var(--accent)]">{stage.index}</span>
                  <span>{stage.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-5 grid items-center gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeStage.key}
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: MOTION_EASE }}
            >
              <p className="font-mono text-xs text-[var(--accent)]">
                Step {activeStage.index} of 03
              </p>
              <h3 className="mt-2 font-display text-2xl font-normal tracking-[-0.02em] text-[var(--ink)]">
                {activeStage.headline}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                {activeStage.detail}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {activeStage.chips.map(({ label, icon: Icon }) => (
                  <span
                    key={label}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-medium text-[var(--ink)]"
                  >
                    <Icon className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>{label}</span>
                  </span>
                ))}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Crisp 2D Vector Diagram */}
        <div className="min-w-0 lg:col-span-7">
          <div className="relative overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-subtle)] p-4 sm:p-5">
            <svg
              viewBox="0 0 520 176"
              className="h-auto w-full"
              role="img"
              aria-label="Three-stage resume creation flow: Capture, Structure, and Export"
            >
              {/* Connecting track */}
              <line
                x1="88"
                y1="88"
                x2="432"
                y2="88"
                stroke="var(--line-strong)"
                strokeWidth="2"
                strokeDasharray="4 4"
              />
              {/* Animated progress beam */}
              <motion.line
                x1="88"
                y1="88"
                x2="432"
                y2="88"
                stroke="var(--accent)"
                strokeWidth="2.5"
                strokeLinecap="round"
                initial={false}
                animate={{
                  pathLength: activeIdx === 0 ? 0.08 : activeIdx === 1 ? 0.5 : 1,
                }}
                transition={{ duration: reduced ? 0 : 0.45, ease: MOTION_EASE }}
              />

              {/* Node 1: Capture */}
              <motion.g
                initial={false}
                animate={{ opacity: activeIdx >= 0 ? 1 : 0.5, scale: activeIdx === 0 ? 1.03 : 1 }}
                transition={{ duration: reduced ? 0 : 0.25, ease: MOTION_EASE }}
                style={{ transformOrigin: '88px 88px' }}
              >
                <rect
                  x="22"
                  y="32"
                  width="132"
                  height="112"
                  rx="16"
                  fill="var(--surface)"
                  stroke={activeIdx === 0 ? 'var(--accent)' : 'var(--line-strong)'}
                  strokeWidth={activeIdx === 0 ? '2' : '1.25'}
                />
                <rect x="38" y="50" width="54" height="6" rx="3" fill="var(--accent)" opacity="0.85" />
                <rect x="38" y="66" width="98" height="5" rx="2.5" fill="var(--line-strong)" />
                <rect x="38" y="79" width="84" height="5" rx="2.5" fill="var(--line-strong)" />
                <rect x="38" y="92" width="92" height="5" rx="2.5" fill="var(--line)" />
                <rect x="38" y="112" width="46" height="16" rx="8" fill="var(--accent-soft)" />
                <text
                  x="61"
                  y="123"
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="600"
                  fill="var(--accent-ink)"
                >
                  INPUT
                </text>
              </motion.g>

              {/* Node 2: Structure */}
              <motion.g
                initial={false}
                animate={{ opacity: activeIdx >= 1 ? 1 : 0.65, scale: activeIdx === 1 ? 1.03 : 1 }}
                transition={{ duration: reduced ? 0 : 0.25, ease: MOTION_EASE }}
                style={{ transformOrigin: '260px 88px' }}
              >
                <rect
                  x="194"
                  y="32"
                  width="132"
                  height="112"
                  rx="16"
                  fill="var(--surface)"
                  stroke={activeIdx === 1 ? 'var(--accent)' : 'var(--line-strong)'}
                  strokeWidth={activeIdx === 1 ? '2' : '1.25'}
                />
                <circle cx="220" cy="60" r="10" fill="var(--accent-soft)" />
                <path
                  d="M215 60l3.5 3.5 6.5-7"
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <rect x="238" y="54" width="68" height="5" rx="2.5" fill="var(--ink)" opacity="0.7" />
                <rect x="238" y="64" width="46" height="4" rx="2" fill="var(--line-strong)" />
                <rect x="210" y="84" width="100" height="5" rx="2.5" fill="var(--line-strong)" />
                <rect x="210" y="96" width="88" height="5" rx="2.5" fill="var(--line)" />
                <rect x="210" y="112" width="64" height="16" rx="8" fill="var(--accent-soft)" />
                <text
                  x="242"
                  y="123"
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="600"
                  fill="var(--accent-ink)"
                >
                  ATS READY
                </text>
              </motion.g>

              {/* Node 3: Export */}
              <motion.g
                initial={false}
                animate={{ opacity: activeIdx >= 2 ? 1 : 0.65, scale: activeIdx === 2 ? 1.03 : 1 }}
                transition={{ duration: reduced ? 0 : 0.25, ease: MOTION_EASE }}
                style={{ transformOrigin: '432px 88px' }}
              >
                <rect
                  x="366"
                  y="32"
                  width="132"
                  height="112"
                  rx="16"
                  fill="var(--surface)"
                  stroke={activeIdx === 2 ? 'var(--accent)' : 'var(--line-strong)'}
                  strokeWidth={activeIdx === 2 ? '2' : '1.25'}
                />
                <rect x="382" y="48" width="100" height="54" rx="8" fill="var(--surface-subtle)" stroke="var(--line)" />
                <rect x="392" y="58" width="42" height="5" rx="2.5" fill="var(--ink)" opacity="0.75" />
                <rect x="392" y="68" width="80" height="4" rx="2" fill="var(--line-strong)" />
                <rect x="392" y="77" width="68" height="4" rx="2" fill="var(--line)" />
                <rect x="392" y="86" width="74" height="4" rx="2" fill="var(--line)" />
                <rect x="382" y="112" width="32" height="16" rx="6" fill="var(--accent)" />
                <text x="398" y="123" textAnchor="middle" fontSize="8" fontWeight="600" fill="#ffffff">
                  PDF
                </text>
                <rect x="420" y="112" width="36" height="16" rx="6" fill="var(--accent-soft)" />
                <text x="438" y="123" textAnchor="middle" fontSize="8" fontWeight="600" fill="var(--accent-ink)">
                  DOCX
                </text>
              </motion.g>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ResumeFlowShowcase;
