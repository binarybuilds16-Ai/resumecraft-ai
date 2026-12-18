import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function formatDurationMmSs(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function useVoiceInput(options?: { onFinalChunk?: (chunk: string) => void }) {
  const [supported] = useState(() => Boolean(getSpeechRecognitionCtor()));
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [sessionTranscript, setSessionTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const cancelledRef = useRef(false);
  const onFinalChunkRef = useRef(options?.onFinalChunk);
  onFinalChunkRef.current = options?.onFinalChunk;

  useEffect(() => {
    if (!isRecording) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
    };
  }, []);

  const startRecording = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError(
        'English voice transcription is not supported in this browser. Try Chrome, Edge, or Safari, or paste your career details directly.'
      );
      return;
    }

    setError(null);
    setInterimTranscript('');
    setSessionTranscript('');
    setElapsedSeconds(0);
    cancelledRef.current = false;

    try {
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = true;
      // English-only speech recognition
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        if (cancelledRef.current) return;
        let finalText = '';
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalText += piece;
          } else {
            interim += piece;
          }
        }
        setInterimTranscript(interim.trim());
        if (finalText.trim()) {
          const cleanChunk = finalText.trim();
          setSessionTranscript((prev) => (prev ? `${prev} ${cleanChunk}` : cleanChunk));
          onFinalChunkRef.current?.(cleanChunk);
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setError('Microphone permission was denied. Allow microphone access in your browser settings and try again.');
        } else if (event.error === 'no-speech') {
          setError('No speech detected. Speak clearly in English near your microphone.');
        } else if (event.error !== 'aborted') {
          setError(`Voice input stopped (${event.error}). You can edit what was captured or try again.`);
        }
        setIsRecording(false);
        setInterimTranscript('');
      };

      recognition.onend = () => {
        setIsRecording(false);
        setInterimTranscript('');
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsRecording(true);
    } catch {
      setError('Could not start microphone recording. Check browser microphone permissions.');
      setIsRecording(false);
    }
  }, []);

  const stopRecording = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsRecording(false);
    setInterimTranscript('');
  }, []);

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }
    setIsRecording(false);
    setInterimTranscript('');
    setSessionTranscript('');
    setElapsedSeconds(0);
    setError(null);
  }, []);

  return {
    supported,
    isRecording,
    elapsedSeconds,
    formattedDuration: formatDurationMmSs(elapsedSeconds),
    interimTranscript,
    sessionTranscript,
    error,
    clearError: () => setError(null),
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
