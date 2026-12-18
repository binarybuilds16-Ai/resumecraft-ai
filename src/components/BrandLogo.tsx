import React, { useId } from 'react';

export interface BrandLogoProps {
  /**
   * When true (default for navbar/footer), adds `.is-static` so the logo is
   * completely still and pixel-identical to the final frame of the animated entrance.
   * Set to false ONLY on the initial splash/loading screen.
   */
  isStatic?: boolean;
  /** Lockup layout: horizontal (navbar/footer/splash), stacked, or icon-only mark. */
  variant?: 'horizontal' | 'stacked' | 'icon';
  className?: string;
}

const WORDMARK_FONT = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";

/**
 * Exact inline SVG recreation of the ResumeCraft AI brand identity:
 * - Minimalist rounded-rectangle document with folded top-left corner and 6 horizontal resume lines
 * - Integrated checkmark transitioning into an upward-right arrow with crisp transparent knockout gap
 * - Four-point concave AI spark at the upper-right tip
 * - Plus Jakarta Sans wordmark ("ResumeCraft" 700 Bold + "AI" 600 SemiBold)
 * Automatically adapts to light mode (#14161A + #0F6B4F) and dark mode (#FFFFFF + #22A077).
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  isStatic = true,
  variant = 'horizontal',
  className = '',
}) => {
  const rawId = useId();
  const maskId = `rc-logo-mask-${rawId.replace(/:/g, '')}`;

  const renderMark = (transform?: string) => (
    <g transform={transform}>
      {/* Document outline + fold + 6 resume lines masked cleanly around the diagonal arrow */}
      <g mask={`url(#${maskId})`}>
        {/* Outer rounded-rectangle document with folded top-left corner */}
        <path
          className="rc-logo-doc-outline rc-logo-ink"
          pathLength={100}
          d="M 24 11 H 42 A 5 5 0 0 1 47 16 V 50 A 5 5 0 0 1 42 55 H 18 A 5 5 0 0 1 13 50 V 22 L 24 11 Z"
          fill="none"
          strokeWidth={3.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Inner top-left folded corner crease */}
        <path
          className="rc-logo-doc-fold rc-logo-ink"
          pathLength={100}
          d="M 24 11 V 18.5 A 3.5 3.5 0 0 1 20.5 22 H 13"
          fill="none"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Upper-left 3 horizontal resume lines */}
        <line
          className="rc-logo-line rc-logo-line-1 rc-logo-ink"
          pathLength={100}
          x1={19}
          y1={28}
          x2={34.5}
          y2={28}
          strokeWidth={2.7}
          strokeLinecap="butt"
        />
        <line
          className="rc-logo-line rc-logo-line-2 rc-logo-ink"
          pathLength={100}
          x1={19}
          y1={33.5}
          x2={29}
          y2={33.5}
          strokeWidth={2.7}
          strokeLinecap="butt"
        />
        <line
          className="rc-logo-line rc-logo-line-3 rc-logo-ink"
          pathLength={100}
          x1={19}
          y1={39}
          x2={23.8}
          y2={39}
          strokeWidth={2.7}
          strokeLinecap="butt"
        />

        {/* Lower-right 3 horizontal resume lines */}
        <line
          className="rc-logo-line rc-logo-line-4 rc-logo-ink"
          pathLength={100}
          x1={35}
          y1={40.5}
          x2={41.5}
          y2={40.5}
          strokeWidth={2.7}
          strokeLinecap="butt"
        />
        <line
          className="rc-logo-line rc-logo-line-5 rc-logo-ink"
          pathLength={100}
          x1={29.8}
          y1={45.5}
          x2={41.5}
          y2={45.5}
          strokeWidth={2.7}
          strokeLinecap="butt"
        />
        <line
          className="rc-logo-line rc-logo-line-6 rc-logo-ink"
          pathLength={100}
          x1={24.5}
          y1={50.5}
          x2={35}
          y2={50.5}
          strokeWidth={2.7}
          strokeLinecap="butt"
        />
      </g>

      {/* Checkmark transitioning seamlessly into an upward-right arrow */}
      <path
        className="rc-logo-arrow-shaft rc-logo-accent-stroke"
        pathLength={100}
        d="M 7.5 37.5 L 19 49 L 46.8 21.2"
        fill="none"
        strokeWidth={5.4}
        strokeLinecap="butt"
        strokeLinejoin="miter"
        strokeMiterlimit={4}
      />

      {/* Crisp triangular arrowhead pointing upper-right */}
      <polygon
        className="rc-logo-arrow-head rc-logo-accent-fill"
        points="52.8,15.2 39.2,18.2 49.8,28.8"
      />

      {/* Four-point concave AI spark at the upper-right tip */}
      <path
        className="rc-logo-spark rc-logo-accent-fill"
        d="M 57 4.7 Q 57.3 10.2 62.8 10.5 Q 57.3 10.8 57 16.3 Q 56.7 10.8 51.2 10.5 Q 56.7 10.2 57 4.7 Z"
      />
    </g>
  );

  const renderMaskDef = () => (
    <defs>
      <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
        <rect x="0" y="0" width="64" height="64" fill="white" />
        {/* Transparent negative-space knockout along the checkmark-arrow path */}
        <path
          d="M 7.5 37.5 L 19 49 L 46.8 21.2"
          fill="none"
          stroke="black"
          strokeWidth={11.4}
          strokeLinecap="square"
          strokeLinejoin="miter"
          strokeMiterlimit={4}
        />
        <polygon
          points="52.8,15.2 39.2,18.2 49.8,28.8"
          fill="black"
          stroke="black"
          strokeWidth={5.6}
          strokeLinejoin="round"
        />
      </mask>
    </defs>
  );

  const staticClass = isStatic ? 'is-static' : '';

  if (variant === 'icon') {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="ResumeCraft AI"
        className={`rc-logo ${staticClass} ${className}`.trim()}
      >
        {renderMaskDef()}
        {renderMark()}
      </svg>
    );
  }

  if (variant === 'stacked') {
    return (
      <svg
        viewBox="0 0 240 128"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="ResumeCraft AI"
        className={`rc-logo ${staticClass} ${className}`.trim()}
      >
        {renderMaskDef()}
        {renderMark('translate(82.2, 2) scale(1.18)')}
        <text
          x="120"
          y="108"
          textAnchor="middle"
          className="rc-logo-wordmark"
          style={{
            fontFamily: WORDMARK_FONT,
            fontSize: '27px',
            letterSpacing: '-0.025em',
          }}
        >
          <tspan fontWeight={700} className="rc-logo-word-primary">
            ResumeCraft
          </tspan>
          <tspan dx="6.5" fontWeight={600} className="rc-logo-word-ai">
            AI
          </tspan>
        </text>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 248 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="ResumeCraft AI"
      className={`rc-logo ${staticClass} ${className}`.trim()}
    >
      {renderMaskDef()}
      {renderMark('translate(0, 0) scale(0.75)')}
      <text
        x="54"
        y="32.5"
        className="rc-logo-wordmark"
        style={{
          fontFamily: WORDMARK_FONT,
          fontSize: '24px',
          letterSpacing: '-0.025em',
        }}
      >
        <tspan fontWeight={700} className="rc-logo-word-primary">
          ResumeCraft
        </tspan>
        <tspan dx="6" fontWeight={600} className="rc-logo-word-ai">
          AI
        </tspan>
      </text>
    </svg>
  );
};
