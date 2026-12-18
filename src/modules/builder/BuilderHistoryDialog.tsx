import React, { useState } from 'react';
import { Bookmark, GitCompare, Trash2 } from 'lucide-react';
import { Button, Card, Dialog, Input } from '../../components/ui/Primitives';
import { TEMPLATE_DEFINITIONS } from '../templates/templateConfig';
import { Resume, ResumeVersion } from '../../types/resume';

function extractAllBullets(resume: Resume): string[] {
  const lines: string[] = [];
  for (const exp of resume.content.experience) {
    for (const b of exp.bullets) {
      if (b.text.trim()) lines.push(`${exp.role || exp.org || 'Experience'}: ${b.text.trim()}`);
    }
  }
  for (const proj of resume.content.projects) {
    for (const b of proj.bullets) {
      if (b.text.trim()) lines.push(`${proj.name || 'Project'}: ${b.text.trim()}`);
    }
  }
  for (const intern of resume.content.internships) {
    for (const b of intern.bullets) {
      if (b.text.trim()) lines.push(`${intern.role || intern.org || 'Internship'}: ${b.text.trim()}`);
    }
  }
  for (const res of resume.content.research) {
    for (const b of res.bullets) {
      if (b.text.trim()) lines.push(`${res.role || res.org || 'Research'}: ${b.text.trim()}`);
    }
  }
  return lines;
}

function extractAllSkills(resume: Resume): string[] {
  return resume.content.skills.flatMap((g) => g.items.map((i) => i.trim()).filter(Boolean));
}

export function computeVersionDiff(current: Resume, snapshot: Resume) {
  const curBullets = extractAllBullets(current);
  const snapBullets = extractAllBullets(snapshot);
  const curBulletSet = new Set(curBullets);
  const snapBulletSet = new Set(snapBullets);

  const curSkills = extractAllSkills(current);
  const snapSkills = extractAllSkills(snapshot);
  const curSkillSet = new Set(curSkills.map((s) => s.toLowerCase()));
  const snapSkillSet = new Set(snapSkills.map((s) => s.toLowerCase()));

  return {
    templateChanged: current.templateId !== snapshot.templateId,
    summaryChanged: (current.content.summary || '').trim() !== (snapshot.content.summary || '').trim(),
    addedBullets: curBullets.filter((b) => !snapBulletSet.has(b)),
    removedBullets: snapBullets.filter((b) => !curBulletSet.has(b)),
    addedSkills: curSkills.filter((s) => !snapSkillSet.has(s.toLowerCase())),
    removedSkills: snapSkills.filter((s) => !curSkillSet.has(s.toLowerCase())),
  };
}

interface BuilderHistoryDialogProps {
  open: boolean;
  onClose: () => void;
  activeResume: Resume;
  versions: ResumeVersion[];
  onSaveSnapshot: (label: string) => Promise<void>;
  onRestoreVersion: (ver: ResumeVersion) => void;
  onDeleteVersion: (versionId: string) => Promise<void>;
}

export const BuilderHistoryDialog: React.FC<BuilderHistoryDialogProps> = ({
  open,
  onClose,
  activeResume,
  versions,
  onSaveSnapshot,
  onRestoreVersion,
  onDeleteVersion,
}) => {
  const [versionLabel, setVersionLabel] = useState('');
  const [compareVersion, setCompareVersion] = useState<ResumeVersion | null>(null);

  const handleClose = () => {
    setCompareVersion(null);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="Version history & comparison"
      description="Snapshots are saved automatically on export or anytime you bookmark a version (Ctrl+S). Compare any snapshot against your current draft."
      maxWidthClass="max-w-2xl"
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await onSaveSnapshot(versionLabel.trim() || 'Manual snapshot');
          setVersionLabel('');
        }}
        className="flex gap-2"
      >
        <Input
          value={versionLabel}
          onChange={(e) => setVersionLabel(e.target.value)}
          placeholder="Label this snapshot (e.g. Before clinical tailoring)"
        />
        <Button type="submit" size="sm">
          <Bookmark className="h-4 w-4" />
          Save
        </Button>
      </form>

      <div className="mt-5 max-h-60 space-y-2.5 overflow-y-auto">
        {versions.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--muted)]">
            No snapshots yet. Save a version above or export your resume to create one.
          </p>
        ) : (
          versions.map((ver) => {
            const comparing = compareVersion?.id === ver.id;
            return (
              <Card
                key={ver.id}
                className={`flex flex-wrap items-center justify-between gap-3 p-3.5 ${
                  comparing ? 'border-[var(--accent)] bg-[var(--accent-soft)]/25' : ''
                }`}
              >
                <div>
                  <div className="text-sm font-medium text-[var(--ink)]">{ver.label}</div>
                  <div className="font-mono text-xs text-[var(--muted)]">
                    {new Date(ver.createdAt).toLocaleString()} ·{' '}
                    {TEMPLATE_DEFINITIONS[ver.snapshot.templateId]?.name || ver.snapshot.templateId}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant={comparing ? 'accent' : 'ghost'}
                    onClick={() => setCompareVersion(comparing ? null : ver)}
                  >
                    <GitCompare className="h-3.5 w-3.5" />
                    {comparing ? 'Hide diff' : 'Compare'}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      onRestoreVersion(ver);
                      handleClose();
                    }}
                  >
                    Restore
                  </Button>
                  <button
                    type="button"
                    aria-label={`Delete snapshot ${ver.label}`}
                    title="Delete snapshot"
                    onClick={() => {
                      if (compareVersion?.id === ver.id) setCompareVersion(null);
                      void onDeleteVersion(ver.id);
                    }}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </Card>
            );
          })
        )}
      </div>

      {compareVersion &&
        (() => {
          const diff = computeVersionDiff(activeResume, compareVersion.snapshot);
          const hasAnyChanges =
            diff.templateChanged ||
            diff.summaryChanged ||
            diff.addedBullets.length > 0 ||
            diff.removedBullets.length > 0 ||
            diff.addedSkills.length > 0 ||
            diff.removedSkills.length > 0;

          return (
            <div className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-2.5">
                <div className="text-xs font-semibold tracking-[0.04em] text-[var(--ink)] uppercase">
                  Diff: Current draft vs. "{compareVersion.label}"
                </div>
                <span className="font-mono text-[11px] text-[var(--muted)]">
                  +{diff.addedBullets.length} / -{diff.removedBullets.length} bullets
                </span>
              </div>

              {!hasAnyChanges ? (
                <p className="mt-3 text-sm text-[var(--muted)]">
                  No differences in template, summary, bullets, or skills between your current draft and this snapshot.
                </p>
              ) : (
                <div className="mt-3 max-h-64 space-y-4 overflow-y-auto text-xs">
                  {diff.templateChanged && (
                    <div>
                      <div className="font-semibold text-[var(--ink)]">Template changed</div>
                      <div className="mt-1 flex flex-wrap gap-2">
                        <span className="rounded bg-[var(--danger-soft)] px-2 py-0.5 text-[var(--danger)] line-through">
                          {TEMPLATE_DEFINITIONS[compareVersion.snapshot.templateId]?.name ||
                            compareVersion.snapshot.templateId}
                        </span>
                        <span className="rounded bg-[var(--accent-soft)] px-2 py-0.5 text-[var(--accent-ink)]">
                          {TEMPLATE_DEFINITIONS[activeResume.templateId]?.name || activeResume.templateId}
                        </span>
                      </div>
                    </div>
                  )}

                  {diff.summaryChanged && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2.5">
                        <div className="font-semibold text-[var(--muted)]">Snapshot summary</div>
                        <p className="mt-1 leading-relaxed text-[var(--muted)]">
                          {compareVersion.snapshot.content.summary || '(empty)'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--surface)] p-2.5">
                        <div className="font-semibold text-[var(--accent-ink)]">Current summary</div>
                        <p className="mt-1 leading-relaxed text-[var(--ink)]">
                          {activeResume.content.summary || '(empty)'}
                        </p>
                      </div>
                    </div>
                  )}

                  {(diff.addedSkills.length > 0 || diff.removedSkills.length > 0) && (
                    <div>
                      <div className="font-semibold text-[var(--ink)]">Skills changes</div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {diff.addedSkills.map((sk) => (
                          <span
                            key={`add-${sk}`}
                            className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 font-medium text-[var(--accent-ink)]"
                          >
                            + {sk}
                          </span>
                        ))}
                        {diff.removedSkills.map((sk) => (
                          <span
                            key={`rem-${sk}`}
                            className="rounded-md bg-[var(--danger-soft)] px-2 py-0.5 text-[var(--danger)] line-through"
                          >
                            - {sk}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {(diff.addedBullets.length > 0 || diff.removedBullets.length > 0) && (
                    <div className="space-y-1.5">
                      <div className="font-semibold text-[var(--ink)]">Bullet changes</div>
                      {diff.addedBullets.map((b, i) => (
                        <div
                          key={`ab-${i}`}
                          className="rounded-lg bg-[var(--accent-soft)]/70 px-2.5 py-1.5 text-[var(--accent-ink)]"
                        >
                          + {b}
                        </div>
                      ))}
                      {diff.removedBullets.map((b, i) => (
                        <div
                          key={`rb-${i}`}
                          className="rounded-lg bg-[var(--danger-soft)] px-2.5 py-1.5 text-[var(--danger)] line-through"
                        >
                          - {b}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}
    </Dialog>
  );
};
