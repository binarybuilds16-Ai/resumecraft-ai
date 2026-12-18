import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  FileText,
  Loader2,
  MessageSquare,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { Button, Card, Input, Textarea } from '../components/ui/Primitives';
import { AiConsentDialog } from '../modules/ai/AiConsentDialog';
import { invokeAiAction } from '../modules/ai/aiClient';
import { createClaimDoc } from '../services/dataService';
import { useAuthStore } from '../stores/useAuthStore';
import { useUiStore } from '../stores/useUiStore';
import { ClaimType, Confidence, createId } from '../types/resume';

interface ChatTurn {
  id: string;
  role: 'assistant' | 'user';
  text: string;
}

interface DraftClaim {
  id: string;
  type: ClaimType;
  title: string;
  subtitle: string;
  dateRange: string;
  details: string;
  sourceSnippet: string;
  confidence: Confidence;
  saved?: boolean;
}

interface SuggestedSkill {
  id: string;
  skill: string;
  reason: string;
  confidence: Confidence;
  decision?: 'accepted' | 'dismissed';
}

interface InterviewApiResponse {
  assistantMessage: string;
  missingInfoDetected: string[];
  draftClaims: Array<{
    type: ClaimType;
    title: string;
    subtitle?: string;
    dateRange?: string;
    details?: string;
    sourceSnippet?: string;
    confidence: Confidence;
  }>;
  suggestedSkills: Array<{
    skill: string;
    reason: string;
    confidence: Confidence;
  }>;
}

const STARTER_PROMPTS = [
  'I built a final-year college project and want to turn it into strong resume bullets.',
  'I completed an internship recently and want to describe what I actually contributed.',
  'I worked in a clinical or wet lab and need help structuring my research experience.',
  'I led a student club or volunteer event and want to frame the outcome honestly.',
];

const INITIAL_ASSISTANT_MESSAGE =
  'Tell me about one project, internship, lab experience, or role you want to capture for your resume. I will ask one clear follow-up question at a time to help uncover concrete STAR details—without inventing a single number or date.';

export const CareerInterviewPage: React.FC = () => {
  const { profile, getStorageContext, updateAccountProfile } = useAuthStore();
  const { addToast, aiQuota } = useUiStore();

  const [messages, setMessages] = useState<ChatTurn[]>([
    { id: 'intro', role: 'assistant', text: INITIAL_ASSISTANT_MESSAGE },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [missingGaps, setMissingGaps] = useState<string[]>([]);
  const [draftClaims, setDraftClaims] = useState<DraftClaim[]>([]);
  const [suggestedSkills, setSuggestedSkills] = useState<SuggestedSkill[]>([]);
  const [savedCount, setSavedCount] = useState(0);

  const [consentOpen, setConsentOpen] = useState(false);
  const pendingMessageRef = useRef<string | null>(null);

  const sendTurn = async (userText: string) => {
    const trimmed = userText.trim();
    if (!trimmed || loading) return;

    if (!profile?.aiConsent) {
      pendingMessageRef.current = trimmed;
      setConsentOpen(true);
      return;
    }

    const userTurn: ChatTurn = { id: createId('msg'), role: 'user', text: trimmed };
    const nextHistory = [...messages, userTurn];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    const transcript = nextHistory
      .map((m) => `${m.role === 'user' ? 'Candidate' : 'Interviewer'}: ${m.text}`)
      .join('\n\n');

    try {
      const res = await invokeAiAction<InterviewApiResponse>({
        action: 'careerInterview',
        text: transcript,
        context: { goal: profile?.goal || 'fresher' },
      });

      if (!res.ok || !res.result) {
        addToast({
          title: 'Interview step failed',
          description: res.message || 'Please try again.',
          variant: 'error',
        });
        return;
      }

      setMessages((prev) => [
        ...prev,
        { id: createId('msg'), role: 'assistant', text: res.result!.assistantMessage },
      ]);
      setMissingGaps(res.result.missingInfoDetected || []);

      if (res.result.draftClaims?.length) {
        setDraftClaims((prev) => {
          const existingTitles = new Set(prev.map((c) => c.title.toLowerCase()));
          const incoming: DraftClaim[] = res.result!.draftClaims
            .filter((c) => !existingTitles.has(c.title.toLowerCase()))
            .map((c) => ({
              id: createId('draft'),
              type: c.type,
              title: c.title,
              subtitle: c.subtitle || '',
              dateRange: c.dateRange || '',
              details: c.details || '',
              sourceSnippet: c.sourceSnippet || trimmed.slice(0, 240),
              confidence: c.confidence || 'medium',
            }));
          return [...incoming, ...prev];
        });
      }

      if (res.result.suggestedSkills?.length) {
        setSuggestedSkills((prev) => {
          const existing = new Set(prev.map((s) => s.skill.toLowerCase()));
          const incoming: SuggestedSkill[] = res.result!.suggestedSkills
            .filter((s) => !existing.has(s.skill.toLowerCase()))
            .map((s) => ({
              id: createId('sk'),
              skill: s.skill,
              reason: s.reason,
              confidence: s.confidence || 'medium',
            }));
          return [...incoming, ...prev];
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSaveClaim = async (claim: DraftClaim) => {
    const ctx = getStorageContext();
    if (!ctx) return;
    try {
      await createClaimDoc(ctx, {
        id: createId('clm'),
        ownerId: ctx.uid,
        type: claim.type,
        title: claim.title,
        subtitle: claim.subtitle || undefined,
        dateRange: claim.dateRange || undefined,
        details: claim.details || undefined,
        sourceName: 'Career Discovery Interview',
        sourceSnippet: claim.sourceSnippet || undefined,
        origin: 'user_stated',
        confidence: claim.confidence,
        status: 'confirmed',
        linkedClaimIds: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      setDraftClaims((prev) => prev.map((c) => (c.id === claim.id ? { ...c, saved: true } : c)));
      setSavedCount((n) => n + 1);
      addToast({ title: `Saved "${claim.title}" to your career history`, variant: 'success' });
    } catch {
      addToast({ title: 'Could not save claim', variant: 'error' });
    }
  };

  const handleAcceptSkill = async (item: SuggestedSkill) => {
    const ctx = getStorageContext();
    if (!ctx) return;
    try {
      await createClaimDoc(ctx, {
        id: createId('clm'),
        ownerId: ctx.uid,
        type: 'skill',
        title: item.skill,
        details: item.reason,
        sourceName: 'Career Interview (Opt-in Skill)',
        sourceSnippet: item.reason,
        origin: 'ai_suggested',
        confidence: item.confidence,
        status: 'confirmed',
        linkedClaimIds: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      setSuggestedSkills((prev) =>
        prev.map((s) => (s.id === item.id ? { ...s, decision: 'accepted' } : s))
      );
      setSavedCount((n) => n + 1);
      addToast({ title: `Added skill "${item.skill}" to your career history`, variant: 'success' });
    } catch {
      addToast({ title: 'Could not save skill', variant: 'error' });
    }
  };

  const handleReset = () => {
    setMessages([{ id: 'intro', role: 'assistant', text: INITIAL_ASSISTANT_MESSAGE }]);
    setMissingGaps([]);
    setDraftClaims([]);
    setSuggestedSkills([]);
    setInput('');
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.06em] text-[var(--accent)] uppercase">
            My Career · Achievement Discovery
          </p>
          <h1 className="mt-1 font-display text-3xl font-normal text-[var(--ink)]">
            Career Interview
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Answer one focused question at a time to turn raw projects or internships into verified STAR claims.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {aiQuota && (
            <span className="font-mono text-xs text-[var(--muted)]">
              AI today: {aiQuota.used}/{aiQuota.limit}
            </span>
          )}
          <Button variant="secondary" size="sm" onClick={handleReset}>
            <RotateCcw className="h-4 w-4" />
            New topic
          </Button>
          <Link to="/app">
            <Button variant="accent" size="sm">
              <FileText className="h-4 w-4" />
              Resumes {savedCount > 0 ? `(+${savedCount} saved)` : ''}
            </Button>
          </Link>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        {/* Left: Chat Interview Stream */}
        <div className="flex flex-col lg:col-span-7">
          <Card className="flex h-[560px] flex-col overflow-hidden">
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {messages.map((turn) => (
                <div
                  key={turn.id}
                  className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      turn.role === 'user'
                        ? 'bg-[var(--ink)] text-[var(--bg)]'
                        : 'border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]'
                    }`}
                  >
                    <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold opacity-70">
                      {turn.role === 'assistant' ? (
                        <>
                          <MessageSquare className="h-3 w-3" />
                          <span>Interviewer</span>
                        </>
                      ) : (
                        <span>You</span>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap">{turn.text}</p>
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex justify-start">
                  <div className="flex items-center gap-2 rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-4 py-3 text-sm text-[var(--muted)]">
                    <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
                    <span>Reviewing your answer and structuring claims...</span>
                  </div>
                </div>
              )}

              {/* Quick starters when fresh */}
              {messages.length === 1 && !loading && (
                <div className="pt-2">
                  <div className="mb-2 text-xs font-medium text-[var(--muted)]">
                    Or pick a starting point:
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendTurn(prompt)}
                        className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-left text-xs text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/30"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendTurn(input);
              }}
              className="border-t border-[var(--line)] bg-[var(--surface)] p-3.5"
            >
              <div className="flex items-end gap-2">
                <Textarea
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendTurn(input);
                    }
                  }}
                  placeholder="Share what you worked on, tools you used, dates, or verified outcomes..."
                  className="min-h-[48px] resize-none"
                />
                <Button type="submit" disabled={loading || !input.trim()} className="shrink-0">
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">Send</span>
                </Button>
              </div>
            </form>
          </Card>

          {/* Detected missing gaps */}
          {missingGaps.length > 0 && (
            <Card className="mt-4 border-[#B45309]/30 bg-[var(--warn-soft)]/40 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--warn)]">
                <AlertCircle className="h-4 w-4" />
                <span>Missing details detected (answer in chat if you have them)</span>
              </div>
              <ul className="mt-2 space-y-1 text-xs text-[var(--ink)]">
                {missingGaps.map((g, i) => (
                  <li key={i}>• {g}</li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        {/* Right: Draft STAR Claims & Opt-in Suggested Skills */}
        <div className="space-y-5 lg:col-span-5">
          <Card className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-medium text-[var(--ink)]">
                Draft STAR claims ({draftClaims.length})
              </h2>
              <span className="text-xs text-[var(--muted)]">Review before saving</span>
            </div>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Nothing is saved to your career history until you review, edit if needed, and confirm.
            </p>

            {draftClaims.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-[var(--line)] p-6 text-center text-xs text-[var(--muted)]">
                As you answer questions on the left, structured experience, project, or achievement drafts will appear here.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {draftClaims.map((claim) => (
                  <div
                    key={claim.id}
                    className={`rounded-2xl border p-3.5 ${
                      claim.saved
                        ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)]/25'
                        : 'border-[var(--line)] bg-[var(--bg)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono text-[var(--accent)] uppercase">{claim.type}</span>
                      <span className="font-mono text-[var(--muted)]">
                        Confidence: {claim.confidence}
                      </span>
                    </div>

                    {claim.saved ? (
                      <div className="mt-2">
                        <div className="text-sm font-medium text-[var(--ink)]">{claim.title}</div>
                        <p className="mt-1 text-xs text-[var(--muted)]">{claim.details}</p>
                        <div className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)]">
                          <Check className="h-3.5 w-3.5" />
                          Saved to profile
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 space-y-2">
                        <Input
                          value={claim.title}
                          onChange={(e) =>
                            setDraftClaims((prev) =>
                              prev.map((c) => (c.id === claim.id ? { ...c, title: e.target.value } : c))
                            )
                          }
                          placeholder="Claim title"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <Input
                            value={claim.subtitle}
                            onChange={(e) =>
                              setDraftClaims((prev) =>
                                prev.map((c) =>
                                  c.id === claim.id ? { ...c, subtitle: e.target.value } : c
                                )
                              )
                            }
                            placeholder="Organisation / Context"
                          />
                          <Input
                            value={claim.dateRange}
                            onChange={(e) =>
                              setDraftClaims((prev) =>
                                prev.map((c) =>
                                  c.id === claim.id ? { ...c, dateRange: e.target.value } : c
                                )
                              )
                            }
                            placeholder="Dates (optional)"
                          />
                        </div>
                        <Textarea
                          rows={3}
                          value={claim.details}
                          onChange={(e) =>
                            setDraftClaims((prev) =>
                              prev.map((c) =>
                                c.id === claim.id ? { ...c, details: e.target.value } : c
                              )
                            )
                          }
                          placeholder="STAR details"
                        />
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setDraftClaims((prev) => prev.filter((c) => c.id !== claim.id))
                            }
                          >
                            Discard
                          </Button>
                          <Button
                            size="sm"
                            variant="accent"
                            onClick={() => void handleSaveClaim(claim)}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Confirm & save
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Opt-in Suggested Skills */}
          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--accent)]" />
              <h2 className="font-display text-lg font-medium text-[var(--ink)]">
                Opt-in skill suggestions
              </h2>
            </div>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Inferred skills never enter your profile silently. Accept only skills you genuinely have.
            </p>

            {suggestedSkills.length === 0 ? (
              <p className="mt-4 text-xs text-[var(--muted)]">
                No suggested skills yet. Mention the tools, lab protocols, or frameworks you used during the interview.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5">
                {suggestedSkills.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-medium text-[var(--ink)]">{item.skill}</div>
                        <div className="mt-0.5 text-xs text-[var(--muted)]">{item.reason}</div>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-[var(--muted)] uppercase">
                        {item.confidence}
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center justify-end gap-2">
                      {item.decision === 'accepted' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)]">
                          <Check className="h-3.5 w-3.5" />
                          Added to profile
                        </span>
                      ) : item.decision === 'dismissed' ? (
                        <span className="text-xs text-[var(--muted)]">Dismissed</span>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setSuggestedSkills((prev) =>
                                prev.map((s) =>
                                  s.id === item.id ? { ...s, decision: 'dismissed' } : s
                                )
                              )
                            }
                          >
                            <X className="h-3.5 w-3.5" />
                            Dismiss
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => void handleAcceptSkill(item)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Accept skill
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <AiConsentDialog
        open={consentOpen}
        onClose={() => {
          setConsentOpen(false);
          pendingMessageRef.current = null;
        }}
        onConsent={async () => {
          await updateAccountProfile({ aiConsent: true });
          setConsentOpen(false);
          const pending = pendingMessageRef.current;
          pendingMessageRef.current = null;
          if (pending) {
            void sendTurn(pending);
          }
        }}
      />
    </div>
  );
};
