import React, { useEffect, useState } from 'react';
import { BrandLogo } from './BrandLogo';

const SPLASH_SESSION_KEY = 'resumecraft_splash_shown_v1';

/**
 * Initial splash/loading overlay that plays the 1.3s animated ResumeCraft AI
 * logo entrance once per browser session, holds the crisp final frame briefly,
 * and fades out smoothly without blocking underlying route hydration.
 */
export const SplashScreen: React.FC = () => {
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    try {
      return !window.sessionStorage.getItem(SPLASH_SESSION_KEY);
    } catch {
      return false;
    }
  });
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors in private contexts
    }

    // Hold the finished frame briefly after the 1.3s animation, then fade out cleanly
    const fadeTimer = window.setTimeout(() => setFading(true), 1360);
    const removeTimer = window.setTimeout(() => setVisible(false), 1640);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(removeTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      role="presentation"
      onClick={() => {
        setFading(true);
        window.setTimeout(() => setVisible(false), 240);
      }}
      className={`rc-splash-overlay fixed inset-0 z-[100] flex items-center justify-center bg-[var(--bg)] px-6 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center">
        <BrandLogo isStatic={false} variant="horizontal" className="h-11 w-auto sm:h-12" />
      </div>
    </div>
  );
};
