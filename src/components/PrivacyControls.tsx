import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { setUsageChoice, useUsageChoice } from '../services/consent';

export function CookieChoices({ settings = false }: { settings?: boolean }) {
  const choice = useUsageChoice();
  const { pathname } = useLocation();
  if (!settings && (choice || pathname.startsWith('/p/') || pathname.startsWith('/cookies'))) return null;
  return (
    <aside aria-label="Cookie preferences" className="no-print border-b border-[var(--line)] bg-[var(--surface)] px-4 py-4 text-sm text-[var(--ink)]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
        <div className="max-w-xl">
          <strong>Cookies and device storage</strong>
          <p>We use essential storage for sign-in, drafts and preferences. May we also count resume creation, export formats and app errors? <Link className="underline" to="/cookies">Cookie policy</Link></p>
          {settings && <p role="status">Optional counts are {choice === 'allow' ? 'on' : 'off'}.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {(['decline', 'allow'] as const).map(value => (
            <button key={value} type="button" aria-pressed={choice === value}
              onClick={() => setUsageChoice(value)}
              className="min-h-11 cursor-pointer rounded-full border border-[var(--accent)] px-4 font-medium aria-pressed:bg-[var(--accent-soft)]">
              {value === 'allow' ? 'Allow counts' : 'Essential only'}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}

export function AdultAccess({ children }: React.PropsWithChildren) {
  const [accepted, setAccepted] = useState(() => {
    try { return sessionStorage.getItem('rc_adult_v1') === 'yes'; } catch { return false; }
  });
  if (accepted) return <>{children}</>;
  return (
    <section className="mx-auto max-w-lg px-6 py-16 text-[var(--ink)]">
      <h1 className="font-display text-3xl">Before you continue</h1>
      <p className="my-5">ResumeCraft AI is for adults aged 18 or older. Please read our <Link className="underline" to="/terms">terms</Link> and <Link className="underline" to="/privacy">privacy policy</Link>. We remember this confirmation in this tab without asking for your birth date.</p>
      <button className="rounded-full bg-[var(--ink)] px-5 py-3 text-[var(--bg)]" onClick={() => {
        try { sessionStorage.setItem('rc_adult_v1', 'yes'); } catch { /* In-memory only. */ }
        setAccepted(true);
      }}>I’m 18 or older and agree to the terms</button>
      <Link className="mt-5 block underline" to="/">Return home</Link>
    </section>
  );
}
