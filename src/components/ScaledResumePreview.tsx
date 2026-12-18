import React, { useLayoutEffect, useRef, useState } from 'react';
import { ResumePreview } from '../modules/templates/ResumePreview';
import { Resume, SectionKey } from '../types/resume';

function getResumeBaseDimensions(resume: Resume): { widthPx: number; pageHeightPx: number } {
  return resume.design.paperSize === 'LETTER'
    ? { widthPx: 816, pageHeightPx: 1056 }
    : { widthPx: 794, pageHeightPx: 1123 };
}

interface ScaledResumeThumbnailProps {
  resume: Resume;
  paddingPx?: number;
  className?: string;
  hoverZoom?: boolean;
  bottomFade?: boolean;
}

/**
 * ResizeObserver-driven thumbnail wrapper:
 * Fits the true A4/Letter ResumePreview sheet 100% edge-to-edge inside its
 * container (with uniform `paddingPx` on top, left, and right — zero empty right gap).
 */
export const ScaledResumeThumbnail: React.FC<ScaledResumeThumbnailProps> = React.memo(({
  resume,
  paddingPx = 12,
  className = 'h-64 bg-[var(--surface-subtle)]',
  hoverZoom = true,
  bottomFade = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { widthPx: resumeBaseWidth } = getResumeBaseDimensions(resume);
  const [innerWidth, setInnerWidth] = useState<number>(300);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const measured = Math.max(80, el.clientWidth - paddingPx * 2);
      setInnerWidth((prev) => (Math.abs(prev - measured) < 0.5 ? prev : measured));
    };

    update();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }

    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [paddingPx]);

  const scale = innerWidth / resumeBaseWidth;

  return (
    <div
      ref={containerRef}
      style={{
        paddingTop: paddingPx,
        paddingLeft: paddingPx,
        paddingRight: paddingPx,
        paddingBottom: 0,
      }}
      className={`preview-contain relative w-full overflow-hidden select-none ${className}`}
    >
      <div
        style={{ width: innerWidth }}
        className={`mx-auto h-full overflow-hidden ${
          hoverZoom
            ? 'origin-top transition-transform duration-300 ease-out group-hover:scale-[1.018]'
            : ''
        }`}
      >
        <div
          style={{
            width: resumeBaseWidth,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
          className="pointer-events-none shadow-sm"
        >
          <ResumePreview resume={resume} showWatermark={false} />
        </div>
      </div>

      {bottomFade && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[var(--surface-subtle)] via-[var(--surface-subtle)]/55 to-transparent"
        />
      )}
    </div>
  );
});
ScaledResumeThumbnail.displayName = 'ScaledResumeThumbnail';

interface ResponsiveResumeSheetProps {
  resume: Resume;
  showWatermark?: boolean;
  showPageBreakGuide?: boolean;
  zoomMode?: 'fit' | 'actual' | 'zoom';
  onSectionSelect?: (key: SectionKey) => void;
  onPageEstimateChange?: (info: { pages: number; overflowsPageOne: boolean; heightPx: number }) => void;
  className?: string;
}

/**
 * Full-page responsive resume sheet wrapper:
 * Renders at 1:1 on desktop when width >= 794px, and dynamically scales down cleanly
 * with ResizeObserver on narrower screens so there is zero horizontal overflow or clipping.
 */
export const ResponsiveResumeSheet: React.FC<ResponsiveResumeSheetProps> = React.memo(({
  resume,
  showWatermark,
  showPageBreakGuide = false,
  zoomMode = 'fit',
  onSectionSelect,
  onPageEstimateChange,
  className = '',
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const { widthPx: resumeBaseWidth, pageHeightPx } = getResumeBaseDimensions(resume);

  const [scale, setScale] = useState<number>(1);
  const [sheetHeight, setSheetHeight] = useState<number>(pageHeightPx);

  useLayoutEffect(() => {
    const outer = outerRef.current;
    const sheet = sheetRef.current;
    if (!outer) return;

    const measure = () => {
      const avail = Math.max(220, outer.clientWidth);
      const nextScale =
        zoomMode === 'actual'
          ? 1
          : zoomMode === 'zoom'
            ? 1.15
            : Math.min(1, avail / resumeBaseWidth);
      setScale((prev) => (Math.abs(prev - nextScale) < 0.002 ? prev : nextScale));

      if (sheet) {
        const h = Math.max(pageHeightPx, sheet.scrollHeight || sheet.offsetHeight || pageHeightPx);
        setSheetHeight((prev) => (Math.abs(prev - h) < 2 ? prev : h));
        if (onPageEstimateChange) {
          const pages = Math.max(1, Math.ceil((h - 14) / pageHeightPx));
          onPageEstimateChange({
            pages,
            overflowsPageOne: h > pageHeightPx + 14,
            heightPx: h,
          });
        }
      }
    };

    measure();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(outer);
    if (sheet) observer.observe(sheet);
    return () => observer.disconnect();
  }, [resumeBaseWidth, pageHeightPx, onPageEstimateChange, resume, zoomMode]);

  const scaledWidth = Math.round(resumeBaseWidth * scale);
  const scaledHeight = Math.ceil(sheetHeight * scale);
  const pageCount = Math.max(1, Math.ceil((sheetHeight - 14) / pageHeightPx));

  return (
    <div ref={outerRef} className={`w-full overflow-x-auto ${className}`}>
      <div
        style={{ width: scaledWidth, height: scaledHeight }}
        className="mx-auto overflow-hidden rounded-lg border border-[var(--line)] shadow-md transition-shadow duration-200 hover:shadow-lg"
      >
        <div
          ref={sheetRef}
          style={{
            width: resumeBaseWidth,
            transform: Math.abs(scale - 1) > 0.001 ? `scale(${scale})` : undefined,
            transformOrigin: 'top left',
          }}
          className="relative"
        >
          <ResumePreview
            resume={resume}
            showWatermark={showWatermark}
            onSectionSelect={onSectionSelect}
          />
          {showPageBreakGuide &&
            Array.from({ length: pageCount - 1 }, (_, i) => {
              const topPx = (i + 1) * pageHeightPx;
              return (
                <div
                  key={topPx}
                  aria-hidden="true"
                  style={{ top: topPx }}
                  className="no-print pointer-events-none absolute inset-x-0 z-10 border-t-2 border-dashed border-amber-500/75"
                >
                  <span className="absolute -top-5 right-3 rounded bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-900 shadow-2xs">
                    Page {i + 1} / Page {i + 2} boundary
                  </span>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
});
ResponsiveResumeSheet.displayName = 'ResponsiveResumeSheet';
