import React, { useState } from 'react';
import { Check, Loader2, Plus, RotateCcw, Sparkles, Trash2, X } from 'lucide-react';
import { Button, Textarea } from '../../components/ui/Primitives';
import { useAuthStore } from '../../stores/useAuthStore';
import { useUiStore } from '../../stores/useUiStore';
import { Bullet, createId } from '../../types/resume';
import { invokeAiAction } from '../ai/aiClient';
import { AiConsentDialog } from '../ai/AiConsentDialog';

interface BulletEditorListProps {
  bullets: Bullet[];
  onChange: (next: Bullet[]) => void;
  context?: { role?: string; org?: string };
  placeholder?: string;
}

interface PendingSuggestion {
  bulletId: string;
  actionLabel: string;
  suggestedText: string;
  questions: string[];
  guardrailWarning?: string;
}

const WEAK_OPENER_FIXES: Array<{ pattern: RegExp; verbs: string[] }> = [
  { pattern: /^(helped(?:\s+with|\s+to)?|assisted(?:\s+with|\s+in)?)\s+/i, verbs: ['Supported', 'Accelerated', 'Delivered'] },
  { pattern: /^(worked\s+on|worked\s+with)\s+/i, verbs: ['Built', 'Engineered', 'Collaborated on'] },
  { pattern: /^(responsible\s+for|tasked\s+with|handled)\s+/i, verbs: ['Led', 'Managed', 'Owned'] },
  { pattern: /^(made|created|did)\s+/i, verbs: ['Built', 'Designed', 'Implemented'] },
  { pattern: /^(used)\s+/i, verbs: ['Leveraged', 'Applied', 'Automated with'] },
];

function detectWeakOpener(text: string): { match: RegExpMatchArray; verbs: string[] } | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  for (const rule of WEAK_OPENER_FIXES) {
    const match = trimmed.match(rule.pattern);
    if (match) return { match, verbs: rule.verbs };
  }
  return null;
}

export const BulletEditorList: React.FC<BulletEditorListProps> = ({
  bullets,
  onChange,
  context,
  placeholder = 'Describe an action and measurable result (e.g. Built a React booking tool used by 1,200 students)...',
}) => {
  const { profile, updateAccountProfile } = useAuthStore();
  const { addToast, trackEvent } = useUiStore();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<PendingSuggestion | null>(null);
  const [consentPending, setConsentPending] = useState<{
    bullet: Bullet;
    action: 'improveBullet' | 'shortenBullet' | 'fixGrammar';
  } | null>(null);

  const runAiAction = async (
    bullet: Bullet,
    action: 'improveBullet' | 'shortenBullet' | 'fixGrammar'
  ) => {
    if (!bullet.text.trim()) {
      addToast({ title: 'Enter bullet text first', variant: 'warning' });
      return;
    }
    if (!profile?.aiConsent) {
      setConsentPending({ bullet, action });
      return;
    }

    setBusyId(`${bullet.id}_${action}`);
    setSuggestion(null);

    const res = await invokeAiAction<{ text: string; questions: string[] }>({
      action,
      text: bullet.text,
      context,
      cancelKey: `bullet_${bullet.id}`,
    });

    setBusyId(null);

    if (!res.ok || !res.result) {
      if (res.code !== 'ABORTED') {
        addToast({
          title: res.code === 'QUOTA_EXCEEDED' ? 'Daily AI limit reached' : 'AI action failed',
          description: res.message,
          variant: 'error',
        });
      }
      return;
    }

    const labels = {
      improveBullet: 'Improved wording',
      shortenBullet: 'Shortened wording',
      fixGrammar: 'Grammar & tense fix',
    };

    setSuggestion({
      bulletId: bullet.id,
      actionLabel: labels[action],
      suggestedText: res.result.text,
      questions: res.result.questions || [],
      guardrailWarning: res.guardrailWarning,
    });
  };

  const acceptSuggestion = () => {
    if (!suggestion) return;
    onChange(
      bullets.map((b) =>
        b.id === suggestion.bulletId
          ? {
              ...b,
              original: b.original || b.text,
              text: suggestion.suggestedText,
              aiEdited: true,
            }
          : b
      )
    );
    trackEvent('ai_action_accepted', { type: suggestion.actionLabel });
    setSuggestion(null);
  };

  const rejectSuggestion = () => {
    if (suggestion) {
      trackEvent('ai_action_rejected', { type: suggestion.actionLabel });
    }
    setSuggestion(null);
  };

  const revertBullet = (bulletId: string) => {
    onChange(
      bullets.map((b) =>
        b.id === bulletId && b.original
          ? { ...b, text: b.original, original: undefined, aiEdited: false }
          : b
      )
    );
    addToast({ title: 'Reverted to original wording', variant: 'default' });
  };

  return (
    <div className="space-y-3">
      <AiConsentDialog
        open={Boolean(consentPending)}
        onClose={() => setConsentPending(null)}
        onConsent={async () => {
          await updateAccountProfile({ aiConsent: true });
          const next = consentPending;
          setConsentPending(null);
          if (next) void runAiAction(next.bullet, next.action);
        }}
      />

      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-[0.05em] text-[var(--muted)] uppercase">
          Bullet points
        </span>
        <button
          type="button"
          onClick={() => onChange([...bullets, { id: createId('bul'), text: '' }])}
          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
        >
          <Plus className="h-3.5 w-3.5" />
          Add bullet
        </button>
      </div>

      {bullets.length === 0 ? (
        <button
          type="button"
          onClick={() => onChange([{ id: createId('bul'), text: '' }])}
          className="w-full rounded-xl border border-dashed border-[var(--line-strong)] py-3 text-xs text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
        >
          + Add your first bullet point
        </button>
      ) : (
        <div className="space-y-3">
          {bullets.map((bullet) => {
            const isSuggesting = suggestion?.bulletId === bullet.id;
            return (
              <div
                key={bullet.id}
                className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3"
              >
                <div className="flex items-start gap-2">
                  <Textarea
                    rows={2}
                    value={bullet.text}
                    onChange={(e) =>
                      onChange(
                        bullets.map((b) => (b.id === bullet.id ? { ...b, text: e.target.value } : b))
                      )
                    }
                    placeholder={placeholder}
                    className="min-h-[60px] text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => onChange(bullets.filter((b) => b.id !== bullet.id))}
                    aria-label="Remove bullet"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* Inline AI actions */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ['improveBullet', 'Improve'],
                        ['shortenBullet', 'Shorten'],
                        ['fixGrammar', 'Fix grammar'],
                      ] as const
                    ).map(([act, label]) => {
                      const loading = busyId === `${bullet.id}_${act}`;
                      return (
                        <button
                          key={act}
                          type="button"
                          disabled={Boolean(busyId)}
                          onClick={() => void runAiAction(bullet, act)}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50"
                        >
                          {loading ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Sparkles className="h-3 w-3 text-[var(--accent)]" />
                          )}
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {bullet.original && (
                    <button
                      type="button"
                      onClick={() => revertBullet(bullet.id)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Revert to original
                    </button>
                  )}
                </div>

                {/* Instant Action Verb & Metric Check (zero-AI) */}
                {(() => {
                  const trimmed = bullet.text.trim();
                  if (trimmed.length < 8) return null;
                  const weak = detectWeakOpener(trimmed);
                  const lacksMetric = !/\d/.test(trimmed);
                  if (!weak && !lacksMetric) return null;
                  return (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[var(--line)]/60 pt-2 text-[11px] text-[var(--muted)]">
                      {weak && (
                        <>
                          <span className="font-medium text-[var(--ink)]">Stronger opener:</span>
                          {weak.verbs.map((verb) => (
                            <button
                              key={verb}
                              type="button"
                              onClick={() => {
                                const rest = trimmed.slice(weak.match[0].length);
                                const updated = `${verb} ${rest}`;
                                onChange(
                                  bullets.map((b) =>
                                    b.id === bullet.id ? { ...b, original: b.original || b.text, text: updated } : b
                                  )
                                );
                              }}
                              className="cursor-pointer rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-ink)] transition-colors hover:border-[var(--accent)]"
                            >
                              {verb}
                            </button>
                          ))}
                        </>
                      )}
                      {lacksMetric && (
                        <span className={weak ? 'sm:ml-auto' : ''}>
                          Tip: add a verified number (e.g., %, users, ms, or team size)
                        </span>
                      )}
                    </div>
                  );
                })()}

                {/* Reversible suggestion panel */}
                {isSuggesting && suggestion && (
                  <div className="mt-3 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--accent-ink)]">
                        {suggestion.actionLabel} (fact-checked)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button size="sm" variant="accent" onClick={acceptSuggestion} className="min-h-[30px] px-3 text-xs">
                          <Check className="h-3.5 w-3.5" />
                          Accept
                        </Button>
                        <Button size="sm" variant="secondary" onClick={rejectSuggestion} className="min-h-[30px] px-3 text-xs">
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                      </div>
                    </div>
                    <p className="mt-2 text-sm text-[var(--ink)]">{suggestion.suggestedText}</p>
                    {suggestion.guardrailWarning && (
                      <p className="mt-2 rounded-lg bg-[var(--warn-soft)] px-2.5 py-1.5 text-[var(--warn-ink)]">
                        {suggestion.guardrailWarning}
                      </p>
                    )}
                    {suggestion.questions.length > 0 && (
                      <div className="mt-2.5 border-t border-[var(--line)] pt-2">
                        <div className="font-medium text-[var(--muted)]">
                          Optional questions to add verified impact:
                        </div>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[var(--muted)]">
                          {suggestion.questions.map((q, idx) => (
                            <li key={idx}>{q}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
