import React, { useState } from 'react';
import { Check, Loader2, Sparkles, X } from 'lucide-react';
import { Button, Textarea } from '../../components/ui/Primitives';
import { useAuthStore } from '../../stores/useAuthStore';
import { useUiStore } from '../../stores/useUiStore';
import { Resume } from '../../types/resume';
import { invokeAiAction } from '../ai/aiClient';
import { AiConsentDialog } from '../ai/AiConsentDialog';
import { serializeResumePlainText } from '../health/healthEngine';

interface SummarySectionFormProps {
  resume: Resume;
  onUpdate: (updater: (prev: Resume) => Resume) => void;
}

export const SummarySectionForm: React.FC<SummarySectionFormProps> = ({ resume, onUpdate }) => {
  const { profile, updateAccountProfile } = useAuthStore();
  const { addToast, trackEvent } = useUiStore();
  const [summaryBusy, setSummaryBusy] = useState(false);
  const [summarySuggestion, setSummarySuggestion] = useState<{
    text: string;
    questions: string[];
  } | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);

  const runWriteSummary = async () => {
    const facts = serializeResumePlainText(resume);
    if (facts.length < 30) {
      addToast({
        title: 'Add a few experience, education, or project details first',
        description: 'ResumeCraft writes summaries strictly from your verified resume facts.',
        variant: 'warning',
      });
      return;
    }
    if (!profile?.aiConsent) {
      setConsentOpen(true);
      return;
    }

    setSummaryBusy(true);
    setSummarySuggestion(null);
    const res = await invokeAiAction<{ text: string; questions: string[] }>({
      action: 'writeSummary',
      text: facts,
      context: { goal: profile.goal },
      cancelKey: 'write_summary',
    });
    setSummaryBusy(false);

    if (!res.ok || !res.result) {
      if (res.code !== 'ABORTED') {
        addToast({ title: 'Could not draft summary', description: res.message, variant: 'error' });
      }
      return;
    }
    setSummarySuggestion({ text: res.result.text, questions: res.result.questions || [] });
  };

  return (
    <div className="space-y-4">
      <AiConsentDialog
        open={consentOpen}
        onClose={() => setConsentOpen(false)}
        onConsent={async () => {
          await updateAccountProfile({ aiConsent: true });
          setConsentOpen(false);
          void runWriteSummary();
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-medium text-[var(--muted)]">
          2–3 concise sentences grounded in your actual experience
        </label>
        <Button size="sm" variant="secondary" onClick={runWriteSummary} disabled={summaryBusy}>
          {summaryBusy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
          )}
          Draft summary with AI
        </Button>
      </div>

      <Textarea
        rows={5}
        value={resume.content.summary || ''}
        onChange={(e) =>
          onUpdate((prev) => {
            prev.content.summary = e.target.value;
            return prev;
          })
        }
        placeholder="Write a crisp summary of your degree, domain focus, and verified highlights..."
      />

      {summarySuggestion && (
        <div className="rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--accent-ink)]">
              Suggested summary (fact-checked)
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="accent"
                className="min-h-[32px] px-3 text-xs"
                onClick={() => {
                  onUpdate((prev) => {
                    prev.content.summary = summarySuggestion.text;
                    return prev;
                  });
                  trackEvent('ai_action_accepted', { type: 'writeSummary' });
                  setSummarySuggestion(null);
                }}
              >
                <Check className="h-3.5 w-3.5" />
                Accept
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className="min-h-[32px] px-3 text-xs"
                onClick={() => {
                  trackEvent('ai_action_rejected', { type: 'writeSummary' });
                  setSummarySuggestion(null);
                }}
              >
                <X className="h-3.5 w-3.5" />
                Reject
              </Button>
            </div>
          </div>
          <p className="mt-2.5 leading-relaxed text-[var(--ink)]">{summarySuggestion.text}</p>
          {summarySuggestion.questions.length > 0 && (
            <ul className="mt-3 list-disc space-y-1 border-t border-[var(--line)] pt-2.5 pl-4 text-xs text-[var(--muted)]">
              {summarySuggestion.questions.map((q, i) => (
                <li key={i}>{q}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
