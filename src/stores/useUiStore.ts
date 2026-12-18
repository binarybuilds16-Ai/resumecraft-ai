import { create } from 'zustand';
import { trackPlatformTelemetry } from '../services/platformClient';
import { ThemePreference } from '../types/resume';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: 'default' | 'success' | 'warning' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

export type AnalyticsEventName =
  | 'signup'
  | 'resume_created'
  | 'import_completed'
  | 'export_pdf'
  | 'export_docx'
  | 'export_txt'
  | 'export_html'
  | 'export_json'
  | 'copy_plain_text'
  | 'ai_action_accepted'
  | 'ai_action_rejected';

interface UiState {
  theme: ThemePreference;
  commandPaletteOpen: boolean;
  toasts: ToastItem[];
  aiQuota: { used: number; limit: number } | null;
  setTheme: (theme: ThemePreference) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  addToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  setAiQuota: (usage: { used: number; limit: number }) => void;
  trackEvent: (event: AnalyticsEventName, meta?: Record<string, string | number>) => void;
}

export function applyThemeToDocument(theme: ThemePreference) {
  try {
    localStorage.setItem('resumecraft_theme', theme);
  } catch {
    // ignore
  }
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const shouldBeDark = theme === 'dark' || (theme === 'system' && prefersDark);
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', shouldBeDark);
  }
}

function loadInitialTheme(): ThemePreference {
  try {
    const saved = localStorage.getItem('resumecraft_theme');
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  } catch {
    // ignore
  }
  return 'system';
}

export const useUiStore = create<UiState>((set) => ({
  theme: loadInitialTheme(),
  commandPaletteOpen: false,
  toasts: [],
  aiQuota: null,
  setTheme: (theme) => {
    applyThemeToDocument(theme);
    set({ theme });
  },
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  addToast: (toast) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4500);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  setAiQuota: (aiQuota) => set({ aiQuota }),
  trackEvent: (event, meta) => {
    // Privacy-friendly local analytics ledger (no PII, no third-party trackers)
    try {
      const key = 'resumecraft_events_v1';
      const raw = localStorage.getItem(key);
      const list = raw ? (JSON.parse(raw) as unknown[]) : [];
      list.push({ event, ts: Date.now(), ...(meta || {}) });
      localStorage.setItem(key, JSON.stringify(list.slice(-100)));
    } catch {
      // ignore
    }

    if (event === 'resume_created') {
      trackPlatformTelemetry({ event: 'resume_created' });
    } else if (event.startsWith('export_')) {
      const fmt = event.replace('export_', '') as 'pdf' | 'docx' | 'txt' | 'html' | 'json';
      trackPlatformTelemetry({ event: 'resume_exported', format: fmt });
    }
  },
}));
