import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  type HTMLMotionProps,
} from 'motion/react';
import { ArrowUp } from 'lucide-react';

export const MOTION_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const MOTION_TIMING = {
  fast: 0.14,
  base: 0.18,
  reveal: 0.2,
  stagger: 0.025,
} as const;

export const VIEWPORT_CONFIG = {
  once: true,
  amount: 'some' as const,
  margin: '240px 0px 240px 0px',
};

/**
 * Programmatic smooth anchor scroll that preserves fast native wheel/touch scrolling
 * and automatically honors prefers-reduced-motion.
 */
export function scrollToAnchor(id: string): boolean {
  if (typeof window === 'undefined') return false;
  const target = document.getElementById(id.replace(/^#/, ''));
  if (!target) return false;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  return true;
}

export function scrollToTop(): void {
  if (typeof window === 'undefined') return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
}

/**
 * Automatically resets scroll position on route change or smoothly scrolls to a #hash anchor.
 */
export const ScrollManager: React.FC = () => {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const id = hash.slice(1);
      let cancelled = false;
      let rafId = 0;
      const start = performance.now();

      const attemptScroll = () => {
        if (cancelled) return;
        if (scrollToAnchor(id)) return;
        if (performance.now() - start < 600) {
          rafId = window.requestAnimationFrame(attemptScroll);
        }
      };

      rafId = window.requestAnimationFrame(attemptScroll);
      return () => {
        cancelled = true;
        if (rafId) window.cancelAnimationFrame(rafId);
      };
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, hash]);

  return null;
};

/**
 * Subtle, non-blocking route transition wrapper that never flashes a blank page.
 */
export const PageTransition: React.FC<{
  routeKey: string;
  children: React.ReactNode;
  className?: string;
}> = ({ routeKey, children, className = '' }) => {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0.98 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.08, ease: MOTION_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface RevealProps extends HTMLMotionProps<'div'> {
  delay?: number;
  y?: number;
  children: React.ReactNode;
}

/**
 * Zero-blankness GPU-composited scroll glide: content stays visible at all scroll speeds
 * and settles gently into place without hiding sections at opacity 0.
 */
export const Reveal: React.FC<RevealProps> = ({
  delay = 0,
  y = 6,
  className = '',
  children,
  ...rest
}) => {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0.96, y: Math.min(y, 8) }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_CONFIG}
      transition={{ duration: MOTION_TIMING.reveal, delay: Math.min(delay, 0.06), ease: MOTION_EASE }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
};

interface StaggerGroupProps extends HTMLMotionProps<'div'> {
  staggerDelay?: number;
  delayChildren?: number;
  immediate?: boolean;
  children: React.ReactNode;
}

/**
 * Coordinates crisp staggered settles for feature grids, cards, and checklists without hiding cards.
 */
export const StaggerGroup: React.FC<StaggerGroupProps> = ({
  staggerDelay = MOTION_TIMING.stagger,
  delayChildren = 0,
  immediate = false,
  className = '',
  children,
  ...rest
}) => {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial="hidden"
      {...(immediate ? { animate: 'visible' } : { whileInView: 'visible', viewport: VIEWPORT_CONFIG })}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: Math.min(staggerDelay, 0.035),
            delayChildren: Math.min(delayChildren, 0.02),
          },
        },
      }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
};

interface StaggerItemProps extends HTMLMotionProps<'div'> {
  y?: number;
  children: React.ReactNode;
}

export const StaggerItem: React.FC<StaggerItemProps> = ({
  y = 6,
  className = '',
  children,
  ...rest
}) => {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0.96, y: Math.min(y, 8) },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.18, ease: MOTION_EASE },
        },
      }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
};

/**
 * GPU-composited horizontal progress meter (animates scaleX from left, never width layout thrash).
 */
export const AnimatedBar: React.FC<{
  percent: number;
  colorClass?: string;
  heightClass?: string;
  label?: string;
}> = ({ percent, colorClass = 'bg-[var(--accent)]', heightClass = 'h-2', label }) => {
  const reduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, percent));

  return (
    <div
      className={`w-full overflow-hidden rounded-full bg-[var(--neutral-soft)] ${heightClass}`}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <motion.div
        className={`h-full w-full origin-left rounded-full ${colorClass}`}
        initial={reduced ? false : { scaleX: 0 }}
        animate={{ scaleX: clamped / 100 }}
        transition={{ duration: reduced ? 0 : 0.55, ease: MOTION_EASE }}
      />
    </div>
  );
};

/**
 * Smooth back-to-top button for the footer.
 */
export const BackToTopButton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <button
    type="button"
    onClick={scrollToTop}
    className={`inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)] px-3.5 py-1.5 text-xs font-medium text-[var(--muted)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--line-strong)] hover:text-[var(--ink)] active:translate-y-0 cursor-pointer ${className}`}
  >
    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
    <span>Back to top</span>
  </button>
);

/**
 * 2px GPU-composited scroll progress indicator pinned to the top viewport edge.
 * Hidden automatically when prefers-reduced-motion is enabled.
 */
export const ScrollProgressBar: React.FC = () => {
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });

  if (reduced) return null;

  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 hidden h-[2px] origin-left bg-[var(--accent)]/85 md:block"
      style={{ scaleX }}
    />
  );
};

/**
 * Lightweight CSS-perspective 3D tilt wrapper for hero showcases (zero WebGL overhead).
 * Automatically falls back to a flat static container on touch pointers and reduced motion.
 */
export const InteractiveTiltCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
}> = ({ children, className = '', maxTilt = 4.5 }) => {
  const reduced = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);
  const [canHover, setCanHover] = useState(false);

  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const smoothX = useSpring(rotateX, { stiffness: 220, damping: 24, mass: 0.6 });
  const smoothY = useSpring(rotateY, { stiffness: 220, damping: 24, mass: 0.6 });

  useEffect(() => {
    if (typeof window === 'undefined' || reduced) {
      setCanHover(false);
      return;
    }
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const update = () => setCanHover(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [reduced]);

  if (!canHover || reduced) {
    return <div className={className}>{children}</div>;
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    rotateY.set(px * maxTilt * 2);
    rotateX.set(-py * maxTilt * 2);
  };

  const handlePointerLeave = () => {
    rotateX.set(0);
    rotateY.set(0);
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={className}
      style={{ perspective: '1100px' }}
    >
      <motion.div
        style={{
          rotateX: smoothX,
          rotateY: smoothY,
          transformStyle: 'preserve-3d',
          willChange: 'transform',
        }}
      >
        {children}
      </motion.div>
    </div>
  );
};

/**
 * Pauses decorative CSS animations while the browser tab is hidden to conserve battery and CPU.
 */
export const TabVisibilityGuard: React.FC = () => {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => {
      document.documentElement.classList.toggle('rc-tab-hidden', document.hidden);
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      document.documentElement.classList.remove('rc-tab-hidden');
    };
  }, []);

  return null;
};

