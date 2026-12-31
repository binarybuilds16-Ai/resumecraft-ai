import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import {
  BackToTopButton,
  MOTION_EASE,
  PageTransition,
  Reveal,
  ScrollProgressBar,
  scrollToAnchor,
  TabVisibilityGuard,
} from '../components/motion/MotionPrimitives';
import { Button, SkeletonBlock } from '../components/ui/Primitives';
import { useAuthStore } from '../stores/useAuthStore';
import { useUiStore } from '../stores/useUiStore';

const prefetchedRoutes = new Set<string>();
function prefetchPublicRoute(path: string) {
  if (prefetchedRoutes.has(path)) return;
  prefetchedRoutes.add(path);
  if (path === '/templates' || path === '/pricing' || path === '/contact') {
    void import('../pages/PublicPages');
  } else if (path === '/login' || path === '/signup') {
    void import('../pages/AuthPages');
  } else if (path === '/create') {
    void import('../pages/CreateResumePage');
  } else if (path === '/app') {
    void import('../layouts/AppLayout');
  }
}

const PublicOutletFallback: React.FC = () => (
  <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
    <div className="space-y-4">
      <SkeletonBlock className="h-8 w-52" />
      <SkeletonBlock className="h-4 w-80 max-w-full" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <SkeletonBlock className="h-40 w-full rounded-[20px]" />
        <SkeletonBlock className="h-40 w-full rounded-[20px]" />
        <SkeletonBlock className="h-40 w-full rounded-[20px]" />
      </div>
    </div>
  </div>
);

export const PublicLayout: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuToggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!mobileMenuOpen) return;
    function closeMenu(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setMobileMenuOpen(false);
      menuToggle.current?.focus();
    }
    window.addEventListener('keydown', closeMenu);
    return () => window.removeEventListener('keydown', closeMenu);
  }, [mobileMenuOpen]);

  const [scrolled, setScrolled] = useState(false);
  const scrolledRef = useRef(false);
  const { user, isGuest, emailUnverified } = useAuthStore();
  const { theme, setTheme } = useUiStore();
  const navigate = useNavigate();
  const location = useLocation();
  const reduced = useReducedMotion();
  const isLoggedIn = Boolean((user && !emailUnverified) || isGuest);

  const isDarkActive =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const toggleTheme = () => {
    setTheme(isDarkActive ? 'light' : 'dark');
  };

  // Passive scroll listener that updates state only when crossing the 12px threshold
  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 12;
      if (next !== scrolledRef.current) {
        scrolledRef.current = next;
        setScrolled(next);
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname, location.hash]);

  const handleHowItWorksClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    setMobileMenuOpen(false);
    if (location.pathname === '/') {
      e.preventDefault();
      scrollToAnchor('how-it-works');
      window.history.replaceState(null, '', '/#how-it-works');
    }
  };

  const navLinks = [
    {
      key: 'how-it-works',
      label: 'How it works',
      to: '/#how-it-works',
      isAnchor: true,
      active: location.pathname === '/' && location.hash === '#how-it-works',
    },
    {
      key: 'templates',
      label: 'Templates',
      to: '/templates',
      isAnchor: false,
      active: location.pathname === '/templates',
    },
    {
      key: 'pricing',
      label: 'Pricing',
      to: '/pricing',
      isAnchor: false,
      active: location.pathname === '/pricing',
    },
    {
      key: 'auth',
      label: isLoggedIn ? 'Dashboard' : 'Sign in',
      to: isLoggedIn ? '/app' : '/login',
      isAnchor: false,
      active: location.pathname === '/login' || location.pathname === '/signup',
    },
  ];

  return (
    <div className="rc-public flex min-h-screen flex-col bg-[var(--bg)] text-[var(--ink)]">
      <TabVisibilityGuard />
      <ScrollProgressBar />
      <a href="#main-content" className="rc-skip">Skip to content</a>
      <header
        className={`glass-nav sticky top-0 z-40 border-b ${
          scrolled ? 'is-scrolled border-[var(--line)]' : 'border-[var(--line)]/70'
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:gap-8">
          {/* Zone 1: Static inline SVG brand lockup with subtle hover polish */}
          <Link
            to="/"
            aria-label="ResumeCraft AI home"
            className="inline-flex shrink-0 items-center rounded-md transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2"
          >
            <BrandLogo isStatic className="h-7 w-auto sm:h-8" />
          </Link>

          {/* Zone 2: 4 concise single-line text links with animated active indicator */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-4 text-sm font-medium text-[var(--muted)] md:flex lg:gap-8"
          >
            {navLinks.map((item) =>
              item.isAnchor ? (
                <a
                  key={item.key}
                  href={item.to}
                  onClick={handleHowItWorksClick}
                  className={`nav-link-hover relative py-1 transition-colors hover:text-[var(--ink)] whitespace-nowrap shrink-0 ${
                    item.active ? 'text-[var(--ink)]' : ''
                  }`}
                >
                  {item.label}
                  {item.active && (
                    <motion.span
                      layoutId="public-nav-active"
                      transition={{ duration: 0.24, ease: MOTION_EASE }}
                      className="absolute right-0 -bottom-[3px] left-0 h-[2px] rounded-full bg-[var(--accent)]"
                    />
                  )}
                </a>
              ) : (
                <Link
                  key={item.key}
                  to={item.to}
                  onPointerEnter={() => prefetchPublicRoute(item.to)}
                  onTouchStart={() => prefetchPublicRoute(item.to)}
                  className={`nav-link-hover relative py-1 transition-colors hover:text-[var(--ink)] whitespace-nowrap shrink-0 ${
                    item.active ? 'text-[var(--ink)]' : ''
                  }`}
                >
                  {item.label}
                  {item.active && (
                    <motion.span
                      layoutId="public-nav-active"
                      transition={{ duration: 0.24, ease: MOTION_EASE }}
                      className="absolute right-0 -bottom-[3px] left-0 h-[2px] rounded-full bg-[var(--accent)]"
                    />
                  )}
                </Link>
              )
            )}
          </nav>

          {/* Zone 3: Theme toggle + primary CTA + mobile menu */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDarkActive ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDarkActive ? 'Switch to light theme' : 'Switch to dark theme'}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] transition-all duration-150 hover:border-[var(--line-strong)] hover:text-[var(--ink)] active:scale-95"
            >
              <motion.span
                key={isDarkActive ? 'sun' : 'moon'}
                initial={reduced ? false : { opacity: 0, rotate: -25, scale: 0.85 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                transition={{ duration: 0.18, ease: MOTION_EASE }}
                className="inline-flex"
              >
                {isDarkActive ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </motion.span>
            </button>
            <span className="hidden sm:inline-flex">
              <Button
                size="sm"
                onPointerEnter={() => prefetchPublicRoute('/create')}
                onTouchStart={() => prefetchPublicRoute('/create')}
                onClick={() => navigate('/create')}
              >
                {isLoggedIn ? 'New resume' : 'Start free'}
              </Button>
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              ref={menuToggle}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--line)] text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)] md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {mobileMenuOpen && (
            <motion.div
              key="mobile-drawer"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
              animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: MOTION_EASE }}
              className="absolute inset-x-0 top-full border-b border-[var(--line)] bg-[var(--surface)] shadow-lg md:hidden"
            >
              <nav className="flex flex-col gap-1 px-4 py-4 text-sm font-medium text-[var(--ink)]">
                <a
                  href="/#how-it-works"
                  onClick={handleHowItWorksClick}
                  className="rounded-xl px-3 py-2.5 transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  How it works
                </a>
                <Link
                  to="/templates"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2.5 transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  Templates
                </Link>
                <Link
                  to="/pricing"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2.5 transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  Pricing
                </Link>
                <Link
                  to={isLoggedIn ? '/app' : '/login'}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2.5 transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  {isLoggedIn ? 'Dashboard' : 'Sign in'}
                </Link>
                <Button
                  className="mt-3 w-full"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('/create');
                  }}
                >
                  {isLoggedIn ? 'New resume' : 'Start free'}
                </Button>
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1">
        <PageTransition routeKey={location.pathname}>
          <Suspense fallback={<PublicOutletFallback />}>
            <Outlet />
          </Suspense>
        </PageTransition>
      </main>

      <footer className="border-t border-[var(--line)] bg-[var(--surface)]">
        <Reveal y={10} className="mx-auto flex max-w-6xl flex-col justify-between gap-8 px-4 py-12 sm:px-6 md:flex-row md:items-center">
          <div>
            <Link
              to="/"
              aria-label="ResumeCraft AI home"
              className="inline-flex items-center rounded-md transition-opacity duration-150 hover:opacity-85"
            >
              <BrandLogo isStatic className="h-7 w-auto" />
            </Link>
            <p className="mt-2 max-w-sm text-sm text-[var(--muted)]">
              Turn your career details, old resumes, documents, or voice notes into clean, ATS-friendly resumes in minutes.
            </p>
          </div>
          <div className="flex flex-col items-start gap-4 md:items-end">
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-[var(--muted)]">
              <Link to="/templates" className="nav-link-hover transition-colors hover:text-[var(--ink)]">
                Templates
              </Link>
              <Link to="/pricing" className="nav-link-hover transition-colors hover:text-[var(--ink)]">
                Pricing
              </Link>
              <Link to="/privacy" className="nav-link-hover transition-colors hover:text-[var(--ink)]">
                Privacy
              </Link>
              <Link to="/terms" className="nav-link-hover transition-colors hover:text-[var(--ink)]">
                Terms
              </Link>
              <Link to="/refunds" className="hover:underline">Refunds</Link>
              <Link to="/cookies" className="hover:underline">Cookie settings</Link>
              <Link to="/contact?request=deletion" className="hover:underline">Request data deletion</Link>
              <Link to="/contact" className="nav-link-hover transition-colors hover:text-[var(--ink)]">
                Contact
              </Link>
            </div>
            <BackToTopButton />
          </div>
        </Reveal>
        <div className="border-t border-[var(--line)] px-4 py-4 text-center text-xs text-[var(--muted)]">
          © {new Date().getFullYear()} ResumeCraft AI. Built for students, freshers, and early-career professionals.
        </div>
      </footer>
    </div>
  );
};
