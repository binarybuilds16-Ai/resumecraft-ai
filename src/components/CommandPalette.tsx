import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  BarChart3,
  Briefcase,
  Compass,
  FilePenLine,
  FileText,
  Globe,
  MessageSquare,
  Moon,
  Plus,
  Scale,
  Search,
  Settings,
  Sparkles,
  Sun,
  Upload,
  UserCheck,
} from 'lucide-react';
import { MOTION_EASE } from './motion/MotionPrimitives';
import { useAuthStore } from '../stores/useAuthStore';
import { useResumeStore } from '../stores/useResumeStore';
import { useUiStore } from '../stores/useUiStore';
import { createDefaultResume } from '../types/resume';

export const CommandPalette: React.FC = () => {
  const { commandPaletteOpen, setCommandPaletteOpen, theme, setTheme, addToast } = useUiStore();
  const { resumes, createNewResume } = useResumeStore();
  const { getStorageContext, updateAccountProfile } = useAuthStore();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const reduced = useReducedMotion();

  const items = useMemo(() => {
    const actions = [
      {
        id: 'create_universal',
        label: 'Build resume from text, upload, OCR scan, or voice',
        section: 'Actions',
        icon: Sparkles,
        run: () => navigate('/create'),
      },
      {
        id: 'new_resume',
        label: 'Create blank resume manually',
        section: 'Actions',
        icon: Plus,
        run: async () => {
          const ctx = getStorageContext();
          if (!ctx) return;
          try {
            const created = await createNewResume(ctx, createDefaultResume(ctx.uid, 'fresher', 'Untitled Resume'));
            navigate(`/app/resumes/${created.id}`);
          } catch (err) {
            if (err instanceof Error && err.message === 'GUEST_LIMIT') {
              addToast({
                title: 'Guest draft limit reached',
                description: 'Sign up free to save unlimited cloud resumes.',
                variant: 'warning',
              });
            }
          }
        },
      },
      {
        id: 'nav_dashboard',
        label: 'Go to Dashboard',
        section: 'Navigate',
        icon: FileText,
        run: () => navigate('/app'),
      },
      {
        id: 'nav_import',
        label: 'Import existing resume (PDF / DOCX / TXT)',
        section: 'Navigate',
        icon: Upload,
        run: () => navigate('/app/import'),
      },
      {
        id: 'nav_interview',
        label: 'Start Career Interview (Achievement Discovery)',
        section: 'Navigate',
        icon: MessageSquare,
        run: () => navigate('/app/interview'),
      },
      {
        id: 'nav_tools',
        label: 'Open Cover Letters & Career Tools',
        section: 'Navigate',
        icon: FilePenLine,
        run: () => navigate('/app/tools'),
      },
      {
        id: 'nav_growth',
        label: 'Recruiter Simulation, Truth Check & Skill Evidence',
        section: 'Navigate',
        icon: UserCheck,
        run: () => navigate('/app/growth'),
      },
      {
        id: 'nav_roadmap',
        label: 'Career Gap Roadmap & Mock Interview Practice',
        section: 'Navigate',
        icon: Compass,
        run: () => navigate('/app/roadmap'),
      },
      {
        id: 'nav_offers',
        label: 'Salary Calculator & Offer Negotiation Playbook',
        section: 'Navigate',
        icon: Scale,
        run: () => navigate('/app/offers'),
      },
      {
        id: 'nav_analytics',
        label: 'Career Analytics & Pipeline Readiness',
        section: 'Navigate',
        icon: BarChart3,
        run: () => navigate('/app/analytics'),
      },
      {
        id: 'nav_applications',
        label: 'Job Applications Tracker & Frozen Resume Locker',
        section: 'Navigate',
        icon: Briefcase,
        run: () => navigate('/app/applications'),
      },
      {
        id: 'nav_portfolio',
        label: 'Portfolio Website & Recruiter Share Mode',
        section: 'Navigate',
        icon: Globe,
        run: () => navigate('/app/portfolio'),
      },
      {
        id: 'nav_settings',
        label: 'Open Settings',
        section: 'Navigate',
        icon: Settings,
        run: () => navigate('/app/settings'),
      },
      {
        id: 'toggle_theme',
        label: theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme',
        section: 'Appearance',
        icon: theme === 'dark' ? Sun : Moon,
        run: async () => {
          const next = theme === 'dark' ? 'light' : 'dark';
          setTheme(next);
          await updateAccountProfile({ theme: next });
        },
      },
      ...resumes.map((r) => ({
        id: `res_${r.id}`,
        label: `Open "${r.title}"`,
        section: 'Resumes',
        icon: FileText,
        run: () => navigate(`/app/resumes/${r.id}`),
      })),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter((a) => a.label.toLowerCase().includes(q) || a.section.toLowerCase().includes(q));
  }, [query, resumes, theme, navigate, createNewResume, getStorageContext, setTheme, updateAccountProfile, addToast]);

  return (
    <AnimatePresence>
      {commandPaletteOpen && (
        <motion.div
          key="cmd-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0.01 : 0.16, ease: MOTION_EASE }}
          className="glass-overlay fixed inset-0 z-50 flex items-start justify-center px-4 pt-20"
          onClick={() => setCommandPaletteOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          <motion.div
            key="cmd-panel"
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -8 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -4 }}
            transition={{ duration: reduced ? 0.01 : 0.18, ease: MOTION_EASE }}
            className="glass-surface w-full max-w-lg overflow-hidden rounded-[20px] border border-[var(--line)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-[var(--line)] px-4 py-3.5">
              <Search className="h-4 w-4 text-[var(--muted)]" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setCommandPaletteOpen(false);
                  if (e.key === 'Enter' && items[0]) {
                    setCommandPaletteOpen(false);
                    setQuery('');
                    void items[0].run();
                  }
                }}
                placeholder="Type a command or resume name..."
                className="w-full bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
              />
              <kbd className="rounded border border-[var(--line)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--muted)]">
                ESC
              </kbd>
            </div>

            <div className="max-h-80 overflow-y-auto overscroll-contain p-2">
              {items.length === 0 ? (
                <div className="py-8 text-center text-sm text-[var(--muted)]">No matching commands.</div>
              ) : (
                items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setCommandPaletteOpen(false);
                        setQuery('');
                        void item.run();
                      }}
                      className="flex min-h-[42px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)]"
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4 text-[var(--muted)]" />
                        <span>{item.label}</span>
                      </span>
                      <span className="text-xs text-[var(--muted)]">{item.section}</span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
