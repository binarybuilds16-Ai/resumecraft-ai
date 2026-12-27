import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Eye, EyeOff, MailCheck } from 'lucide-react';
import { Button, Card, Input } from '../components/ui/Primitives';
import { useAuthStore } from '../stores/useAuthStore';
import { useUiStore } from '../stores/useUiStore';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const signupSchema = loginSchema.extend({
  password: z.string().min(12, 'Use at least 12 characters for a new password'),
  name: z.string().min(2, 'Enter your full name').max(120),
});

function friendlyAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : '';
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
  if (code.includes('unauthorized-domain')) {
    return `Sign-in is not yet authorized for "${host}". Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains, or tap "Continue as guest (saved locally)" to start immediately.`;
  }
  if (code.includes('operation-not-allowed')) {
    return 'Email/Password sign-in is not yet enabled in your Firebase Console. Use Google Sign-In or Guest Mode right now, or enable Email/Password under Firebase Console → Authentication → Sign-in method.';
  }
  if (code.includes('popup-blocked')) {
    return 'Browser blocked the Google sign-in popup. Allow popups for this site or use Email/Password / Guest Mode.';
  }
  if (code.includes('too-many-requests')) {
    return 'Too many sign-in attempts. Please wait a minute and try again.';
  }
  if (code.includes('network-request-failed')) {
    return 'Network error while reaching Firebase Auth. Check your connection or try Guest Mode (works offline).';
  }
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
    return 'Email or password is incorrect. Please check and try again.';
  }
  if (code.includes('email-already-in-use')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (code.includes('popup-closed-by-user')) {
    return 'Google sign-in popup was closed before finishing.';
  }
  return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
}

export const AuthPage: React.FC<{ mode: 'login' | 'signup' | 'reset' }> = ({ mode }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from || '/app';
  const {
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    requestPasswordReset,
    enterGuestMode,
    emailUnverified,
    resendVerificationEmail,
    logout,
  } = useAuthStore();
  const { addToast } = useUiStore();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const handleGoogle = async () => {
    setBusy(true);
    setServerError('');
    try {
      await signInWithGoogle();
      navigate(fromPath, { replace: true });
    } catch (err) {
      setServerError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGuest = async () => {
    setBusy(true);
    try {
      await enterGuestMode();
      navigate(fromPath, { replace: true });
    } catch {
      setServerError('Could not open the guest workspace. Check browser storage access and retry.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');
    setFieldErrors({});

    if (mode === 'reset') {
      const check = z.string().email('Enter a valid email address').safeParse(email.trim());
      if (!check.success) {
        setFieldErrors({ email: check.error.issues[0].message });
        return;
      }
      setBusy(true);
      try {
        await requestPasswordReset(email);
        setResetSent(true);
      } catch (err) {
        setServerError(friendlyAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    const schema = mode === 'signup' ? signupSchema : loginSchema;
    const parsed = schema.safeParse({ name, email: email.trim(), password });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        const key = String(i.path[0] || 'form');
        errs[key] = i.message;
      });
      setFieldErrors(errs);
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        const res = await signUpWithEmail(name, email, password);
        if (!res.needsVerification) {
          navigate(fromPath, { replace: true });
        }
      } else {
        await signInWithEmail(email, password);
        if (!useAuthStore.getState().emailUnverified) {
          navigate(fromPath, { replace: true });
        }
      }
    } catch (err) {
      setServerError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  if (emailUnverified) {
    return (
      <div className="mx-auto max-w-md px-4 py-20">
        <Card className="p-8 text-center">
          <MailCheck className="mx-auto h-10 w-10 text-[var(--accent)]" />
          <h1 className="mt-4 font-display text-2xl font-medium text-[var(--ink)]">
            Verify your email to continue
          </h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            We sent a verification link to your inbox so your private resumes and career history stay protected. Once verified, reload or sign in again.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <Button
              onClick={() => window.location.reload()}
            >
              I’ve verified my email
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await resendVerificationEmail();
                  addToast({ title: 'Verification email resent', variant: 'success' });
                } catch (err) {
                  addToast({ title: 'Could not resend email', description: friendlyAuthError(err), variant: 'error' });
                } finally {
                  setBusy(false);
                }
              }}
            >
              Resend link
            </Button>
            <Button variant="ghost" onClick={() => logout()}>
              Use a different account
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:py-20">
      <Card className="p-7 sm:p-8">
        <div className="text-center">
          <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-[var(--ink)]">
            {mode === 'login'
              ? 'Welcome back'
              : mode === 'signup'
                ? 'Create your free account'
                : 'Reset password'}
          </h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {mode === 'login'
              ? 'Sign in to access your synced resumes and version history.'
              : mode === 'signup'
                ? 'Build a resume for free with branded exports.'
                : 'We’ll email you a secure link to choose a new password.'}
          </p>
        </div>

        {mode !== 'reset' && (
          <>
            <div className="mt-6 space-y-3">
              <Button
                variant="secondary"
                className="w-full"
                onClick={handleGoogle}
                disabled={busy}
              >
                Continue with Google
              </Button>
              <Button
                variant="ghost"
                className="w-full border border-[var(--line)]"
                onClick={handleGuest}
                disabled={busy}
              >
                Continue as guest (saved locally)
              </Button>
            </div>

            <div className="my-6 flex items-center gap-3 text-xs text-[var(--muted)]">
              <div className="h-px flex-1 bg-[var(--line)]" />
              <span>or use email</span>
              <div className="h-px flex-1 bg-[var(--line)]" />
            </div>
          </>
        )}

        {resetSent ? (
          <div className="mt-6 rounded-2xl border border-[var(--line)] bg-[var(--accent-soft)]/50 p-4 text-center text-sm text-[var(--accent-ink)]">
            Password reset link sent to <span className="font-semibold">{email}</span>. Check your inbox.
            <div className="mt-4">
              <Link to="/login" className="font-semibold underline">
                Back to sign in
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[var(--ink)]" htmlFor="auth-name">
                  Full name
                </label>
                <Input
                  id="auth-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Rohan Kulkarni"
                  autoComplete="name"
                />
                {fieldErrors.name && (
                  <p className="mt-1 text-xs text-[var(--danger)]">{fieldErrors.name}</p>
                )}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[var(--ink)]" htmlFor="auth-email">
                Email
              </label>
              <Input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
              />
              {fieldErrors.email && (
                <p className="mt-1 text-xs text-[var(--danger)]">{fieldErrors.email}</p>
              )}
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-sm font-medium text-[var(--ink)]" htmlFor="auth-pw">
                    Password
                  </label>
                  {mode === 'login' && (
                    <Link to="/reset-password" className="text-xs font-medium text-[var(--accent)] hover:underline">
                      Forgot password?
                    </Link>
                  )}
                </div>
                <div className="relative">
                  <Input
                    id="auth-pw"
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    className="pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--ink)]"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="mt-1 text-xs text-[var(--danger)]">{fieldErrors.password}</p>
                )}
              </div>
            )}

            {serverError && (
              <div className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 text-xs leading-relaxed text-[var(--danger)]">
                {serverError}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={busy}>
              {busy
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign in'
                  : mode === 'signup'
                    ? 'Create account'
                    : 'Send reset link'}
            </Button>
          </form>
        )}

        <div className="mt-6 text-center text-sm text-[var(--muted)]">
          {mode === 'login' ? (
            <>
              New here?{' '}
              <Link to="/signup" className="font-medium text-[var(--accent)] hover:underline">
                Create an account
              </Link>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <Link to="/login" className="font-medium text-[var(--accent)] hover:underline">
                Sign in
              </Link>
            </>
          )}
        </div>
      </Card>
    </div>
  );
};
