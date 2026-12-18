import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Compass,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import { Button, Card, EmptyState, Input, Select, StatusChip, Textarea } from '../components/ui/Primitives';
import { AiConsentDialog } from '../modules/ai/AiConsentDialog';
import { invokeAiAction } from '../modules/ai/aiClient';
import { serializeResumePlainText } from '../modules/health/healthEngine';
import { useAuthStore } from '../stores/useAuthStore';
import { useResumeStore } from '../stores/useResumeStore';
import { useUiStore } from '../stores/useUiStore';

interface CareerRoadmapResult {
  targetRole: string;
  verifiedStrengths: string[];
  prioritizedGaps: Array<{
    skill: string;
    priority: 'core' | 'recommended';
    why: string;
  }>;
  roadmap306090: Array<{
    phase: string;
    focus: string;
    actions: string[];
    portfolioDeliverable: string;
  }>;
  groundedDisclaimer: string;
}

interface MockFeedback {
  clarityNote: string;
  starCheck: string;
  missingDetail: string;
  suggestedRefinement: string;
}

interface MockInterviewResult {
  feedback?: MockFeedback;
  nextQuestion: string;
  questionFocus: string;
  roundComplete: boolean;
}

interface MockTurn {
  question: string;
  focus: string;
  answer?: string;
  feedback?: MockFeedback;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const ROUNDS: Array<{ id: 'behavioral' | 'technical' | 'domain'; title: string; subtitle: string }> = [
  {
    id: 'behavioral',
    title: 'Behavioral (STAR)',
    subtitle: 'Ownership, teamwork, conflict resolution, and verified past decisions',
  },
  {
    id: 'technical',
    title: 'Technical Depth',
    subtitle: 'Hands-on execution, tools, trade-offs, and debugging from your projects',
  },
  {
    id: 'domain',
    title: 'Domain Specialist',
    subtitle: 'Clinical, regulatory, software, or academic methodology rigor',
  },
];

export const RoadmapInterviewPage: React.FC = () => {
  const { profile, getStorageContext, updateAccountProfile } = useAuthStore();
  const { resumes, loadResumes } = useResumeStore();
  const { addToast, aiQuota } = useUiStore();

  const [tab, setTab] = useState<'roadmap' | 'mock'>('roadmap');
  const [selectedResumeId, setSelectedResumeId] = useState('');

  // Roadmap state
  const [targetRole, setTargetRole] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [roadmapLoading, setRoadmapLoading] = useState(false);
  const [roadmapResult, setRoadmapResult] = useState<CareerRoadmapResult | null>(null);

  // Mock interview state
  const [round, setRound] = useState<'behavioral' | 'technical' | 'domain'>('behavioral');
  const [mockRole, setMockRole] = useState('');
  const [mockTurns, setMockTurns] = useState<MockTurn[]>([]);
  const [mockAnswer, setMockAnswer] = useState('');
  const [mockLoading, setMockLoading] = useState(false);
  const [roundComplete, setRoundComplete] = useState(false);

  // Optional browser voice dictation (Web Speech API)
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);

  // Consent dialog
  const [consentOpen, setConsentOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<'roadmap' | 'mockStart' | 'mockReply' | null>(null);

  useEffect(() => {
    const ctx = getStorageContext();
    if (!ctx) return;
    if (resumes.length === 0) void loadResumes(ctx);
  }, [getStorageContext, loadResumes, resumes.length]);

  useEffect(() => {
    if (!selectedResumeId && resumes.length > 0) {
      setSelectedResumeId(resumes[0].id);
    }
  }, [resumes, selectedResumeId]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const activeResume = useMemo(
    () => resumes.find((r) => r.id === selectedResumeId) || resumes[0] || null,
    [resumes, selectedResumeId]
  );

  const toggleVoiceInput = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      addToast({
        title: 'Voice input unavailable',
        description: 'Your browser does not expose Web Speech dictation. Type your response below.',
        variant: 'default',
      });
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = 'en-US';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (event) => {
        const additions: string[] = [];
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            additions.push(event.results[i][0].transcript.trim());
          }
        }
        if (additions.length > 0) {
          setMockAnswer((prev) => `${prev ? `${prev} ` : ''}${additions.join(' ')}`);
        }
      };
      rec.onerror = () => {
        setIsListening(false);
      };
      rec.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      addToast({ title: 'Could not start microphone dictation', variant: 'error' });
    }
  };

  const runRoadmap = async () => {
    if (!activeResume) return;
    if (!targetRole.trim()) {
      addToast({ title: 'Enter a target role first', variant: 'warning' });
      return;
    }
    if (!profile?.aiConsent) {
      setPendingAction('roadmap');
      setConsentOpen(true);
      return;
    }

    setRoadmapLoading(true);
    try {
      const res = await invokeAiAction<CareerRoadmapResult>({
        action: 'careerRoadmap',
        text: serializeResumePlainText(activeResume),
        context: {
          role: targetRole.trim(),
          jobDescription: jobDescription.trim() || undefined,
        },
        cancelKey: 'career_roadmap',
      });
      if (!res.ok || !res.result) {
        addToast({
          title: 'Could not generate roadmap',
          description: res.message || 'Please try again.',
          variant: 'error',
        });
        return;
      }
      setRoadmapResult(res.result);
    } finally {
      setRoadmapLoading(false);
    }
  };

  const startMockInterview = async () => {
    if (!activeResume) return;
    if (!profile?.aiConsent) {
      setPendingAction('mockStart');
      setConsentOpen(true);
      return;
    }

    setMockLoading(true);
    setRoundComplete(false);
    try {
      const resumeText = serializeResumePlainText(activeResume);
      const res = await invokeAiAction<MockInterviewResult>({
        action: 'mockInterview',
        text: `CANDIDATE RESUME:\n${resumeText}\n\nTRANSCRIPT:\n(Session starting now. Ask opening question #1.)`,
        context: {
          round,
          role: mockRole.trim() || activeResume.content.personal.headline || activeResume.title || 'Early-career candidate',
        },
        cancelKey: 'mock_interview',
      });
      if (!res.ok || !res.result) {
        addToast({
          title: 'Could not start mock interview',
          description: res.message || 'Please try again.',
          variant: 'error',
        });
        return;
      }
      setMockTurns([
        {
          question: res.result.nextQuestion,
          focus: res.result.questionFocus,
        },
      ]);
      setMockAnswer('');
    } finally {
      setMockLoading(false);
    }
  };

  const submitMockAnswer = async () => {
    if (!activeResume || mockTurns.length === 0) return;
    const trimmed = mockAnswer.trim();
    if (trimmed.length < 12) {
      addToast({ title: 'Write a slightly fuller answer (at least a sentence)', variant: 'warning' });
      return;
    }
    if (!profile?.aiConsent) {
      setPendingAction('mockReply');
      setConsentOpen(true);
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    }

    setMockLoading(true);
    try {
      const updatedTurns = mockTurns.map((t, idx) =>
        idx === mockTurns.length - 1 ? { ...t, answer: trimmed } : t
      );
      const transcriptText = updatedTurns
        .map(
          (t, idx) =>
            `Q${idx + 1} (${t.focus}): ${t.question}\nCandidate Answer: ${t.answer || ''}`
        )
        .join('\n\n');

      const resumeText = serializeResumePlainText(activeResume);
      const res = await invokeAiAction<MockInterviewResult>({
        action: 'mockInterview',
        text: `CANDIDATE RESUME:\n${resumeText}\n\nTRANSCRIPT:\n${transcriptText}`,
        context: {
          round,
          role: mockRole.trim() || activeResume.content.personal.headline || activeResume.title || 'Early-career candidate',
        },
        cancelKey: 'mock_interview',
      });

      if (!res.ok || !res.result) {
        addToast({
          title: 'Could not evaluate answer',
          description: res.message || 'Please try again.',
          variant: 'error',
        });
        return;
      }

      const withFeedback = updatedTurns.map((t, idx) =>
        idx === updatedTurns.length - 1 ? { ...t, feedback: res.result?.feedback } : t
      );

      if (res.result.roundComplete) {
        setMockTurns(withFeedback);
        setRoundComplete(true);
      } else {
        setMockTurns([
          ...withFeedback,
          {
            question: res.result.nextQuestion,
            focus: res.result.questionFocus,
          },
        ]);
      }
      setMockAnswer('');
    } finally {
      setMockLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <AiConsentDialog
        open={consentOpen}
        onClose={() => {
          setConsentOpen(false);
          setPendingAction(null);
        }}
        onConsent={async () => {
          await updateAccountProfile({ aiConsent: true });
          const next = pendingAction;
          setConsentOpen(false);
          setPendingAction(null);
          if (next === 'roadmap') void runRoadmap();
          if (next === 'mockStart') void startMockInterview();
          if (next === 'mockReply') void submitMockAnswer();
        }}
      />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-[var(--ink)]">
            Career Roadmap & Mock Interview
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Map honest skill gaps into a 30/60/90-day learning plan and rehearse grounded STAR interview answers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {resumes.length > 0 && (
            <div className="w-60">
              <Select
                aria-label="Select resume"
                value={selectedResumeId}
                onChange={(e) => setSelectedResumeId(e.target.value)}
              >
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </Select>
            </div>
          )}
          {aiQuota && (
            <StatusChip tone="neutral" label={`${aiQuota.used}/${aiQuota.limit} AI today`} />
          )}
        </div>
      </div>

      {/* Mode tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
        <button
          type="button"
          onClick={() => setTab('roadmap')}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'roadmap'
              ? 'bg-[var(--ink)] text-[var(--bg)]'
              : 'text-[var(--muted)] hover:bg-[var(--neutral-soft)] hover:text-[var(--ink)]'
          }`}
        >
          <Compass className="h-4 w-4" />
          Career Gap Analyzer & Roadmap
        </button>
        <button
          type="button"
          onClick={() => setTab('mock')}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'mock'
              ? 'bg-[var(--ink)] text-[var(--bg)]'
              : 'text-[var(--muted)] hover:bg-[var(--neutral-soft)] hover:text-[var(--ink)]'
          }`}
        >
          <MessageSquare className="h-4 w-4" />
          Mock Interview Practice
        </button>
      </div>

      {!activeResume ? (
        <div className="mt-8">
          <EmptyState
            icon={<Target className="h-5 w-5" />}
            title="Create or import a resume first"
            description="Your roadmap and mock interview questions are grounded directly in your real resume."
            action={
              <Link to="/app">
                <Button>Go to Dashboard</Button>
              </Link>
            }
          />
        </div>
      ) : tab === 'roadmap' ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <Card className="p-6 lg:col-span-5">
            <h2 className="font-display text-xl font-medium text-[var(--ink)]">
              Target destination
            </h2>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Compare your verified background against your next target role to spot genuine learning priorities.
            </p>

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--muted)]">
                  Target role *
                </label>
                <Input
                  placeholder="e.g., Clinical Research Associate, Backend Engineer, Regulatory Affairs Associate"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--muted)]">
                  Optional sample job description
                </label>
                <Textarea
                  rows={6}
                  placeholder="Paste a role description to make the 30/60/90-day skill gap analysis even more specific..."
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                />
              </div>

              <Button
                className="w-full"
                onClick={() => void runRoadmap()}
                disabled={roadmapLoading}
              >
                {roadmapLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analyzing gaps & building roadmap...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Generate 30/60/90-day roadmap
                  </>
                )}
              </Button>
            </div>
          </Card>

          <div className="space-y-4 lg:col-span-7">
            {!roadmapResult ? (
              <Card className="p-10 text-center">
                <Compass className="mx-auto h-7 w-7 text-[var(--accent)]" />
                <h3 className="mt-3 font-display text-xl font-medium text-[var(--ink)]">
                  Honest growth, zero resume padding
                </h3>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--muted)]">
                  Enter a target role on the left to see which strengths are already backed by your resume and a concrete 90-day plan to close real gaps with portfolio evidence.
                </p>
              </Card>
            ) : (
              <>
                <Card className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-xl font-medium text-[var(--ink)]">
                      Path to {roadmapResult.targetRole}
                    </h3>
                    <StatusChip tone="pass" label="Grounded in your resume" />
                  </div>

                  <div className="mt-4">
                    <div className="text-xs font-semibold tracking-[0.06em] text-[var(--accent-ink)] uppercase">
                      Verified strengths you already have
                    </div>
                    <ul className="mt-2 space-y-1.5 text-sm text-[var(--ink)]">
                      {roadmapResult.verifiedStrengths.map((s, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-5 border-t border-[var(--line)] pt-4">
                    <div className="text-xs font-semibold tracking-[0.06em] text-[var(--warn-ink)] uppercase">
                      Prioritized skill gaps to build (never auto-added)
                    </div>
                    <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                      {roadmapResult.prioritizedGaps.map((gap, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium text-[var(--ink)]">{gap.skill}</span>
                            <StatusChip
                              tone={gap.priority === 'core' ? 'review' : 'neutral'}
                              label={gap.priority}
                            />
                          </div>
                          <p className="mt-1 text-xs text-[var(--muted)]">{gap.why}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </Card>

                <div className="space-y-3">
                  {roadmapResult.roadmap306090.map((phase, idx) => (
                    <Card key={idx} className="p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-[var(--accent)] uppercase">
                          {phase.phase}
                        </span>
                        <span className="text-sm font-medium text-[var(--ink)]">{phase.focus}</span>
                      </div>
                      <ul className="mt-3 space-y-1.5 text-sm text-[var(--muted)]">
                        {phase.actions.map((act, aIdx) => (
                          <li key={aIdx}>• {act}</li>
                        ))}
                      </ul>
                      <div className="mt-3 rounded-xl bg-[var(--accent-soft)]/50 px-3.5 py-2.5 text-xs text-[var(--accent-ink)]">
                        <span className="font-semibold">Portfolio deliverable: </span>
                        {phase.portfolioDeliverable}
                      </div>
                    </Card>
                  ))}
                </div>

                <div className="flex items-start gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-4 py-3 text-xs text-[var(--muted)]">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
                  <span>{roadmapResult.groundedDisclaimer}</span>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <Card className="p-5 lg:col-span-4">
            <h2 className="font-display text-xl font-medium text-[var(--ink)]">
              Interview setup
            </h2>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Text-first rehearsal with optional browser microphone dictation. Every question probes your actual resume.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
                  Interview round
                </label>
                <div className="space-y-2">
                  {ROUNDS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setRound(r.id)}
                      className={`w-full rounded-xl border p-3 text-left transition-colors ${
                        round === r.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]/45'
                          : 'border-[var(--line)] hover:bg-[var(--bg)]'
                      }`}
                    >
                      <div className="text-sm font-medium text-[var(--ink)]">{r.title}</div>
                      <div className="mt-0.5 text-xs text-[var(--muted)]">{r.subtitle}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--muted)]">
                  Target role (optional)
                </label>
                <Input
                  placeholder={activeResume.content.personal.headline || 'e.g., Junior Software Engineer'}
                  value={mockRole}
                  onChange={(e) => setMockRole(e.target.value)}
                />
              </div>

              <Button
                className="w-full"
                onClick={() => void startMockInterview()}
                disabled={mockLoading}
              >
                {mockTurns.length > 0 ? (
                  <>
                    <RotateCcw className="h-4 w-4" />
                    Restart fresh round
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Start mock interview
                  </>
                )}
              </Button>
            </div>
          </Card>

          <div className="space-y-4 lg:col-span-8">
            {mockTurns.length === 0 ? (
              <Card className="p-10 text-center">
                <MessageSquare className="mx-auto h-7 w-7 text-[var(--accent)]" />
                <h3 className="mt-3 font-display text-xl font-medium text-[var(--ink)]">
                  Ready when you are
                </h3>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--muted)]">
                  Choose a Behavioral, Technical, or Domain round on the left and press Start. You’ll answer 4 realistic questions with instant STAR coaching after each answer.
                </p>
              </Card>
            ) : (
              <>
                {mockTurns.map((turn, idx) => (
                  <Card key={idx} className="p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[var(--accent)]">
                        Question {idx + 1}
                      </span>
                      <StatusChip tone="neutral" label={turn.focus} />
                    </div>
                    <p className="mt-2 font-display text-lg text-[var(--ink)]">{turn.question}</p>

                    {turn.answer && (
                      <div className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5 text-sm text-[var(--ink)]">
                        <div className="text-[11px] font-semibold tracking-wider text-[var(--muted)] uppercase">
                          Your answer
                        </div>
                        <p className="mt-1 whitespace-pre-wrap">{turn.answer}</p>
                      </div>
                    )}

                    {turn.feedback &&
                      (turn.feedback.clarityNote || turn.feedback.starCheck || turn.feedback.suggestedRefinement) && (
                        <div className="mt-3 space-y-2 rounded-xl border border-[var(--accent)]/25 bg-[var(--accent-soft)]/35 p-4 text-xs text-[var(--ink)]">
                          <div className="font-semibold text-[var(--accent-ink)]">
                            Grounded STAR Coaching
                          </div>
                          {turn.feedback.clarityNote && (
                            <p>
                              <strong>Clarity:</strong> {turn.feedback.clarityNote}
                            </p>
                          )}
                          {turn.feedback.starCheck && (
                            <p>
                              <strong>STAR Structure:</strong> {turn.feedback.starCheck}
                            </p>
                          )}
                          {turn.feedback.missingDetail && (
                            <p>
                              <strong>Detail to prepare:</strong> {turn.feedback.missingDetail}
                            </p>
                          )}
                          {turn.feedback.suggestedRefinement && (
                            <p className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-2.5 text-[var(--ink)]">
                              <strong>Tighter phrasing (using only your facts):</strong>{' '}
                              {turn.feedback.suggestedRefinement}
                            </p>
                          )}
                        </div>
                      )}
                  </Card>
                ))}

                {roundComplete ? (
                  <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
                    <div>
                      <div className="font-display text-lg font-medium text-[var(--ink)]">
                        Mock round complete
                      </div>
                      <p className="text-xs text-[var(--muted)]">
                        Review the STAR refinements above or start a new round in another focus area.
                      </p>
                    </div>
                    <Button variant="secondary" onClick={() => void startMockInterview()}>
                      <RotateCcw className="h-4 w-4" />
                      Practice another round
                    </Button>
                  </Card>
                ) : (
                  <Card className="p-5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold tracking-[0.05em] text-[var(--muted)] uppercase">
                        Your response to Question {mockTurns.length}
                      </label>
                      {speechSupported && (
                        <Button
                          size="sm"
                          variant={isListening ? 'danger' : 'secondary'}
                          onClick={toggleVoiceInput}
                          type="button"
                        >
                          {isListening ? (
                            <>
                              <MicOff className="h-3.5 w-3.5" />
                              Stop dictation
                            </>
                          ) : (
                            <>
                              <Mic className="h-3.5 w-3.5" />
                              Voice input
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                    <Textarea
                      rows={4}
                      className="mt-2"
                      placeholder="Answer using Situation, Task, Action, and real Result from your experience..."
                      value={mockAnswer}
                      onChange={(e) => setMockAnswer(e.target.value)}
                    />
                    <div className="mt-3 flex justify-end">
                      <Button onClick={() => void submitMockAnswer()} disabled={mockLoading}>
                        {mockLoading ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Reviewing answer...
                          </>
                        ) : (
                          <>
                            <Send className="h-4 w-4" />
                            Submit answer & get feedback
                          </>
                        )}
                      </Button>
                    </div>
                  </Card>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
