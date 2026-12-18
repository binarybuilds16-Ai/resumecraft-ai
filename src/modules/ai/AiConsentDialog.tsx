import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { Button, Dialog } from '../../components/ui/Primitives';

interface AiConsentDialogProps {
  open: boolean;
  onClose: () => void;
  onConsent: () => void;
}

export const AiConsentDialog: React.FC<AiConsentDialogProps> = ({ open, onClose, onConsent }) => (
  <Dialog
    open={open}
    onClose={onClose}
    title="Allow AI processing for this workspace?"
    description="Before sending any resume wording or uploaded text to our server-side Gemini gateway, please review how we protect your information."
  >
    <div className="space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4 text-sm text-[var(--muted)]">
      <div className="flex items-start gap-2.5">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
        <span>
          <strong className="text-[var(--ink)]">Strictly factual:</strong> AI only rewords or structures text you provide and never invents metrics, dates, or employers.
        </span>
      </div>
      <div className="flex items-start gap-2.5">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
        <span>
          <strong className="text-[var(--ink)]">Always reversible:</strong> Suggestions are never auto-applied—you accept or reject every edit.
        </span>
      </div>
      <div className="flex items-start gap-2.5">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
        <span>
          <strong className="text-[var(--ink)]">Minimal retention:</strong> Text is processed server-side without logging PII and is never used to train models.
        </span>
      </div>
    </div>

    <div className="mt-6 flex justify-end gap-3">
      <Button variant="secondary" onClick={onClose}>
        Not now
      </Button>
      <Button variant="accent" onClick={onConsent}>
        I consent — continue
      </Button>
    </div>
  </Dialog>
);
