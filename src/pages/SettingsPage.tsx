import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, MessageSquare, Monitor, Moon, ShieldAlert, Smartphone, Sun, Trash2 } from 'lucide-react';
import { PWAInstallButton, usePWAInstall } from '../components/PWAInstall';
import { AnimatedBar } from '../components/motion/MotionPrimitives';
import { Button, Card, ConfirmDialog, Input, Select, Textarea } from '../components/ui/Primitives';
import { fetchAiQuota } from '../modules/ai/aiClient';
import { exportAllUserData } from '../services/dataService';
import { submitUserFeedback } from '../services/platformClient';
import { useAuthStore } from '../stores/useAuthStore';
import { useUiStore } from '../stores/useUiStore';
import { CareerGoal, ThemePreference } from '../types/resume';

export const SettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, profile, isGuest, getStorageContext, updateAccountProfile, deleteAccountAndData, logout } =
    useAuthStore();
  const { theme, setTheme, aiQuota, addToast } = useUiStore();
  const { isInstalled } = usePWAInstall();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [goal, setGoal] = useState<CareerGoal>(profile?.goal || 'fresher');
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fbCategory, setFbCategory] = useState<'bug' | 'feature' | 'billing' | 'general'>('general');
  const [fbSubject, setFbSubject] = useState('');
  const [fbMessage, setFbMessage] = useState('');
  const [sendingFb, setSendingFb] = useState(false);

  useEffect(() => {
    setDisplayName(profile?.displayName || '');
    setGoal(profile?.goal || 'fresher');
  }, [profile]);

  useEffect(() => {
    void fetchAiQuota();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateAccountProfile({ displayName: displayName.trim() || 'Member', goal });
      addToast({ title: 'Settings saved', variant: 'success' });
    } catch {
      addToast({ title: 'Could not save settings', variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleThemeSelect = async (next: ThemePreference) => {
    setTheme(next);
    await updateAccountProfile({ theme: next });
  };

  const handleExportJson = async () => {
    const ctx = getStorageContext();
    if (!ctx || exporting) return;
    setExporting(true);
    try {
      const payload = await exportAllUserData(ctx);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `resumecraft_export_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      addToast({ title: 'Account archive downloaded (JSON)', variant: 'success' });
    } catch {
      addToast({ title: 'Data export failed', variant: 'error' });
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await deleteAccountAndData();
      setDeleteOpen(false);
      addToast({ title: isGuest ? 'Local guest data cleared' : 'Account deletion completed' });
      navigate('/');
    } catch (error) {
      setDeleteOpen(false);
      const needsLogin = error instanceof Error && error.message === 'SIGN_IN_REQUIRED';
      addToast({
        title: needsLogin ? 'Sign in again before deleting' : 'Deletion did not finish',
        description: needsLogin
          ? 'No records were deleted. Sign out, sign back in and retry within four minutes.'
          : 'Some records may already be removed. Check your connection, sign in again and retry or contact support.',
        variant: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  const used = aiQuota?.used ?? 0;
  const limit = aiQuota?.limit ?? (isGuest ? 3 : 20);
  const pct = Math.min(100, Math.round((used / Math.max(1, limit)) * 100));

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-[var(--ink)]">
          Settings
        </h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Manage your profile, appearance, AI privacy consent, daily quota, and personal data.
        </p>
      </div>

      {/* Profile */}
      <Card className="p-6">
        <h2 className="font-display text-xl font-medium text-[var(--ink)]">Profile</h2>
        <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">Display name</label>
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">Email</label>
              <Input value={isGuest ? 'Guest session (local only)' : user?.email || ''} disabled />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
              Career focus (guides Resume Health ordering checks)
            </label>
            <Select value={goal} onChange={(e) => setGoal(e.target.value as CareerGoal)}>
              <option value="fresher">Student / Fresher</option>
              <option value="early_career">Early-Career Professional</option>
              <option value="clinical_research">Clinical Research & Regulatory Affairs</option>
              <option value="switching">Career Switcher</option>
              <option value="academic">Academic / Research</option>
            </Select>
          </div>

          <Button type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save profile'}
          </Button>
        </form>
      </Card>

      {/* Appearance */}
      <Card className="p-6">
        <h2 className="font-display text-xl font-medium text-[var(--ink)]">Appearance</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Choose Ivory Light, Obsidian Dark, or automatically match your operating system.
        </p>
        <div className="mt-4 grid grid-cols-3 gap-3">
          {(
            [
              ['light', 'Light', Sun],
              ['dark', 'Dark', Moon],
              ['system', 'System', Monitor],
            ] as const
          ).map(([val, label, Icon]) => (
            <button
              key={val}
              type="button"
              onClick={() => void handleThemeSelect(val)}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border text-sm font-medium transition-colors ${
                theme === val
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60 text-[var(--accent-ink)]'
                  : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] hover:border-[var(--line-strong)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </Card>

      {/* AI Usage & Privacy Consent */}
      <Card className="p-6">
        <h2 className="font-display text-xl font-medium text-[var(--ink)]">AI Usage & Consent</h2>
        <div className="mt-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-[var(--muted)]">Daily grounded AI actions used today</span>
            <span className="font-mono font-medium text-[var(--ink)]">
              {used} / {limit}
            </span>
          </div>
          <div className="mt-2">
            <AnimatedBar percent={pct} heightClass="h-2" label="Daily AI quota usage" />
          </div>
        </div>

        <label className="mt-5 flex items-start gap-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={Boolean(profile?.aiConsent)}
            onChange={(e) => void updateAccountProfile({ aiConsent: e.target.checked })}
          />
          <span>
            <strong className="text-[var(--ink)]">Allow server-side AI processing</strong>
            <span className="mt-0.5 block text-xs text-[var(--muted)]">
              Required before sending resume bullets or imported text to the Gemini gateway. Disable anytime.
            </span>
          </span>
        </label>
      </Card>

      {/* Installable App (PWA) */}
      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-[var(--accent)]" />
              <h2 className="font-display text-xl font-medium text-[var(--ink)]">
                Install App (PWA)
              </h2>
            </div>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {isInstalled
                ? 'ResumeCraft AI is running as an installed app with offline shell caching.'
                : 'Install ResumeCraft AI on your desktop or phone for full-screen focus and offline resume editing.'}
            </p>
          </div>
          {!isInstalled && <PWAInstallButton />}
        </div>
      </Card>

      {/* Feedback & Support */}
      <Card className="p-6">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="font-display text-xl font-medium text-[var(--ink)]">Feedback & Support</h2>
        </div>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Report an issue, request a template, or ask about billing. Tickets go directly to the ResumeCraft AI team.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (fbSubject.trim().length < 3 || fbMessage.trim().length < 5) {
              addToast({ title: 'Please enter a subject and message', variant: 'error' });
              return;
            }
            setSendingFb(true);
            try {
              const res = await submitUserFeedback({
                category: fbCategory,
                subject: fbSubject.trim(),
                message: fbMessage.trim(),
              });
              if (res.ok) {
                setFbSubject('');
                setFbMessage('');
                addToast({ title: `Feedback sent (${res.ticketId})`, variant: 'success' });
              } else {
                addToast({ title: res.message || 'Could not send feedback', variant: 'error' });
              }
            } finally {
              setSendingFb(false);
            }
          }}
          className="mt-4 space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <Select
              value={fbCategory}
              onChange={(e) => setFbCategory(e.target.value as typeof fbCategory)}
            >
              <option value="general">General Feedback</option>
              <option value="bug">Bug Report</option>
              <option value="feature">Template / Feature Idea</option>
              <option value="billing">Billing & Credits</option>
            </Select>
            <div className="sm:col-span-2">
              <Input
                placeholder="Short subject"
                value={fbSubject}
                onChange={(e) => setFbSubject(e.target.value)}
              />
            </div>
          </div>
          <Textarea
            rows={3}
            placeholder="Describe your feedback or issue..."
            value={fbMessage}
            onChange={(e) => setFbMessage(e.target.value)}
          />
          <Button type="submit" size="sm" variant="secondary" disabled={sendingFb}>
            {sendingFb ? 'Sending...' : 'Send feedback'}
          </Button>
        </form>
      </Card>

      {/* Data Ownership */}
      <Card className="p-6">
        <h2 className="font-display text-xl font-medium text-[var(--ink)]">Your Data & Privacy</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Your workspace archive includes personal details and saved versions. Store the downloaded JSON file privately. For billing or support records, contact us separately.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <Button variant="secondary" disabled={exporting || deleting} onClick={() => void handleExportJson()}>
            <Download className="h-4 w-4" />
            {exporting ? 'Preparing archive…' : 'Export workspace (JSON)'}
          </Button>
          <Button
            variant="ghost"
            onClick={async () => {
              await logout();
              navigate('/');
            }}
          >
            Sign out
          </Button>
        </div>

        <div className="mt-6 rounded-2xl border border-[var(--danger)]/30 bg-[var(--danger-soft)]/60 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--danger)]">
            <ShieldAlert className="h-4 w-4" />
            Danger zone
          </div>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Permanently deletes your {isGuest ? 'local guest workspace' : 'account, resumes, versions, saved career records, and job match history'}. This cannot be undone.
          </p>
          <div className="mt-3 flex flex-wrap gap-4 text-sm underline">
            <a href="/cookies">Cookie settings</a>
            <a href="/contact?request=deletion">Request data deletion</a>
          </div>
          <Button variant="danger" size="sm" className="mt-3" disabled={exporting || deleting} onClick={() => setDeleteOpen(true)}>
            <Trash2 className="h-4 w-4" />
            {isGuest ? 'Erase guest data' : 'Delete account & data'}
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => { if (!deleting) setDeleteOpen(false); }}
        onConfirm={() => void handleDeleteAccount()}
        title={isGuest ? 'Erase local guest workspace?' : 'Permanently delete account?'}
        description="All resumes, snapshots, saved career records, and profile settings will be permanently deleted."
        confirmLabel={isGuest ? 'Erase guest data' : 'Delete account'}
        danger
        busy={deleting}
      />
    </div>
  );
};
