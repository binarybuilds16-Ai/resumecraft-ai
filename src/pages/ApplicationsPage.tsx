import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  CalendarClock,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Lock,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Input,
  Select,
  SkeletonBlock,
  StatusChip,
  Textarea,
} from '../components/ui/Primitives';
import { ResponsiveResumeSheet } from '../components/ScaledResumePreview';
import { triggerDownload } from '../modules/export/exportHelpers';
import {
  createApplicationDoc,
  deleteApplicationDoc,
  listApplications,
  updateApplicationDoc,
} from '../services/dataService';
import { useAuthStore } from '../stores/useAuthStore';
import { useResumeStore } from '../stores/useResumeStore';
import { useUiStore } from '../stores/useUiStore';
import { isProTemplate } from '../modules/templates/templateConfig';
import { ApplicationStatus, createId, JobApplication, sanitizeExternalUrl } from '../types/resume';

const STATUS_OPTIONS: Array<{ value: ApplicationStatus; label: string; tone: 'pass' | 'review' | 'fix' | 'neutral' }> = [
  { value: 'saved', label: 'Saved', tone: 'neutral' },
  { value: 'applied', label: 'Applied', tone: 'neutral' },
  { value: 'interviewing', label: 'Interviewing', tone: 'review' },
  { value: 'offer', label: 'Offer', tone: 'pass' },
  { value: 'rejected', label: 'Rejected', tone: 'fix' },
  { value: 'withdrawn', label: 'Withdrawn', tone: 'neutral' },
];

function daysUntilDate(dateStr?: string): number | null {
  if (!dateStr) return null;
  const parsed = Date.parse(`${dateStr}T23:59:59`);
  if (Number.isNaN(parsed)) return null;
  return Math.ceil((parsed - Date.now()) / (1000 * 60 * 60 * 24));
}

function escapeCsvCell(raw: string | undefined): string {
  const s = String(raw ?? '').replace(/\r\n/g, '\n');
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export const ApplicationsPage: React.FC = () => {
  const { getStorageContext, plan, isGuest } = useAuthStore();
  const isPro = !isGuest && plan === 'pro';
  const { resumes, loadResumes } = useResumeStore();
  const { addToast } = useUiStore();

  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | ApplicationStatus>('all');
  const [search, setSearch] = useState('');

  // Add / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingApp, setEditingApp] = useState<JobApplication | null>(null);
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [location, setLocation] = useState('');
  const [jobUrl, setJobUrl] = useState('');
  const [status, setStatus] = useState<ApplicationStatus>('applied');
  const [appliedDate, setAppliedDate] = useState(new Date().toISOString().slice(0, 10));
  const [deadlineDate, setDeadlineDate] = useState('');
  const [reminderNote, setReminderNote] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [lockSnapshot, setLockSnapshot] = useState(true);
  const [saving, setSaving] = useState(false);

  // Locker inspection modal
  const [lockerApp, setLockerApp] = useState<JobApplication | null>(null);
  const [exportingLocker, setExportingLocker] = useState<'pdf' | 'docx' | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<JobApplication | null>(null);

  useEffect(() => {
    const ctx = getStorageContext();
    if (!ctx) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    if (resumes.length === 0) void loadResumes(ctx);
    setLoading(true);
    void listApplications(ctx)
      .then((list) => {
        if (!cancelled) setApplications(list);
      })
      .catch(() => {
        if (!cancelled) addToast({ title: 'Could not load applications', variant: 'error' });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [getStorageContext, loadResumes, resumes.length, addToast]);

  const openCreateModal = () => {
    setEditingApp(null);
    setCompany('');
    setRole('');
    setLocation('');
    setJobUrl('');
    setStatus('applied');
    setAppliedDate(new Date().toISOString().slice(0, 10));
    setDeadlineDate('');
    setReminderNote('');
    setNotes('');
    setSelectedResumeId(resumes[0]?.id || '');
    setLockSnapshot(Boolean(resumes[0]));
    setFormOpen(true);
  };

  const openEditModal = (app: JobApplication) => {
    setEditingApp(app);
    setCompany(app.company);
    setRole(app.role);
    setLocation(app.location || '');
    setJobUrl(app.jobUrl || '');
    setStatus(app.status);
    setAppliedDate(app.appliedDate || '');
    setDeadlineDate(app.deadlineDate || '');
    setReminderNote(app.reminderNote || '');
    setNotes(app.notes || '');
    setSelectedResumeId(app.sourceResumeId || '');
    setLockSnapshot(false);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const ctx = getStorageContext();
    if (!ctx || !company.trim() || !role.trim()) return;
    setSaving(true);
    try {
      const chosenResume = resumes.find((r) => r.id === selectedResumeId);
      if (editingApp) {
        const shouldFreezeNow = !editingApp.frozenResume && lockSnapshot && chosenResume;
        await updateApplicationDoc(ctx, editingApp.id, {
          company,
          role,
          location,
          jobUrl,
          status,
          appliedDate,
          deadlineDate,
          reminderNote,
          notes,
          ...(shouldFreezeNow
            ? {
                sourceResumeId: chosenResume.id,
                frozenResume: chosenResume,
                frozenAt: Date.now(),
              }
            : {}),
        });
        setApplications((prev) =>
          prev.map((a) =>
            a.id === editingApp.id
              ? {
                  ...a,
                  company: company.trim(),
                  role: role.trim(),
                  location: location.trim() || undefined,
                  jobUrl: jobUrl.trim() || undefined,
                  status,
                  appliedDate: appliedDate || undefined,
                  deadlineDate: deadlineDate || undefined,
                  reminderNote: reminderNote.trim() || undefined,
                  notes: notes.trim() || undefined,
                  ...(shouldFreezeNow
                    ? {
                        sourceResumeId: chosenResume.id,
                        frozenResume: JSON.parse(JSON.stringify(chosenResume)),
                        frozenAt: Date.now(),
                      }
                    : {}),
                  updatedAt: Date.now(),
                }
              : a
          )
        );
        addToast({ title: 'Application updated', variant: 'success' });
      } else {
        const created = await createApplicationDoc(ctx, {
          id: createId('app'),
          company,
          role,
          location: location || undefined,
          jobUrl: jobUrl || undefined,
          status,
          appliedDate: appliedDate || undefined,
          deadlineDate: deadlineDate || undefined,
          reminderNote: reminderNote || undefined,
          notes: notes || undefined,
          sourceResumeId: chosenResume?.id,
          frozenResume: lockSnapshot && chosenResume ? chosenResume : undefined,
          frozenAt: lockSnapshot && chosenResume ? Date.now() : undefined,
        });
        setApplications((prev) => [created, ...prev]);
        addToast({
          title: created.frozenResume ? 'Application tracked & resume locked' : 'Application added',
          variant: 'success',
        });
      }
      setFormOpen(false);
    } catch {
      addToast({ title: 'Could not save application', variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (app: JobApplication, nextStatus: ApplicationStatus) => {
    const ctx = getStorageContext();
    if (!ctx) return;
    setApplications((prev) =>
      prev.map((a) => (a.id === app.id ? { ...a, status: nextStatus, updatedAt: Date.now() } : a))
    );
    try {
      await updateApplicationDoc(ctx, app.id, { status: nextStatus });
    } catch {
      addToast({ title: 'Status update failed', variant: 'error' });
    }
  };

  const handleExportFrozen = async (format: 'pdf' | 'docx') => {
    if (!lockerApp?.frozenResume) return;
    if (!isPro && isProTemplate(lockerApp.frozenResume.templateId)) {
      addToast({
        title: 'Pro template locked',
        description: 'Upgrade to Pro to export this Pro layout from your Application Locker.',
        variant: 'warning',
      });
      return;
    }
    setExportingLocker(format);
    try {
      const mod = await import('../modules/export/exportResume');
      const opts = { includeWatermark: !isPro };
      if (format === 'pdf') {
        await mod.exportResumeToPdf(lockerApp.frozenResume, opts);
      } else {
        await mod.exportResumeToDocx(lockerApp.frozenResume, opts);
      }
      addToast({ title: `Exported frozen ${format.toUpperCase()}`, variant: 'success' });
    } catch {
      addToast({ title: 'Export failed', variant: 'error' });
    } finally {
      setExportingLocker(null);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.company.toLowerCase().includes(q) ||
        a.role.toLowerCase().includes(q) ||
        (a.location || '').toLowerCase().includes(q)
      );
    });
  }, [applications, statusFilter, search]);

  const upcomingCount = useMemo(
    () =>
      applications.filter((a) => {
        if (a.status === 'rejected' || a.status === 'withdrawn' || a.status === 'offer') return false;
        const d = daysUntilDate(a.deadlineDate);
        return d !== null && d >= 0 && d <= 7;
      }).length,
    [applications]
  );

  const lockedCount = useMemo(() => applications.filter((a) => Boolean(a.frozenResume)).length, [applications]);

  const handleExportCsv = () => {
    if (applications.length === 0) return;
    const headers = ['Company', 'Role', 'Status', 'Location', 'Applied Date', 'Deadline Date', 'Job URL', 'Locked Resume'];
    const rows = applications.map((a) =>
      [
        escapeCsvCell(a.company),
        escapeCsvCell(a.role),
        escapeCsvCell(a.status),
        escapeCsvCell(a.location),
        escapeCsvCell(a.appliedDate),
        escapeCsvCell(a.deadlineDate),
        escapeCsvCell(sanitizeExternalUrl(a.jobUrl) || ''),
        escapeCsvCell(a.frozenResume?.title || ''),
      ].join(',')
    );
    const csv = [headers.map((h) => escapeCsvCell(h)).join(','), ...rows].join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    triggerDownload(blob, `resumecraft_applications_${new Date().toISOString().slice(0, 10)}.csv`);
    addToast({ title: `Exported ${applications.length} applications to CSV`, variant: 'success' });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.06em] text-[var(--accent)] uppercase">
            Applications · Phase 6 Tracker & Locker
          </p>
          <h1 className="mt-1 font-display text-3xl font-normal text-[var(--ink)]">
            Applications & Submitted Resume Locker
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Track roles, deadlines, and follow-up reminders—and freeze the exact resume you sent so later edits never overwrite history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {applications.length > 0 && (
            <Button variant="secondary" onClick={handleExportCsv}>
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          )}
          <Button onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            Log application
          </Button>
        </div>
      </div>

      {/* Pipeline Summary */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-[var(--muted)]">Total tracked</div>
          <div className="mt-1 font-display text-2xl text-[var(--ink)]">{applications.length}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[var(--muted)]">Interviewing / Offers</div>
          <div className="mt-1 font-display text-2xl text-[var(--accent)]">
            {applications.filter((a) => a.status === 'interviewing' || a.status === 'offer').length}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[var(--muted)]">Due within 7 days</div>
          <div className="mt-1 font-display text-2xl text-[var(--warn)]">{upcomingCount}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[var(--muted)]">Frozen resumes locked</div>
          <div className="mt-1 font-display text-2xl text-[var(--ink)]">{lockedCount}</div>
        </Card>
      </div>

      {/* Filters */}
      {applications.length > 0 && (
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, role, or location..."
              className="pl-10"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`min-h-[36px] rounded-full border px-3.5 text-xs font-medium ${
                statusFilter === 'all'
                  ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]'
                  : 'border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]'
              }`}
            >
              All
            </button>
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
                className={`min-h-[36px] rounded-full border px-3.5 text-xs font-medium ${
                  statusFilter === opt.value
                    ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]'
                    : 'border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* List */}
      <div className="mt-6">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <SkeletonBlock key={n} className="h-28 w-full" />
            ))}
          </div>
        ) : applications.length === 0 ? (
          <EmptyState
            icon={<Briefcase className="h-6 w-6" />}
            title="No job applications tracked yet"
            description="Log an application to track its stage, set a follow-up reminder, and lock an immutable snapshot of the exact resume version you submitted."
            action={
              <Button onClick={openCreateModal}>
                <Plus className="h-4 w-4" />
                Log first application
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <Card className="p-8 text-center text-sm text-[var(--muted)]">
            No applications match your current filter.
          </Card>
        ) : (
          <div className="space-y-3">
            {filtered.map((app) => {
              const dueIn = daysUntilDate(app.deadlineDate);
              const isSoon = dueIn !== null && dueIn >= 0 && dueIn <= 7 && app.status !== 'rejected' && app.status !== 'withdrawn';
              const safeUrl = sanitizeExternalUrl(app.jobUrl);
              return (
                <Card key={app.id} className="p-5">
                  <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-xl font-medium text-[var(--ink)]">{app.role}</h2>
                        <span className="text-sm text-[var(--muted)]">at {app.company}</span>
                        {app.frozenResume && (
                          <StatusChip tone="pass" label="Resume locked" />
                        )}
                        {isSoon && (
                          <StatusChip
                            tone="review"
                            label={dueIn === 0 ? 'Due today' : `Due in ${dueIn}d`}
                          />
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--muted)]">
                        {app.location && <span>{app.location}</span>}
                        {app.appliedDate && <span className="font-mono">Applied {app.appliedDate}</span>}
                        {app.deadlineDate && (
                          <span className="inline-flex items-center gap-1 font-mono text-[var(--ink)]">
                            <CalendarClock className="h-3.5 w-3.5 text-[var(--accent)]" />
                            Reminder/Deadline: {app.deadlineDate}
                          </span>
                        )}
                        {safeUrl && (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
                          >
                            Job link
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>

                      {app.reminderNote && (
                        <div className="mt-2.5 rounded-xl bg-[var(--warn-soft)]/50 px-3 py-1.5 text-xs text-[var(--ink)]">
                          <strong>Reminder:</strong> {app.reminderNote}
                        </div>
                      )}
                      {app.notes && (
                        <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">{app.notes}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="w-36">
                        <Select
                          aria-label={`Status for ${app.company}`}
                          value={app.status}
                          onChange={(e) => void handleQuickStatus(app, e.target.value as ApplicationStatus)}
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </Select>
                      </div>

                      {app.frozenResume && (
                        <Button size="sm" variant="accent" onClick={() => setLockerApp(app)}>
                          <Lock className="h-3.5 w-3.5" />
                          Open Locker
                        </Button>
                      )}

                      <Button size="sm" variant="secondary" onClick={() => openEditModal(app)}>
                        Edit
                      </Button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(app)}
                        aria-label={`Delete ${app.company} application`}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Application Dialog */}
      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingApp ? 'Edit application' : 'Log job application'}
        description="Track dates, reminders, and optionally freeze the exact resume version sent."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]" htmlFor="app-company">
                Company *
              </label>
              <Input
                id="app-company"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. IQVIA Clinical"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]" htmlFor="app-role">
                Role title *
              </label>
              <Input
                id="app-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Junior CRA"
                required
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]" htmlFor="app-loc">
                Location / Mode
              </label>
              <Input
                id="app-loc"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Bengaluru · Hybrid"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]" htmlFor="app-status">
                Stage
              </label>
              <Select
                id="app-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]" htmlFor="app-date">
                Applied date
              </label>
              <Input
                id="app-date"
                type="date"
                value={appliedDate}
                onChange={(e) => setAppliedDate(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--muted)]" htmlFor="app-deadline">
                Follow-up / Deadline date
              </label>
              <Input
                id="app-deadline"
                type="date"
                value={deadlineDate}
                onChange={(e) => setDeadlineDate(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--muted)]" htmlFor="app-url">
              Job posting URL (optional)
            </label>
            <Input
              id="app-url"
              value={jobUrl}
              onChange={(e) => setJobUrl(e.target.value)}
              placeholder="https://careers.company.com/..."
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--muted)]" htmlFor="app-rem">
              Reminder note (optional)
            </label>
            <Input
              id="app-rem"
              value={reminderNote}
              onChange={(e) => setReminderNote(e.target.value)}
              placeholder="e.g. Send polite follow-up email if no response by Friday"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--muted)]" htmlFor="app-notes">
              Interview / role notes
            </label>
            <Textarea
              id="app-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Key contacts, referral name, or takeaways..."
            />
          </div>

          {/* Submitted Resume Locker Binding */}
          {editingApp?.frozenResume ? (
            <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-soft)]/30 p-3 text-xs text-[var(--ink)]">
              <Lock className="h-4 w-4 shrink-0 text-[var(--accent)]" />
              <span>
                <strong>Frozen Resume Locked:</strong> "{editingApp.frozenResume.title}" was locked on{' '}
                {editingApp.frozenAt ? new Date(editingApp.frozenAt).toLocaleDateString() : 'submission'}. Frozen snapshots are immutable.
              </span>
            </div>
          ) : resumes.length > 0 ? (
            <div className="space-y-2.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                <Lock className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>Submitted Resume Locker</span>
              </div>
              <Select
                aria-label="Resume to lock"
                value={selectedResumeId}
                onChange={(e) => setSelectedResumeId(e.target.value)}
              >
                <option value="">Don't attach a resume yet</option>
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </Select>
              {selectedResumeId && (
                <label className="flex items-center gap-2 text-xs text-[var(--muted)]">
                  <input
                    type="checkbox"
                    checked={lockSnapshot}
                    onChange={(e) => setLockSnapshot(e.target.checked)}
                  />
                  <span>Freeze an immutable copy of this resume inside the application locker</span>
                </label>
              )}
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingApp ? 'Save changes' : 'Save application'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Frozen Submitted Resume Locker Modal */}
      <Dialog
        open={Boolean(lockerApp?.frozenResume)}
        onClose={() => setLockerApp(null)}
        title={lockerApp ? `Frozen Resume Locker · ${lockerApp.company}` : 'Frozen Resume'}
        description={
          lockerApp
            ? `Immutable snapshot submitted for "${lockerApp.role}"${lockerApp.frozenAt ? ` · Locked ${new Date(lockerApp.frozenAt).toLocaleString()}` : ''}`
            : undefined
        }
        maxWidthClass="max-w-4xl"
      >
        {lockerApp?.frozenResume && (
          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-xs text-[var(--accent-ink)]">
                <Lock className="h-3.5 w-3.5" />
                <span>Read-only snapshot — protected from future builder edits</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={Boolean(exportingLocker)}
                  onClick={() => void handleExportFrozen('pdf')}
                >
                  {exportingLocker === 'pdf' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Download Frozen PDF
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={Boolean(exportingLocker)}
                  onClick={() => void handleExportFrozen('docx')}
                >
                  {exportingLocker === 'docx' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileText className="h-3.5 w-3.5" />
                  )}
                  Download DOCX
                </Button>
              </div>
            </div>
            <div className="max-h-[65vh] overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--surface-subtle)] p-2 sm:p-4">
              <ResponsiveResumeSheet resume={lockerApp.frozenResume} showWatermark={!isPro} />
            </div>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          const ctx = getStorageContext();
          if (!ctx || !deleteTarget) return;
          try {
            await deleteApplicationDoc(ctx, deleteTarget.id);
            setApplications((prev) => prev.filter((a) => a.id !== deleteTarget.id));
            setDeleteTarget(null);
            addToast({ title: 'Application removed', variant: 'default' });
          } catch {
            addToast({ title: 'Could not delete application', variant: 'error' });
          }
        }}
        title="Delete tracked application?"
        description={`"${deleteTarget?.role} at ${deleteTarget?.company}" and any locked resume snapshot inside it will be permanently deleted.`}
        confirmLabel="Delete application"
        danger
      />
    </div>
  );
};
