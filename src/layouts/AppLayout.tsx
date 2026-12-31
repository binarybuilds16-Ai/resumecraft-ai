import { fetchAdminAccess } from '../services/platformClient';
import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Navigate, Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  BarChart3,
  Briefcase,
  Compass,
  Crown,
  FilePenLine,
  FileText,
  Globe,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Plus,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  UserCheck,
  UserCircle2,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { CommandPalette } from '../components/CommandPalette';
import { MOTION_EASE, PageTransition } from '../components/motion/MotionPrimitives';
import { PWAInstallButton } from '../components/PWAInstall';
import { Button, SkeletonBlock } from '../components/ui/Primitives';
import { useAuthStore } from '../stores/useAuthStore';
import { useResumeStore } from '../stores/useResumeStore';
import { useUiStore } from '../stores/useUiStore';

export const AppLayout: React.FC = () => {
  const { user, profile, isGuest, logout, getStorageContext, updateAccountProfile } = useAuthStore();
  const { resumes, loadResumes } = useResumeStore();
  const { setCommandPaletteOpen, theme, setTheme } = useUiStore();
  const navigate = useNavigate();
  const location = useLocation();
  const reduced = useReducedMotion();

  const [access, setAccess] = useState<{ uid: string; admin: boolean }>();
  const canAdmin = !!user && !isGuest && access?.uid === user.uid && access.admin;
  useEffect(() => {
    let active = true;
    setAccess(undefined);
    if (user && !isGuest) {
      void fetchAdminAccess().catch(() => false).then(admin => {
        if (active) setAccess({ uid: user.uid, admin });
      });
    }
    return () => { active = false; };
  }, [user, isGuest]);

  const [scrolled, setScrolled] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const scrolledRef = useRef(false);

  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [location.pathname]);

  const isDarkActive =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const handleToggleTheme = () => {
    const next = isDarkActive ? 'light' : 'dark';
    setTheme(next);
    void updateAccountProfile({ theme: next });
  };

  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 8;
      if (next !== scrolledRef.current) {
        scrolledRef.current = next;
        setScrolled(next);
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const ctx = getStorageContext();
    if (ctx && resumes.length === 0) {
      void loadResumes(ctx);
    }
  }, [getStorageContext, loadResumes, resumes.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setCommandPaletteOpen]);

  const firstResumeId = resumes[0]?.id;

  const navGroups = [
    {
      heading: 'Create',
      items: [
        { to: '/create', label: 'Create Resume', icon: Plus, end: false },
        { to: '/app', label: 'Resumes', icon: FileText, end: true },
        { to: '/app/import', label: 'Import', icon: Upload, end: false },
        { to: '/app/tools', label: 'Cover Letters', icon: FilePenLine, end: false },
        { to: '/app/portfolio', label: 'Portfolio Site', icon: Globe, end: false },
      ],
    },
    {
      heading: 'Discovery',
      items: [
        { to: '/app/interview', label: 'Career Interview', icon: MessageSquare, end: false },
      ],
    },
    ...(firstResumeId ? [{
      heading: 'Optimize',
      items: [
        {
          to: `/app/resumes/${firstResumeId}/health`,
          label: 'Resume Health',
          icon: Sparkles,
          end: false,
        },
        {
          to: `/app/resumes/${firstResumeId}/match`,
          label: 'Job Match',
          icon: Search,
          end: false,
        },
      ],
    }] : []),
    {
      heading: 'Growth',
      items: [
        { to: '/app/growth', label: 'Recruiter & Audits', icon: UserCheck, end: false },
        { to: '/app/roadmap', label: 'Roadmap & Mock', icon: Compass, end: false },
        { to: '/app/offers', label: 'Offers & Salary', icon: Scale, end: false },
        { to: '/app/analytics', label: 'Career Analytics', icon: BarChart3, end: false },
      ],
    },
    {
      heading: 'Applications',
      items: [{ to: '/app/applications', label: 'Tracker & Locker', icon: Briefcase, end: false }],
    },
    {
      heading: 'Account',
      items: [
        { to: '/app/settings', label: 'Settings', icon: Settings, end: false },
        ...(canAdmin
          ? [{ to: '/app/admin', label: 'Admin Panel', icon: ShieldCheck, end: false }]
          : []),
      ],
    },
  ];

  const isBuilderRoute = /^\/app\/resumes\/[^/]+$/.test(location.pathname);

  const mobileTabs = [
    { to: '/app', label: 'Resumes', icon: FileText, end: true },
    { to: '/create', label: 'Create', icon: Plus, end: false },
    { to: '/app/growth', label: 'Growth', icon: UserCheck, end: false },
    { to: '/app/applications', label: 'Tracker', icon: Briefcase, end: false },
    { to: '/app/portfolio', label: 'Portfolio', icon: Globe, end: false },
  ];

  if (/^\/app\/admin\/?$/i.test(location.pathname) && !canAdmin) {
    if (user && !isGuest && access?.uid !== user.uid) return <p role="status">Checking access…</p>;
    return <Navigate to="/app" replace />;
  }

  return (
    <div className="rc-workspace flex min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      <a href="#main-content" className="rc-skip">Skip to content</a>
      <CommandPalette />

      {/* Desktop persistent left sidebar */}
      <aside className="no-print hidden w-56 shrink-0 flex-col border-r border-[var(--line)] bg-[var(--surface)] lg:sticky lg:top-0 lg:flex lg:h-screen xl:w-60">
        <div className="flex h-16 items-center border-b border-[var(--line)] px-4">
          <Link
            to="/app"
            aria-label="ResumeCraft AI dashboard"
            className="inline-flex items-center rounded-md transition-opacity duration-150 hover:opacity-85"
          >
            <BrandLogo isStatic className="h-7 w-auto" />
          </Link>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-2 py-6" aria-label="Workspace navigation">
          {navGroups.map((group) => (
            <div key={group.heading}>
              <div className="px-3 pb-1.5 text-xs font-semibold tracking-[0.06em] text-[var(--muted)] uppercase">
                {group.heading}
              </div>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.label}
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) =>
                        `relative flex min-h-12 items-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors duration-150 ${
                          isActive
                            ? 'text-[var(--accent-ink)]'
                            : 'text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <motion.span
                              layoutId="app-sidebar-active"
                              transition={{ duration: 0.24, ease: MOTION_EASE }}
                              className="absolute inset-0 rounded-xl bg-[var(--accent-soft)]"
                            />
                          )}
                          <Icon className="relative z-10 h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="relative z-10">{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-[var(--line)] p-4">
          {isGuest ? (
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
              <div className="text-xs font-semibold text-[var(--ink)]">Guest mode active</div>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Drafts saved locally · Sign in anytime to sync your resumes to the cloud.
              </p>
              <Button size="sm" className="mt-3 w-full" onClick={() => navigate('/signup')}>
                Sign up free
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <UserCircle2 className="h-8 w-8 shrink-0 text-[var(--muted)]" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-[var(--ink)]">
                    {profile?.displayName || user?.displayName || 'Member'}
                  </div>
                  <div className="truncate text-xs text-[var(--muted)]">{user?.email}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/');
                }}
                aria-label="Sign out"
                title="Sign out"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar with selective glassmorphism on scroll */}
        <header
          className={`no-print glass-app-bar sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[var(--line)] px-2 sm:h-16 sm:gap-4 sm:px-6 ${
            scrolled ? 'is-scrolled' : ''
          }`}
        >
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open workspace navigation menu"
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <Link
              to="/app"
              aria-label="ResumeCraft AI dashboard"
              className="inline-flex shrink-0 items-center rounded-md transition-opacity duration-150 hover:opacity-85 lg:hidden"
            >
              <span className="min-[420px]:hidden"><BrandLogo isStatic variant="icon" className="h-8 w-8" /></span>
              <span className="hidden min-[420px]:block"><BrandLogo isStatic className="h-6 w-auto sm:h-8" /></span>
            </Link>
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Search or jump to"
              className="flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--bg)] px-2.5 text-sm text-[var(--muted)] transition-all duration-150 hover:border-[var(--line-strong)] hover:text-[var(--ink)] active:scale-[0.98] sm:px-4"
            >
              <Search className="h-4 w-4 shrink-0" />
              <span className="hidden lg:inline">Search or jump to...</span>
              <span className="hidden md:inline lg:hidden">Search</span>
              <kbd className="ml-2 hidden rounded border border-[var(--line)] px-1.5 py-0.5 font-mono text-sm lg:inline">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={isDarkActive ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDarkActive ? 'Switch to light theme' : 'Switch to dark theme'}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] transition-all duration-150 hover:border-[var(--line-strong)] hover:text-[var(--ink)] active:scale-95"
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
            <div className="hidden lg:contents"><PWAInstallButton compact /></div>
            {isGuest && (
              <Button size="sm" variant="accent" onClick={() => navigate('/signup')}>
                <span className="hidden sm:inline">Save to cloud</span>
                <span className="sm:hidden">Save</span>
              </Button>
            )}
            <Link
              to="/app/upgrade"
              className="nav-link-hover hidden text-sm font-medium text-[var(--muted)] transition-colors hover:text-[var(--ink)] sm:inline"
            >
              Plans
            </Link>
            <Link
              to="/app/settings"
              aria-label="Settings"
              className="hidden h-10 w-10 items-center justify-center rounded-full border border-[var(--line)] text-[var(--muted)] transition-colors hover:text-[var(--ink)] sm:flex lg:hidden"
            >
              <Settings className="h-4 w-4" />
            </Link>
          </div>
        </header>

        {/* Mobile Slide-Over Workspace Drawer */}
        <AnimatePresence>
          {mobileDrawerOpen && (
            <div className="no-print fixed inset-0 z-50 lg:hidden">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setMobileDrawerOpen(false)}
                className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
                aria-hidden="true"
              />
              <motion.aside
                initial={reduced ? { opacity: 0 } : { x: '-100%' }}
                animate={reduced ? { opacity: 1 } : { x: 0 }}
                exit={reduced ? { opacity: 0 } : { x: '-100%' }}
                transition={{ duration: 0.22, ease: MOTION_EASE }}
                aria-label="Full mobile workspace navigation"
                className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-[var(--line)] bg-[var(--surface)] shadow-2xl"
              >
                <div className="flex h-14 items-center justify-between border-b border-[var(--line)] px-4">
                  <BrandLogo isStatic className="h-7 w-auto" />
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-label="Close workspace navigation menu"
                    className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
                  {navGroups.map((group) => (
                    <div key={group.heading}>
                      <div className="px-3 pb-1 text-sm font-semibold tracking-[0.06em] text-[var(--muted)] uppercase">
                        {group.heading}
                      </div>
                      <div className="space-y-0.5">
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          return (
                            <NavLink
                              key={item.label}
                              to={item.to}
                              end={item.end}
                              onClick={() => setMobileDrawerOpen(false)}
                              className={({ isActive }) =>
                                `flex min-h-[40px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
                                  isActive
                                    ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                                    : 'text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]'
                                }`
                              }
                            >
                              <Icon className="h-4 w-4 shrink-0" />
                              <span>{item.label}</span>
                            </NavLink>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  <div className="border-t border-[var(--line)] pt-3">
                    <NavLink
                      to="/app/upgrade"
                      onClick={() => setMobileDrawerOpen(false)}
                      className={({ isActive }) =>
                        `flex min-h-[40px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                            : 'text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
                        }`
                      }
                    >
                      <Crown className="h-4 w-4 shrink-0 text-[#0F766E]" />
                      <span>Plans &amp; Pro Upgrade</span>
                    </NavLink>
                  </div>
                </nav>

                <div className="border-t border-[var(--line)] p-4">
                  {isGuest ? (
                    <Button
                      size="sm"
                      className="w-full"
                      onClick={() => {
                        setMobileDrawerOpen(false);
                        navigate('/signup');
                      }}
                    >
                      Sign up free to sync
                    </Button>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-[var(--ink)]">
                          {profile?.displayName || user?.displayName || 'Member'}
                        </div>
                        <div className="truncate text-xs text-[var(--muted)]">{user?.email}</div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          setMobileDrawerOpen(false);
                          await logout();
                          navigate('/');
                        }}
                        aria-label="Sign out"
                        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                      >
                        <LogOut className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        <main id="main-content" tabIndex={-1} className={`flex-1 ${isBuilderRoute ? '' : 'pb-20 lg:pb-8'}`}>
          <PageTransition routeKey={location.pathname}>
            <Suspense
              fallback={
                <div className="mx-auto max-w-6xl space-y-4 px-4 py-8 sm:px-6">
                  <SkeletonBlock className="h-7 w-48" />
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <SkeletonBlock className="h-36 w-full rounded-[20px]" />
                    <SkeletonBlock className="h-36 w-full rounded-[20px]" />
                    <SkeletonBlock className="h-36 w-full rounded-[20px]" />
                  </div>
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </PageTransition>
        </main>

        {/* Mobile bottom tab bar (<= 56px height to respect 15% mobile sticky cap) */}
        <nav
          aria-label="Mobile workspace navigation"
          className="no-print glass-app-bar is-scrolled fixed right-0 bottom-0 left-0 z-30 flex h-14 items-center justify-around border-t border-[var(--line)] sm:px-2 lg:hidden"
        >
          {mobileTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  `relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 py-2 text-sm font-medium transition-colors ${
                    isActive ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="mobile-tab-active"
                        transition={{ duration: 0.22, ease: MOTION_EASE }}
                        className="absolute -top-[1px] right-2 left-2 h-[2px] rounded-full bg-[var(--accent)]"
                      />
                    )}
                    <Icon className="h-4 w-4" />
                    <span>{tab.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>
    </div>
  );
};
